"""Daily missions, streaks and per-game leaderboards."""

import datetime as dt
from dataclasses import replace

import pytest

from game_platform import engagement
from game_platform.models import LinkedAccount
from game_platform.tests import helpers
from game_platform.tests.helpers import Api

DAY = dt.date(2026, 3, 1)


def later(days: int) -> dt.date:
    return DAY + dt.timedelta(days=days)


def streak_of(days: int) -> dict:
    state = None
    for index in range(days):
        state, _ = engagement.record(state, later(index), {"moves": 5})
    return state


# ---- the rules ----

def test_a_day_counts_once_a_mission_is_finished():
    state, earned = engagement.record(None, DAY, {"moves": 4})
    assert state["streak"] == 0 and earned == 0
    state, _ = engagement.record(state, DAY, {"moves": 3})
    assert state["streak"] == 1 and state["progress"]["moves"] == 5
    state, _ = engagement.record(state, DAY, {"moves": 5, "computer_win": 1})
    assert state["streak"] == 1  # one day is one day


def test_only_games_against_people_pay_and_each_mission_pays_once():
    state, earned = engagement.record(None, DAY, {"moves": 9, "computer_win": 3})
    assert earned == 0
    state, earned = engagement.record(state, DAY, {"people_moves": 3, "people_win": 1})
    assert earned == 2
    state, earned = engagement.record(state, DAY, {"people_moves": 3, "people_win": 1})
    assert earned == 0


def test_a_win_while_away_does_not_extend_the_streak():
    state, earned = engagement.record(None, DAY, {"people_win": 1})
    assert earned == 1 and state["streak"] == 0
    state, _ = engagement.record(state, DAY, {"moves": 1})
    assert state["streak"] == 1


def test_a_free_freeze_each_week_covers_a_missed_day():
    state = streak_of(7)
    assert state["streak"] == 7 and state["freezes"] == 1
    assert engagement.view(state, later(8))["streak"] == 7  # day 7 was missed
    state, _ = engagement.record(state, later(8), {"moves": 5})
    assert state["streak"] == 8 and state["freezes"] == 0
    assert streak_of(28)["freezes"] == engagement.MAX_FREEZES


def test_a_lost_streak_can_be_bought_back_for_a_few_days():
    state = streak_of(3)
    shown = engagement.view(state, later(4))
    assert shown["streak"] == 0 and shown["lost_streak"] == 3
    assert shown["revive_until"] == later(3 + engagement.REVIVE_WINDOW_DAYS).isoformat()
    state, _ = engagement.record(state, later(4), {"moves": 5})
    revived = engagement.revive(state, later(4))
    assert revived["streak"] == 4 and revived["lost"] == 0
    assert engagement.view(streak_of(3), later(7))["lost_streak"] == 0
    with pytest.raises(ValueError):
        engagement.revive(streak_of(3), later(7))


def test_reading_never_changes_stored_state():
    state = streak_of(7)
    before = dict(state)
    engagement.view(state, later(20))
    assert state == before


def test_leaderboard_waits_for_placement_and_orders_by_rating():
    rows = engagement.ranked([], "ann", 1600, engagement.PLACEMENT_MATCHES - 1)
    assert rows == []
    rows = engagement.ranked(rows, "ann", 1516, 5)
    rows = engagement.ranked(rows, "bob", 1550, 6)
    rows = engagement.ranked(rows, "ann", 1560, 6)
    assert [row["user_id"] for row in rows] == ["ann", "bob"]


# ---- the API, on both storage modes ----

@pytest.fixture(params=["memory", "scalable"])
def api(request, monkeypatch) -> Api:
    # The pass-through game, extended so a move can name the winner.
    monkeypatch.setattr(helpers, "ECHO_SERVER_CODE", helpers.ECHO_SERVER_CODE.replace(
        "if (m.payouts)",
        'if (m.winner != null) result.outcome = {kind: "win", winner_ids: [ctx.players[m.winner].id]};\n'
        "    if (m.payouts)"))
    if request.param == "memory":
        return Api()
    from game_platform.scaling_service import ScalablePlatform
    from game_platform.tests.fake_firestore import query_store
    store = query_store()
    api = Api(store=store)
    api.client.app.state.platform = ScalablePlatform(store=store, clock=api.client.app.state.platform._clock)
    return api


def verify(api: Api, user_id: str) -> None:
    store = api.client.app.state.platform._store
    user = store.get_user(user_id)
    account = LinkedAccount(kind="google", identifier="subject-" + user_id, linked_at=user.created_at)
    with_account = replace(user, linked_accounts=(account,))
    if hasattr(store, "atomic"):
        with store.atomic():
            store.put_user(with_account)
    else:
        store.put_user(with_account)


def play(api: Api, game: str, first: str, second: str, winner: str, moves: int = 6) -> None:
    """A two-player match of [moves] alternating moves that [winner] wins."""
    match = api.new_match(owner=first, game_id=game, joiners=[second])
    for number in range(moves):
        current = api.ok("GET", f"/matches/{match}", as_user=first)
        seats = [player["user_id"] for player in current["players"]]
        turn = current["turn_of_player_indices"][0]
        body = {"turn_indices": [1 - turn]}
        if number == moves - 1:
            body = {"turn_indices": None, "winner": seats.index(winner)}
        response = api.request("POST", f"/matches/{match}/moves", as_user=seats[turn], json={"move": body})
        assert response.status_code == 201, response.text


def daily(api: Api, user: str) -> dict:
    return api.ok("GET", "/users/me/daily", as_user=user)


def missions(status: dict) -> dict:
    return {m["id"]: m["progress"] for m in status["missions"]}


@pytest.fixture
def setup(api: Api):
    ann, bob = api.new_user("ann"), api.new_user("bob")
    game = api.new_game(owner=ann, allowed_player_counts=(2,))
    return ann, bob, game


def test_playing_people_fills_missions_and_pays_verified_accounts(api: Api, setup):
    ann, bob, game = setup
    verify(api, ann)
    verify(api, bob)
    play(api, game, ann, bob, winner=ann)
    status = daily(api, ann)
    # Joining an invite makes the two players friends, so that mission counts too.
    assert missions(status) == {"moves": 3, "computer_win": 0, "people_moves": 3, "friend_move": 1, "people_win": 1}
    assert status["streak"] == 1 and status["token_balance"] == 2
    assert daily(api, bob)["token_balance"] == 1  # moves mission only
    play(api, game, ann, bob, winner=ann)
    assert daily(api, ann)["token_balance"] == 2  # once a day


def test_guests_build_streaks_but_earn_no_tokens(api: Api, setup):
    ann, bob, game = setup
    play(api, game, ann, bob, winner=ann)
    status = daily(api, ann)
    assert status["streak"] == 1 and status["token_balance"] == 0 and status["rewards_eligible"] is False


def test_no_reward_against_an_unverified_opponent_or_for_an_instant_win(api: Api, setup):
    ann, bob, game = setup
    verify(api, ann)
    play(api, game, ann, bob, winner=ann)
    assert daily(api, ann)["token_balance"] == 0
    verify(api, bob)
    cat = api.new_user("cat")
    verify(api, cat)
    play(api, game, ann, cat, winner=ann, moves=2)
    assert missions(daily(api, ann))["people_win"] == 1  # from the first, longer match only


def test_synced_computer_matches_count_but_never_pay(api: Api, setup):
    ann, _, game = setup
    verify(api, ann)
    version = api.ok("GET", f"/games/{game}")["version"]
    moves = [{"move_number": n + 1, "player_index": n % 2,
              "next_turn_player_indices": None if n == 9 else [(n + 1) % 2]} for n in range(10)]
    snapshot = {
        "id": "local-engagement-1", "game_id": game, "game_version": version, "match_kind": "computer",
        "players": [{"player_index": 0, "id": "me", "kind": "human", "user_id": ann},
                    {"player_index": 1, "id": "bot", "kind": "computer"}],
        "status": "over", "state": {}, "logicState": {}, "initialState": {}, "initialTurn": [0],
        "turn_of_player_indices": None, "outcome": {"kind": "win", "winner_indices": [0]},
        "moves": moves, "move_count": 10, "practiceSeed": 1, "created_at": "2026-01-01T00:00:00+00:00",
    }
    body = {"match": snapshot, "expected_revision": 0}
    api.ok("POST", "/matches/single-player-sync", as_user=ann, json=body)
    api.ok("POST", "/matches/single-player-sync", as_user=ann, json=body)  # a retry adds nothing
    status = daily(api, ann)
    assert missions(status)["moves"] == 5 and missions(status)["computer_win"] == 1
    assert status["streak"] == 1 and status["token_balance"] == 0


def test_buying_freezes_and_reviving(api: Api, setup):
    ann = api.new_user("rich", tokens=100)
    first = api.ok("POST", "/users/me/daily/freeze", as_user=ann)
    assert first["freezes"] == 1 and first["token_balance"] == 90
    api.ok("POST", "/users/me/daily/freeze", as_user=ann)
    assert api.request("POST", "/users/me/daily/freeze", as_user=ann).status_code == 409
    assert api.request("POST", "/users/me/daily/revive", as_user=ann).status_code == 409
    assert daily(api, ann)["token_balance"] == 80
    poor = api.new_user("poor")
    response = api.request("POST", "/users/me/daily/freeze", as_user=poor)
    assert response.status_code == 409 and "tokens" in response.text


def test_leaderboard_appears_after_placement_matches(api: Api, setup):
    ann, bob, game = setup
    for _ in range(engagement.PLACEMENT_MATCHES - 1):
        play(api, game, ann, bob, winner=ann)
    board = api.ok("GET", f"/games/{game}/leaderboard", as_user=ann)
    assert board["entries"] == [] and board["you"]["matches"] == 4 and board["you"]["rank"] is None
    play(api, game, ann, bob, winner=ann)
    board = api.ok("GET", f"/games/{game}/leaderboard", as_user=bob)
    assert [(row["display_name"], row["rank"]) for row in board["entries"]] == [("ann", 1), ("bob", 2)]
    assert board["entries"][0]["rating"] > 1500 > board["entries"][1]["rating"]
    assert board["you"]["rank"] == 2 and board["entries"][1]["you"] is True
    assert "user_id" not in board["entries"][0]
    anonymous = api.ok("GET", f"/games/{game}/leaderboard")
    assert anonymous["you"] is None and len(anonymous["entries"]) == 2
    assert api.request("GET", "/games/missing/leaderboard").status_code == 404
