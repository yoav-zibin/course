"""Castle Rows (declarative, based on Kingdoms): rules, scoring, computer, presentation."""
import copy
import json
import math
import re
import time
from pathlib import Path

import pytest

from game_platform.agent_import import GameImport, prepare
from game_platform.declarative_ui import DeclarativeLogic, validate_response
from game_platform.game_logic import GameLogic, GameLogicError, InvalidMoveError
from game_platform.game_testing import test_server_code as run_random_walks
from game_platform.models import GameRules

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = json.loads((ROOT / 'games/declarative/castlerows.json').read_text())
BODY = GameImport.model_validate(PACKAGE)
NAMES = ['Ana', 'Bea', 'Cai', 'Dev', 'Eli']
# Tile ids: 0..5 resources +1..+6, 6..11 hazards -1..-6, 12 13 mountains, 14 dragon, 15 gold mine, 16 wizard.
RES = lambda v: v - 1
HAZ = lambda v: 5 + v
MOUNTAIN, DRAGON, GOLD, WIZARD = 12, 14, 15, 16


def ctx(n=2, **updates):
    players = [{'id': f'p{i}', 'kind': 'human', 'display_name': NAMES[i], 'picture_url': '', 'max_loss': 0, 'active': True} for i in range(n)]
    return {'players': players, 'pot': 0, 'move_count': 0, **updates}


def logic():
    return GameLogic(BODY.server_code, game_schemas=BODY.game_schemas())


def st(n=2, board=None, **kw):
    s = {'epoch': 0, 'board': board or [None] * 30, 'stack': [RES(4), HAZ(2), MOUNTAIN], 'drawn': None, 'phase': 'act', 'to_move': 0,
         'last': None, 'history': [], 'over': False, 'winners': None, 'first': 0,
         'players': [{'gold': 50, 'castles': {'1': 4, '2': 1, '3': 1, '4': 1}, 'own': RES(6) if i == 0 else HAZ(6)} for i in range(n)]}
    s.update(copy.deepcopy(kw))
    return s


def play(game, state, seat, move, n=2):
    return game.call('applyMove', state, f'p{seat}', move, ctx=ctx(n), seed=1)


def view_of(state, seat, n=2):
    return logic().call('viewFor', state, f'p{seat}', ctx=ctx(n), seed=1)


def full_board_except(cell, filler):
    board = [{'tile': filler} for _ in range(30)]
    board[cell] = None
    return board


def test_package_passes_the_full_import_validation():
    prepare(BODY)
    assert PACKAGE['name'] == 'Castle Rows' and PACKAGE['allowed_player_counts'] == [2, 3, 4] and PACKAGE['all_state_public'] is False
    assert 'Kingdoms' in PACKAGE['description']


def test_setup_gives_castles_by_player_count_and_one_secret_tile():
    for n, ones in ((2, 4), (3, 3), (4, 2)):
        s = logic().call('newMatch', ctx=ctx(n), seed=n)['state']
        assert all(p['castles'] == {'1': ones, '2': 1, '3': 1, '4': 1} and p['gold'] == 50 and p['own'] is not None for p in s['players'])
        assert len(s['stack']) == 17 - n
    with pytest.raises((InvalidMoveError, GameLogicError)):
        logic().call('newMatch', ctx=ctx(5), seed=1)


def test_scoring_rows_columns_mountains_dragon_gold_and_wizard():
    game = logic()
    # Row 0: castle(Ana, rank 2) at 0, +4 at 1, +3 at 2, mountain at 3, -6 at 4.
    board = [None] * 30
    board[0] = {'castle': {'seat': 0, 'rank': 2}}
    board[1], board[2], board[3], board[4] = {'tile': RES(4)}, {'tile': RES(3)}, {'tile': MOUNTAIN}, {'tile': HAZ(6)}
    v = view_of(st(board=board), 0)
    assert v['scores_now'] == [2 * 7, 0]          # the mountain keeps the -6 out of the castle's part
    board[6] = {'tile': DRAGON}                    # column 0 below the castle: cancels resources there only
    board[2] = {'tile': GOLD}                      # row part is now (+4) doubled
    assert view_of(st(board=board), 0)['scores_now'] == [2 * 8, 0]
    board[12] = {'tile': HAZ(1)}                   # column 0: hazards still count under the dragon
    board[7] = {'tile': WIZARD}                    # not next to the castle (diagonal): no effect
    assert view_of(st(board=board), 0)['scores_now'] == [2 * (8 - 1), 0]
    board[7] = None
    board[1] = {'tile': WIZARD}                    # next to the castle: rank 3; row part loses the +4
    assert view_of(st(board=board), 0)['scores_now'] == [3 * (0 - 1), 0]
    del game


def test_turn_actions_draw_place_castle_and_own_tile():
    game = logic()
    s = play(game, st(), 0, {'draw': True})['state']
    assert s['phase'] == 'place' and s['drawn'] == RES(4) and s['to_move'] == 0
    s = play(game, s, 0, {'place': 7})['state']
    assert s['board'][7] == {'tile': RES(4)} and s['to_move'] == 1 and s['phase'] == 'act'
    s = play(game, s, 1, {'castle': 3, 'cell': 8})['state']
    assert s['board'][8] == {'castle': {'seat': 1, 'rank': 3}} and s['players'][1]['castles']['3'] == 0
    s = play(game, s, 0, {'own_tile': 9})['state']
    assert s['board'][9] == {'tile': RES(6)} and s['players'][0]['own'] is None


def test_a_full_board_scores_the_epoch_and_returns_rank_one_castles():
    game = logic()
    board = full_board_except(29, RES(1))
    board[0] = {'castle': {'seat': 0, 'rank': 1}}
    board[1] = {'castle': {'seat': 0, 'rank': 4}}
    s = st(board=board)
    s['players'][0]['castles'] = {'1': 3, '2': 1, '3': 1, '4': 0}
    after = play(game, s, 0, {'own_tile': 29})['state']
    assert after['epoch'] == 1 and after['board'] == [None] * 30 and after['history'][0]['earned'][0] > 0
    assert after['players'][0]['castles'] == {'1': 4, '2': 1, '3': 1, '4': 0}   # the rank-1 castle came back, the 4 did not
    assert after['players'][0]['gold'] == 50 + after['history'][0]['earned'][0]


def test_the_most_gold_after_three_epochs_wins():
    game = logic()
    s = st(board=full_board_except(29, RES(1)), epoch=2)
    s['players'][1]['gold'] = 80
    res = play(game, s, 0, {'own_tile': 29})
    assert res['turn'] is None and res['state']['winners'] == [1] and res['outcome'] == {'kind': 'win', 'winner_ids': ['p1']}


def test_refusals():
    game = logic()
    board = [None] * 30
    board[5] = {'tile': RES(1)}
    for state, seat, move in [(st(), 1, {'draw': True}), (st(board=board), 0, {'own_tile': 5}), (st(phase='place', drawn=RES(1)), 0, {'draw': True}),
                              (st(stack=[]), 0, {'draw': True}), (st(), 0, {'pass': True}), (st(over=True, winners=[0]), 0, {'draw': True})]:
        with pytest.raises((InvalidMoveError, GameLogicError)):
            play(game, state, seat, move)
    s = st()
    s['players'][0]['castles']['4'] = 0
    with pytest.raises((InvalidMoveError, GameLogicError)):
        play(game, s, 0, {'castle': 4, 'cell': 0})


def test_own_tiles_and_the_stack_stay_hidden():
    v = view_of(st(), 1)
    assert v['players'][0]['own'] is None and v['players'][0]['has_own'] and v['players'][1]['own'] == HAZ(6) and 'stack' not in v


@pytest.mark.parametrize('count', [2, 4])
def test_seeded_random_walks_always_reach_a_legal_end(count):
    report = run_random_walks(BODY.server_code, game_schemas=BODY.game_schemas(),
                              rules=GameRules(allowed_player_counts=(count,), allows_leave_mid_match=False, allows_join_mid_match=False),
                              run_seed=17 + count, max_walks=8, budget_seconds=math.inf, max_moves_per_walk=2000, contract=BODY.unit_tests)
    assert report.passed, report.failures
    assert report.walks_completed == 8 and report.terminal_states == 8


def test_computer_beats_random_play_and_is_quick():
    game = logic()
    wins, times = 0, []
    for seed in range(8):
        c = ctx()
        result = game.call('newMatch', ctx=c, seed=seed)
        step = 0
        while result['turn']:
            pid = result['turn'][0]
            started = time.perf_counter()
            move = game.call('computerMove' if pid == 'p0' else 'randomMove', result['state'], pid, ctx=c, seed=step)
            if pid == 'p0':
                times.append(time.perf_counter() - started)
            result = game.call('applyMove', result['state'], pid, move, ctx=c, seed=step)
            step += 1
        wins += 0 in result['state']['winners']
    # The platform itself stops any call past its 0.1 s limit; check the median here.
    assert wins >= 6 and sorted(times)[len(times) // 2] < 0.1


# ---- presentation ------------------------------------------------------------
UI = DeclarativeLogic(PACKAGE['declarative_ui'])


def message(view, seat, n=2, status='ongoing'):
    return {'type': 'state_changed', 'state': view, 'view': view, 'status': status, 'move_count': 4, 'my_player_index': seat,
            'acting_for_player_index': seat if view['to_move'] == seat else None,
            'turn_of_player_indices': [view['to_move']] if status == 'ongoing' else None,
            'players': [{'player_index': i, 'player_id': f'p{i}', 'kind': 'human', 'name': NAMES[i]} for i in range(n)],
            'locale': 'en', 'direction': 'ltr', 'strings': {}}


def reduce(msg, local=None, event=None):
    payload = msg if event is None else {'type': 'ui_event', 'state_changed': msg, 'event': event}
    response = UI.reduce(payload, local)
    validate_response(PACKAGE['declarative_ui'], response)
    return response


def ids(response):
    return [t['id'] for t in response['scene']['targets']]


def labels(response):
    return {l['id']: l['text'] for l in response['scene']['labels']}


def tap(msg, response, ident):
    return reduce(msg, response['local_state'], {'type': 'tap', 'id': ident})


def test_castle_preview_shows_what_it_would_earn():
    board = [None] * 30
    board[1] = {'tile': RES(5)}
    v = view_of(st(board=board), 0)
    msg = message(v, 0)
    r = reduce(msg)
    assert {'draw_True', 'pick_own', 'pick_castle_1', 'pick_castle_4'} <= set(ids(r))
    r = tap(msg, r, 'pick_castle_2')
    assert len([i for i in ids(r) if i.startswith('castle_2_cell_')]) == 29
    r = tap(msg, r, 'castle_2_cell_0')
    assert 'confirm' in ids(r) and labels(r)['now-0'] == 'Rose +10 (+10)'
    assert tap(msg, r, 'confirm')['make_move'] == {'castle': 2, 'cell': 0}
    assert tap(msg, r, 'castle_2_cell_0')['make_move'] == {'castle': 2, 'cell': 0}


def test_draw_then_place_and_own_tile():
    game = logic()
    s = play(game, st(), 0, {'draw': True})['state']
    msg = message(view_of(s, 0), 0)
    r = reduce(msg)
    assert labels(r)['status'] == 'Place the tile you drew: Resource +4' and len([i for i in ids(r) if i.startswith('place_')]) == 30
    r = tap(msg, r, 'place_14')
    assert tap(msg, r, 'place_14')['make_move'] == {'place': 14}
    msg2 = message(view_of(st(), 0), 0)
    r2 = tap(msg2, reduce(msg2), 'pick_own')
    assert tap(msg2, tap(msg2, r2, 'own_tile_3'), 'confirm')['make_move'] == {'own_tile': 3}


def test_waiting_player_epoch_scores_and_end_screen():
    waiting = reduce(message(view_of(st(), 1), 1))
    assert not ids(waiting) and labels(waiting)['status'] == 'Waiting for Rose · Ana' and labels(waiting)['gold-1'] == 'Gold (you): 50 gold'
    after = st(epoch=1, history=[{'epoch': 0, 'earned': [12, -4], 'board': [None] * 30}])
    nxt = reduce(message(view_of(after, 1), 1))
    assert labels(nxt)['hint'] == 'Epoch 1 scored: Rose +12 · Gold −4'.replace('−', '-')
    over = st(over=True, phase='over', winners=[0], epoch=2, history=[{'epoch': 2, 'earned': [14, 6], 'board': [None] * 30}])
    end = reduce(message(view_of(over, 1), 1, status='over'))
    assert labels(end)['now-title'] == 'Epoch 3 scored:' and labels(end)['now-0'] == 'Rose +14'
    assert labels(end)['status'] == 'Rose · Ana wins with the most gold' and not ids(end)


def test_every_language_has_every_string_and_placeholder():
    source = PACKAGE['declarative_ui']['strings']
    for locale, translation in PACKAGE['translations'].items():
        strings = translation['client_strings']
        assert set(strings) == set(source), locale
        for key, text in source.items():
            assert set(re.findall(r'\{\w+\}', text)) == set(re.findall(r'\{\w+\}', strings[key])), (locale, key)
