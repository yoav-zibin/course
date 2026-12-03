"""Walled Meadows (based on Carcassonne): tile data, rules, scoring, computer, presentation."""
import copy
import json
import math
import re
import time
from collections import Counter
from pathlib import Path

import pytest

from game_platform.agent_import import GameImport, prepare
from game_platform.declarative_ui import DeclarativeLogic, validate_response
from game_platform.game_logic import GameLogic, GameLogicError, InvalidMoveError
from game_platform.game_testing import test_server_code as run_random_walks
from game_platform.models import GameRules

pytestmark = pytest.mark.game_specific

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = json.loads((ROOT / 'games/declarative/walledmeadows.json').read_text())
BODY = GameImport.model_validate(PACKAGE)
NAMES = ['Ana', 'Bea', 'Cai', 'Dev', 'Eli', 'Fay']
# Tile type indexes (A = 0 ... X = 23) used below.
B, C, D, E, G, X = 1, 2, 3, 4, 6, 23


def players(n=2):
    return [{'id': f'p{i}', 'kind': 'human', 'display_name': NAMES[i], 'picture_url': '', 'max_loss': 0, 'active': True} for i in range(n)]


def ctx(n=2, **updates):
    return {'players': players(n), 'pot': 0, 'move_count': 0, **updates}


def logic():
    return GameLogic(BODY.server_code, game_schemas=BODY.game_schemas())


def tiles_table():
    from game_platform.tools.build_declarative_walledmeadows import tile_types
    return tile_types()


O = 100   # the start tile's square; positions below are written relative to it


def board(tiles, current, followers=(), deck=(B,) * 5, n=2, turn=0):
    """A hand-made position: tiles as (type, r, x, y) relative to the start square."""
    return {'phase': 'play', 'tiles': [{'t': t, 'r': r, 'x': O + x, 'y': O + y} for t, r, x, y in tiles],
            'followers': [{'seat': s, 'x': O + x, 'y': O + y, 'f': f} for s, x, y, f in followers], 'deck': list(deck), 'discarded': [],
            'current': current, 'turn': turn, 'scores': [0] * n, 'supply': [7 - sum(1 for fl in followers if fl[0] == i) for i in range(n)],
            'last': None, 'final': None, 'winners': None, 'turn_no': 3}


def play(game, state, move, seat=0, n=2):
    """Apply a move given relative to the start square."""
    move = {**move, 'x': O + move['x'], 'y': O + move['y']}
    return game.call('applyMove', state, f'p{seat}', move, ctx=ctx(n), seed=1)


def test_package_passes_the_full_import_validation():
    prepare(BODY)
    assert PACKAGE['name'] == 'Walled Meadows' and PACKAGE['description'].startswith('Based on Carcassonne.')
    assert PACKAGE['all_state_public'] is False and PACKAGE['allowed_player_counts'] == [2, 3, 4, 5]


def test_package_stays_within_platform_limits():
    assert len(PACKAGE['declarative_ui']['assets']) <= 128
    stored = {k: PACKAGE[k] for k in ('translations', 'tutorial', 'images', 'unit_tests', 'declarative_ui')}
    assert len(json.dumps(stored).encode()) < 400_000


def test_the_72_tiles_match_the_sourced_distribution():
    table = tiles_table()
    counts = {T['n']: T['count'] for T in table}
    # Two independent sources agree on every type; the rulebook's 10 shields settle F/G.
    assert counts == {'A': 2, 'B': 4, 'C': 1, 'D': 4, 'E': 5, 'F': 2, 'G': 1, 'H': 3, 'I': 2, 'J': 3, 'K': 3, 'L': 3,
                      'M': 2, 'N': 3, 'O': 2, 'P': 3, 'Q': 1, 'R': 3, 'S': 2, 'T': 1, 'U': 8, 'V': 9, 'W': 4, 'X': 1}
    assert sum(counts.values()) == 72
    assert sum(T['count'] for T in table if any(c.get('shield') for c in T['cities'])) == 10
    assert sum(T['count'] for T in table if T.get('cloister')) == 6
    for T in table:   # every edge letter is backed by a feature on that side
        sides = {s for f in T['cities'] + T['roads'] for s in f['s']}
        assert all((T['edges'][s] != 'F') == (s in sides) for s in range(4)), T['n']
        ports = sorted(p for f in T['fields'] for p in f['p'])
        assert ports == sorted(p for s in range(4) if T['edges'][s] != 'C' for p in (2 * s, 2 * s + 1)), T['n']


def test_setup_and_the_hidden_deck():
    game = logic()
    with pytest.raises((InvalidMoveError, GameLogicError)):
        game.call('newMatch', ctx=ctx(6), seed=1)
    state = game.call('newMatch', ctx=ctx(3), seed=4)['state']
    assert state['tiles'] == [{'t': D, 'r': 0, 'x': O, 'y': O}] and state['supply'] == [7, 7, 7]
    assert len(state['deck']) + 1 == 71 and state['current'] is not None
    assert Counter(state['deck'] + [state['current']])[D] == 3
    view = game.call('viewFor', state, 'p1', ctx=ctx(3), seed=1)
    assert view['deck'] == len(state['deck']) and view['me'] == 1 and view['current'] == state['current']


def test_edges_must_match_and_touch_the_map():
    game = logic()
    state = board([(D, 0, 0, 0)], current=X)
    with pytest.raises(InvalidMoveError):   # a road against the city edge
        play(game, state, {'x': 0, 'y': -1, 'r': 0})
    with pytest.raises(InvalidMoveError):   # not touching any tile
        play(game, state, {'x': 3, 'y': 3, 'r': 0})
    after = play(game, state, {'x': 1, 'y': 0, 'r': 0})['state']
    assert after['tiles'][-1] == {'t': X, 'r': 0, 'x': O + 1, 'y': O} and after['turn'] == 1


def test_a_finished_city_scores_and_its_follower_comes_back():
    game = logic()
    state = board([(D, 0, 0, 0)], current=E)
    # E turned twice puts its city on the south side, closing the start tile's city.
    after = play(game, state, {'x': 0, 'y': -1, 'r': 2, 'f': 0})['state']
    assert after['scores'] == [4, 0] and after['supply'] == [7, 7] and after['followers'] == []
    assert after['last']['events'] == [{'kind': 'city', 'points': 4, 'owners': [0], 'size': 2}]


def test_a_road_closed_by_junctions_scores_one_per_tile():
    game = logic()
    state = board([(D, 0, 0, 0), (X, 0, -1, 0)], current=X, followers=[(1, 0, 0, 1)])
    after = play(game, state, {'x': 1, 'y': 0, 'r': 0})['state']
    assert after['scores'] == [0, 3] and after['supply'][1] == 7


def test_a_surrounded_cloister_scores_nine():
    game = logic()
    ring = [(B, 0, x, y) for x in (-1, 0, 1) for y in (1, 2, 3) if (x, y) != (1, 3)]
    state = board([(D, 0, 0, 0)] + ring, current=B, followers=[(0, 0, 2, 1)])
    after = play(game, state, {'x': 1, 'y': 3, 'r': 0})['state']
    assert after['scores'][0] == 9 and after['last']['events'][0]['kind'] == 'cloister'


def test_occupied_features_and_empty_supply_are_refused():
    game = logic()
    state = board([(D, 0, 0, 0)], current=E, followers=[(1, 0, 0, 0)])
    with pytest.raises(InvalidMoveError):
        play(game, state, {'x': 0, 'y': -1, 'r': 2, 'f': 0})
    poor = board([(D, 0, 0, 0)], current=X)
    poor['supply'] = [0, 7]
    with pytest.raises(InvalidMoveError):
        play(game, poor, {'x': 1, 'y': 0, 'r': 0, 'f': 0})
    with pytest.raises(InvalidMoveError):   # no such feature on the tile
        play(game, board([(D, 0, 0, 0)], current=X), {'x': 1, 'y': 0, 'r': 0, 'f': 9})


def test_a_shared_city_scores_for_every_tied_owner():
    game = logic()
    state = board([(D, 0, 0, 0), (D, 2, 0, -2)], current=G, followers=[(0, 0, 0, 0), (1, 0, -2, 0)])
    after = play(game, state, {'x': 0, 'y': -1, 'r': 1})['state']
    assert after['scores'] == [6, 6] and after['supply'] == [7, 7]


def test_final_count_scores_unfinished_cities_with_shields():
    game = logic()
    state = board([(D, 0, 0, 0)], current=C, followers=[(0, 0, 0, 0)], deck=())
    res = play(game, state, {'x': 0, 'y': -1, 'r': 0})
    final = res['state']
    assert res['turn'] is None and final['phase'] == 'over'
    assert final['scores'] == [3, 0] and final['winners'] == [0] and final['final'][0]['kind'] == 'city'


def test_meadows_score_three_per_finished_city_they_touch():
    game = logic()
    state = board([(D, 0, 0, 0)], current=E, followers=[(1, 0, 0, 2)], deck=())
    final = play(game, state, {'x': 0, 'y': -1, 'r': 2})['state']
    assert final['scores'] == [0, 3]
    assert final['final'] == [{'kind': 'field', 'points': 3, 'owners': [1], 'size': 1}]


def test_turn_checks():
    game = logic()
    state = board([(D, 0, 0, 0)], current=X)
    with pytest.raises(InvalidMoveError):
        play(game, state, {'x': 1, 'y': 0, 'r': 0}, seat=1)
    with pytest.raises((InvalidMoveError, GameLogicError)):
        game.call('applyMove', state, 'stranger', {'x': 1, 'y': 0, 'r': 0}, ctx=ctx(), seed=1)
    over = copy.deepcopy(state)
    over['phase'] = 'over'
    with pytest.raises(InvalidMoveError):
        play(game, over, {'x': 1, 'y': 0, 'r': 0})


@pytest.mark.parametrize('count', [2, 5])
def test_seeded_random_walks_always_reach_a_legal_end(count):
    report = run_random_walks(BODY.server_code, game_schemas=BODY.game_schemas(),
                              rules=GameRules(allowed_player_counts=(count,), allows_leave_mid_match=False, allows_join_mid_match=False),
                              run_seed=90 + count, max_walks=8, budget_seconds=math.inf, max_moves_per_walk=120, contract=BODY.unit_tests)
    assert report.passed, report.failures
    assert report.walks_completed == 8 and report.terminal_states == 8


def test_computer_beats_random_play_quickly():
    game = logic()
    wins, worst, times = 0, 0.0, []
    for seed in range(6):
        c = ctx()
        result = game.call('newMatch', ctx=c, seed=seed)
        step = 0
        while result['turn']:
            pid = result['turn'][0]
            started = time.perf_counter()
            move = game.call('computerMove' if pid == 'p0' else 'randomMove', result['state'], pid, ctx=c, seed=step)
            if pid == 'p0':
                worst = max(worst, time.perf_counter() - started)
                times.append(time.perf_counter() - started)
            result = game.call('applyMove', result['state'], pid, move, ctx=c, seed=step)
            step += 1
        wins += result['state']['winners'] == [0]
        assert len(result['state']['tiles']) + len(result['state']['discarded']) == 72
    # The platform itself stops any call past its 0.1 s limit. Here, wall-clock
    # time also counts input checks and a busy machine, so check the median
    # move (and a loose cap on the slowest) rather than one unlucky call.
    assert wins >= 5 and sorted(times)[len(times) // 2] < 0.1 and worst < 1.0


# ---- presentation ------------------------------------------------------------
UI = DeclarativeLogic(PACKAGE['declarative_ui'])


def message(view, seat, n=2, status='ongoing'):
    acting = view['turn'] if view['phase'] != 'over' else None
    return {'type': 'state_changed', 'state': view, 'view': view, 'status': status, 'move_count': 5, 'my_player_index': seat,
            'acting_for_player_index': seat if acting == seat else None, 'turn_of_player_indices': [acting] if acting is not None else None,
            'players': [{'player_index': i, 'player_id': f'p{i}', 'kind': 'human', 'name': NAMES[i]} for i in range(n)],
            'locale': 'en', 'direction': 'ltr', 'strings': {}}


def reduce(msg, local=None, event=None):
    payload = msg if event is None else {'type': 'ui_event', 'state_changed': msg, 'event': event}
    response = UI.reduce(payload, local)
    validate_response(PACKAGE['declarative_ui'], response)
    return response


def ids(response, group='targets'):
    return [item['id'] for item in response['scene'][group]]


def test_a_turn_through_the_board_sends_a_legal_move():
    game = logic()
    state = board([(D, 0, 0, 0)], current=E)
    view = game.call('viewFor', state, 'p0', ctx=ctx(), seed=1)
    first = reduce(message(view, 0))
    cells = [i for i in ids(first) if i.startswith('cell-')]
    assert cells and not any(i.startswith('spot-') for i in ids(first))
    # Above the start tile only one turn fits: the city facing down.
    picked = reduce(message(view, 0), first['local_state'], {'type': 'tap', 'id': 'cell-100-99'})
    # Only one turn fits, so both turn buttons lead back to it.
    assert picked['local_state']['r'] == 2 and {'rot-cw-100-99-2', 'rot-ccw-100-99-2', 'place'} <= set(ids(picked))
    turned = reduce(message(view, 0), picked['local_state'], {'type': 'tap', 'id': 'rot-cw-100-99-2'})
    assert turned['local_state']['r'] == 2
    spot = reduce(message(view, 0), turned['local_state'], {'type': 'tap', 'id': 'spot-100-99-0'})
    assert 'no-follower' in ids(spot)
    sent = reduce(message(view, 0), spot['local_state'], {'type': 'tap', 'id': 'place'})['make_move']
    assert sent == {'x': O, 'y': O - 1, 'r': 2, 'f': 0}
    assert play(game, state, {**sent, 'x': 0, 'y': -1})['state']['scores'] == [4, 0]


def test_waiting_players_get_no_actions_and_see_who_they_are():
    game = logic()
    state = board([(D, 0, 0, 0)], current=E)
    view = game.call('viewFor', state, 'p1', ctx=ctx(), seed=1)
    waiting = reduce(message(view, 1))
    assert not ids(waiting) and not waiting['scene']['controls']
    labels = {l['id']: l['text'] for l in waiting['scene']['labels']}
    assert labels['status'] == 'Amber · Ana is placing a tile' and labels['seat-1'] == 'Jade (you)'


def test_a_large_map_shows_a_window_with_arrows():
    game = logic()
    row = [(G, 0, x, 0) for x in range(1, 20)]   # a long city band to the east
    state = board([(D, 1, 0, 0)] + row, current=B)
    view = game.call('viewFor', state, 'p0', ctx=ctx(), seed=1)
    first = reduce(message(view, 0))
    assert 'pan-right' in ids(first) or 'pan-left' in ids(first)
    shown = [p for p in first['scene']['pieces'] if p['id'].startswith('tile-')]
    assert 0 < len(shown) < 20 and all(p['scale'] >= 0.44 for p in shown)
    arrow = 'pan-right' if 'pan-right' in ids(first) else 'pan-left'
    moved = reduce(message(view, 0), first['local_state'], {'type': 'tap', 'id': arrow})
    assert moved['local_state']['wx'] != first['local_state']['wx']
    # Panning reveals legal squares that were outside the window.
    revealed = set(ids(moved)) - set(ids(first))
    square = next(i for i in sorted(revealed) if i.startswith('cell-'))
    picked = reduce(message(view, 0), moved['local_state'], {'type': 'tap', 'id': square})
    assert picked['local_state']['x'] is not None and 'place' in ids(picked)


def test_end_screen_names_the_winner_and_the_final_count():
    game = logic()
    state = board([(D, 0, 0, 0)], current=C, followers=[(0, 0, 0, 0)], deck=())
    final = play(game, state, {'x': 0, 'y': -1, 'r': 0})['state']
    view = game.call('viewFor', final, 'p0', ctx=ctx(), seed=1)
    end = reduce(message(view, 0, status='over'))
    labels = {l['id']: l['text'] for l in end['scene']['labels']}
    assert labels['status'] == 'Amber · Ana (you) wins with 3!'
    assert labels['final-0'].startswith('Amber: 3 (end: cities 3,') and not ids(end)


def test_every_language_has_every_string_and_placeholder():
    source = PACKAGE['declarative_ui']['strings']
    for locale, translation in PACKAGE['translations'].items():
        strings = translation['client_strings']
        assert set(strings) == set(source), locale
        for key, text in source.items():
            assert set(re.findall(r'\{\w+\}', text)) == set(re.findall(r'\{\w+\}', strings[key])), (locale, key)
