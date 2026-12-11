"""Three Thirteen (declarative): rules, hand arrangement, computer, presentation."""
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

pytestmark = pytest.mark.game_specific

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = json.loads((ROOT / 'games/declarative/threethirteen.json').read_text())
BODY = GameImport.model_validate(PACKAGE)
NAMES = ['Ana', 'Bea', 'Cai', 'Dev', 'Eli', 'Fay']


def ctx(n=2, **updates):
    players = [{'id': f'p{i}', 'kind': 'human', 'display_name': NAMES[i], 'picture_url': '', 'max_loss': 0, 'active': True} for i in range(n)]
    return {'players': players, 'pot': 0, 'move_count': 0, **updates}


def logic():
    return GameLogic(BODY.server_code, game_schemas=BODY.game_schemas())


def st(**kw):
    s = {'round': 0, 'hands': [['7H', '7S', '7C', 'KD'], ['2C', '5D', '9H']], 'stock': ['AS', '4D', '6C'], 'discard': ['QD'],
         'to_move': 0, 'phase': 'discard', 'out': None, 'last_turns': 0, 'taken': None, 'totals': [0, 0], 'history': [],
         'last': None, 'over': False, 'winners': None}
    s.update(copy.deepcopy(kw))
    return s


def play(game, state, seat, move, n=2):
    return game.call('applyMove', state, f'p{seat}', move, ctx=ctx(n), seed=1)


def view_of(state, seat, n=2):
    return logic().call('viewFor', state, f'p{seat}', ctx=ctx(n), seed=1)


def best(hand, round_):
    return view_of(st(round=round_, hands=[hand, ['2C']]), 0)['my_best']


def test_package_passes_the_full_import_validation():
    prepare(BODY)
    assert PACKAGE['name'] == 'Three Thirteen' and PACKAGE['allowed_player_counts'] == [2, 3, 4, 5, 6] and PACKAGE['all_state_public'] is False


def test_deal_sizes_and_wild_cards_follow_the_round():
    s = logic().call('newMatch', ctx=ctx(4), seed=3)['state']
    assert [len(h) for h in s['hands']] == [3] * 4 and len(s['discard']) == 1 and len(s['stock']) == 104 - 13
    v = view_of(st(round=10, hands=[['KD'] * 0 + ['2C'], ['3C']]), 0)
    assert v['dealt'] == 13 and v['wild'] == 'K' and view_of(st(), 0)['wild'] == '3'
    with pytest.raises((InvalidMoveError, GameLogicError)):
        logic().call('newMatch', ctx=ctx(1), seed=1)


def test_sets_runs_and_wild_cards_in_the_best_arrangement():
    assert best(['7H', '7S', '7C'], 0)['points'] == 0                     # a group
    assert best(['4H', '5H', '6H'], 0)['points'] == 0                     # a run
    assert best(['4H', '6H', '3D'], 0)['points'] == 0                     # threes wild in round 1: 4-(3)-6
    assert best(['QH', 'KH', 'AH'], 1)['points'] == 26                    # ace is low: Q-K-A is no run
    assert best(['9S', '9D', '4C', '4H'], 1)['points'] == 0               # fours wild: 9 9 + both wild 4s
    r = best(['AS', '2S', '3S', '5H', '5D', 'JC', 'QC', 'KC', '9D', '9S', '4C', 'QH', '6H'], 10)
    assert r['points'] == 49 and sorted(map(len, r['sets'])) == [3, 3]


def test_draw_then_discard_and_going_out_gives_everyone_a_last_turn():
    game = logic()
    s = play(game, st(phase='draw'), 0, {'draw': 'discard'})['state']
    assert 'QD' in s['hands'][0] and s['phase'] == 'discard' and s['discard'] == []
    out = play(game, st(), 0, {'discard': 'KD'})['state']   # 7 7 7 left: Ana goes out
    assert out['out'] == 0 and out['to_move'] == 1 and out['last']['kind'] == 'out'
    s2 = play(game, out, 1, {'draw': 'stock'})['state']
    s3 = play(game, s2, 1, {'discard': '9H'})['state']
    assert s3['round'] == 1 and s3['history'][0]['scores'] == [0, 2 + 5 + 1] and s3['totals'] == [0, 8]
    assert [len(h) for h in s3['hands']] == [4, 4]


def test_the_lowest_total_after_eleven_rounds_wins():
    game = logic()
    last = st(round=10, hands=[['7H', '7S', '7C', 'KD'], ['2C']], totals=[30, 20], out=1, last_turns=0)
    res = play(game, last, 0, {'discard': '7H'})
    assert res['turn'] is None and res['state']['winners'] == [1] and res['outcome'] == {'kind': 'win', 'winner_ids': ['p1']}


def test_refusals():
    game = logic()
    for state, seat, move in [(st(), 1, {'discard': '2C'}), (st(), 0, {'discard': 'AS'}), (st(), 0, {'draw': 'stock'}),
                              (st(phase='draw'), 0, {'discard': 'KD'}), (st(), 0, {'meld': []}), (st(over=True, winners=[0]), 0, {'discard': 'KD'})]:
        with pytest.raises((InvalidMoveError, GameLogicError)):
            play(game, state, seat, move)


def test_hands_and_stock_stay_hidden():
    v = view_of(st(), 1)
    assert v['my_hand'] == ['2C', '5D', '9H'] and v['hand_counts'] == [4, 3] and 'hands' not in v and 'stock' not in v


@pytest.mark.parametrize('count', [2, 6])
def test_seeded_random_walks_stay_legal(count):
    report = run_random_walks(BODY.server_code, game_schemas=BODY.game_schemas(),
                              rules=GameRules(allowed_player_counts=(count,), allows_leave_mid_match=False, allows_join_mid_match=False),
                              run_seed=13 + count, max_walks=4, budget_seconds=math.inf, max_moves_per_walk=4000, contract=BODY.unit_tests)
    assert report.passed, report.failures
    assert report.walks_completed == 4


def test_computer_beats_random_play_and_stays_within_the_time_limit():
    game = logic()
    wins, times = 0, []
    for seed in range(4):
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
    # The platform itself stops any call past its 0.1 s limit, so every call here already made it.
    assert wins >= 3 and sorted(times)[len(times) // 2] < 0.05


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


def test_draw_buttons_and_wild_line():
    v = view_of(st(phase='draw'), 0)
    r = reduce(message(v, 0))
    assert set(ids(r)) == {'draw_stock', 'draw_discard'}
    assert labels(r)['wild'] == '★ Wild this round: every 3' and labels(r)['round'] == 'Round 1 of 11 · 3 cards each'
    assert reduce(message(v, 0), r['local_state'], {'type': 'tap', 'id': 'draw_discard'})['make_move'] == {'draw': 'discard'}


def test_hand_is_shown_arranged_and_discard_needs_a_confirmation():
    v = view_of(st(), 0)
    r = reduce(message(v, 0))
    assert labels(r)['hand-title'] == 'Your hand: 1 sets, 13 points still count'
    assert len([p for p in r['scene']['pieces'] if p['id'].startswith('bar-')]) == 3
    raised = reduce(message(v, 0), r['local_state'], {'type': 'tap', 'id': 'discard_KD'})
    assert 'make_move' not in raised and 'confirm' in ids(raised)
    assert reduce(message(v, 0), raised['local_state'], {'type': 'tap', 'id': 'confirm'})['make_move'] == {'discard': 'KD'}
    assert reduce(message(v, 0), raised['local_state'], {'type': 'tap', 'id': 'discard_KD'})['make_move'] == {'discard': 'KD'}


def test_going_out_banner_round_scores_and_end_screen():
    game = logic()
    out = play(game, st(), 0, {'discard': 'KD'})['state']
    r = reduce(message(view_of(out, 1), 1))
    assert labels(r)['hint'] == 'Rose · Ana went out: last turn!'
    s3 = play(game, play(game, out, 1, {'draw': 'stock'})['state'], 1, {'discard': '9H'})['state']
    nxt = reduce(message(view_of(s3, 0), 0))
    assert labels(nxt)['round-title'] == 'Round 1 scores' and labels(nxt)['round-1'] == 'Gold · Bea: +8'
    over = st(over=True, phase='over', winners=[1], totals=[90, 40], history=[{'round': 10, 'out': 1, 'scores': [12, 0], 'hands': []}])
    end = reduce(message(view_of(over, 0), 0, status='over'))
    assert labels(end)['status'] == 'Gold · Bea wins with the lowest total' and not ids(end)


def test_every_language_has_every_string_and_placeholder():
    source = PACKAGE['declarative_ui']['strings']
    for locale, translation in PACKAGE['translations'].items():
        strings = translation['client_strings']
        assert set(strings) == set(source), locale
        for key, text in source.items():
            assert set(re.findall(r'\{\w+\}', text)) == set(re.findall(r'\{\w+\}', strings[key])), (locale, key)
