"""Core bundle recreation tests: reasoned idempotent ledger, daily grant
reconciliation, match finish stats, streaks, daily challenges, leaderboards,
the avatar picker and store v1."""

import datetime as dt
from dataclasses import replace

from game_platform import core_rewards
from game_platform.avatars import STORE_AVATARS, USER_AVATARS
from game_platform.models import LinkedAccount, Match, PlayerStats, Seat, User
from game_platform.service import GamePlatform
from game_platform.store import InMemoryStore
from game_platform.tests.fake_firestore import query_store
from game_platform.tests.helpers import Api, error

UTC = dt.timezone.utc


def _verified(platform: GamePlatform, name: str):
    user = platform.create_user(display_name=name)
    linked = LinkedAccount(kind="email", identifier=f"{name}@example.com", linked_at=user.created_at)
    platform._store.put_user(replace(user, linked_accounts=(linked,)))
    return platform._store.get_user(user.id)


def _finish(platform: GamePlatform, *, match_id: str, game_id: str, winner, loser,
            bet: int = 0, day: dt.datetime | None = None):
    """Save a finished two-human match through the platform finish path."""
    now = day or dt.datetime(2026, 12, 9, 15, 0, tzinfo=UTC)
    seats = (
        Seat(player_index=0, kind="human", user_id=winner.id),
        Seat(player_index=1, kind="human", user_id=loser.id),
    )
    match = Match(
        id=match_id, game_id=game_id, owner_user_id=winner.id, game_version=1,
        status="over", seats=seats, state={"winner": winner.id},
        turn_of_player_indices=None, end_reason="finished", moves=(),
        hidden_for_user_ids=frozenset(), created_at=now, updated_at=now,
        outcome={"kind": "win", "winner_indices": [0]},
        bet_per_player=bet, token_pot=bet * 2, match_kind="multiplayer",
    )
    platform._store.put_match(replace(match, status="ongoing", end_reason=None))
    return platform._save(match)


def test_ledger_entry_id_is_deterministic():
    first = core_rewards.ledger_entry_id("u1", "match_win", "match:m1")
    assert first == core_rewards.ledger_entry_id("u1", "match_win", "match:m1")
    assert first != core_rewards.ledger_entry_id("u1", "match_win", "match:m2")
    assert len(first) == 64


def test_award_tokens_is_idempotent():
    store = InMemoryStore()
    platform = GamePlatform(store=store)
    user = _verified(platform, "alice")
    assert platform._award_tokens(user, 5, reason="match_win", source="match:m1") is True
    platform._store.put_user(replace(user, token_balance=user.token_balance + 5))
    user = platform._store.get_user(user.id)
    assert platform._award_tokens(user, 5, reason="match_win", source="match:m1") is False
    movements = [m for m in store.list_token_movements(limit=100) if m.reason == "match_win"]
    assert len(movements) == 1
    assert movements[0].source == "match:m1"
    assert movements[0].id == core_rewards.ledger_entry_id(user.id, "match_win", "match:m1")


def test_daily_grant_never_doubles_across_paths():
    store = InMemoryStore()
    platform = GamePlatform(store=store)
    user = _verified(platform, "bob")
    # The lazy verified-login grant and POST /auth/daily-login share one path:
    # claiming twice on the same day pays once, 10 tokens, cap bookkeeping intact.
    first = platform.claim_daily_login(caller_id=user.id)
    second = platform.claim_daily_login(caller_id=user.id)
    assert first.token_balance == second.token_balance == 10
    grants = [m for m in store.list_token_movements(limit=100) if m.amount > 0]
    assert len(grants) == 1


def test_finish_updates_stats_and_mints_win_and_challenge_rewards():
    store = InMemoryStore()
    platform = GamePlatform(store=store)
    alice = _verified(platform, "carol")
    bob = _verified(platform, "dave")
    _finish(platform, match_id="m1", game_id="g1", winner=alice, loser=bob)
    stats = store.get_player_stats(alice.id)
    assert (stats.wins, stats.losses, stats.matches_played) == (1, 0, 1)
    assert store.get_player_stats(bob.id).losses == 1
    # Win reward 5 plus the win-1 challenge reward 5, minted once each.
    assert store.get_user(alice.id).token_balance == 10
    assert store.get_user(alice.id).streak_count == 1
    panel = platform.daily_panel(caller_id=alice.id)
    win_challenge = next(c for c in panel["challenges"] if c["id"] == "win-1")
    assert win_challenge["completed"] is True and win_challenge["rewarded"] is True


def test_staked_match_accrues_stats_but_mints_nothing():
    store = InMemoryStore()
    platform = GamePlatform(store=store)
    alice = _verified(platform, "erin")
    bob = _verified(platform, "frank")
    _finish(platform, match_id="m2", game_id="g1", winner=alice, loser=bob, bet=10)
    assert store.get_player_stats(alice.id).wins == 1
    assert store.get_user(alice.id).token_balance == 0
    # Win 5 plus challenge 5 are deferred, not minted.
    assert store.get_user(alice.id).unminted_reward_tokens == 10


def test_guest_rewards_backfill_on_verification():
    store = InMemoryStore()
    platform = GamePlatform(store=store)
    guest = platform.create_user(display_name="guest")
    other = _verified(platform, "gina")
    _finish(platform, match_id="m3", game_id="g1", winner=guest, loser=other)
    saved_guest = store.get_user(guest.id)
    assert saved_guest.token_balance == 0
    assert saved_guest.unminted_reward_tokens == 10
    linked = LinkedAccount(kind="email", identifier="guest@example.com", linked_at=saved_guest.created_at)
    store.put_user(replace(saved_guest, linked_accounts=(linked,)))
    granted = platform.claim_daily_login(caller_id=guest.id)
    # Backfilled 10 plus the first verified daily grant of 10.
    assert granted.token_balance == 20
    assert granted.unminted_reward_tokens == 0
    again = platform.claim_daily_login(caller_id=guest.id)
    assert again.token_balance == 20


def test_play_three_different_games_challenge():
    store = InMemoryStore()
    platform = GamePlatform(store=store)
    alice = _verified(platform, "heidi")
    bob = _verified(platform, "ivan")
    for index, game_id in enumerate(("g1", "g2", "g3")):
        _finish(platform, match_id=f"mp{index}", game_id=game_id, winner=bob, loser=alice)
    panel = platform.daily_panel(caller_id=alice.id)
    challenge = next(c for c in panel["challenges"] if c["id"] == "play-3-games")
    assert challenge["progress"] == 3 and challenge["completed"] is True


def test_streak_spans_new_york_days_and_completes_keep_streak():
    store = InMemoryStore()
    moments = [dt.datetime(2026, 12, 9, 15, 0, tzinfo=UTC)]
    platform = GamePlatform(store=store, clock=lambda: moments[0])
    alice = _verified(platform, "judy")
    bob = _verified(platform, "kyle")
    _finish(platform, match_id="s1", game_id="g1", winner=alice, loser=bob, day=moments[0])
    moments[0] = dt.datetime(2026, 12, 10, 15, 0, tzinfo=UTC)
    _finish(platform, match_id="s2", game_id="g1", winner=alice, loser=bob, day=moments[0])
    saved = store.get_user(alice.id)
    assert saved.streak_count == 2 and saved.streak_best == 2
    assert saved.streak_last_play_day == core_rewards.day_ny(moments[0])
    panel = platform.daily_panel(caller_id=alice.id)
    assert panel["streak"]["count"] == 2
    keep = next(c for c in panel["challenges"] if c["id"] == "keep-streak")
    assert keep["completed"] is True


def test_single_human_match_is_not_competitive():
    store = InMemoryStore()
    platform = GamePlatform(store=store)
    alice = _verified(platform, "liam")
    now = dt.datetime(2026, 12, 9, 15, 0, tzinfo=UTC)
    match = Match(
        id="solo1", game_id="g1", owner_user_id=alice.id, game_version=1,
        status="over", seats=(Seat(player_index=0, kind="human", user_id=alice.id),
                              Seat(player_index=1, kind="computer", user_id=None)),
        state={"winner": alice.id}, turn_of_player_indices=None,
        end_reason="finished", moves=(), hidden_for_user_ids=frozenset(),
        created_at=now, updated_at=now, match_kind="computer",
    )
    platform._store.put_match(replace(match, status="ongoing", end_reason=None))
    platform._save(match)
    assert store.get_player_stats(alice.id) is None


def test_leaderboard_global_and_friends_via_api():
    api = Api()
    alice = api.new_user("alice")
    bob = api.new_user("bob")
    carol = api.new_user("carol")
    store = api.platform._store
    store.put_player_stats(PlayerStats(user_id=alice, wins=3, losses=1, matches_played=4))
    store.put_player_stats(PlayerStats(user_id=bob, wins=5, losses=0, matches_played=5))
    store.put_player_stats(PlayerStats(user_id=carol, wins=1, losses=2, matches_played=3))
    board = api.ok("GET", "/leaderboard", as_user=alice)
    assert [row["user_id"] for row in board["entries"]] == [bob, alice, carol]
    # Friends scope: only the caller until a co-participant match links them.
    friends = api.ok("GET", "/leaderboard", as_user=alice, params={"scope": "friends"})
    assert [row["user_id"] for row in friends["entries"]] == [alice]
    now = dt.datetime(2026, 12, 9, 15, 0, tzinfo=UTC)
    store.put_match(Match(
        id="link1", game_id="g1", owner_user_id=alice, game_version=1,
        status="over", seats=(Seat(player_index=0, kind="human", user_id=alice),
                              Seat(player_index=1, kind="human", user_id=bob)),
        state={}, turn_of_player_indices=None, end_reason="finished", moves=(),
        hidden_for_user_ids=frozenset(), created_at=now, updated_at=now,
        match_kind="multiplayer"))
    friends = api.ok("GET", "/leaderboard", as_user=alice, params={"scope": "friends"})
    assert [row["user_id"] for row in friends["entries"]] == [bob, alice]


def test_friends_leaderboard_checks_ranked_referrals_in_a_large_user_directory():
    store = query_store("friends_leaderboard")
    api = Api(store=store)
    try:
        caller = api.new_user("Inviter")
        referral = api.new_user("Referred player")
        unrelated = api.new_user("Unrelated player")
        store.put_user(replace(store.get_user(referral), invited_by_user_id=caller))
        store.put_player_stats(PlayerStats(user_id=caller, wins=1))
        store.put_player_stats(PlayerStats(user_id=referral, wins=2))
        store.put_player_stats(PlayerStats(user_id=unrelated, wins=3))
        now = dt.datetime(2026, 12, 9, tzinfo=UTC)
        with store.atomic():
            for index in range(100):
                store.put_user(User(id=f"unranked-{index}", display_name="Unranked",
                                    password="fixture", created_at=now, updated_at=now))

        board = api.ok("GET", "/leaderboard", as_user=caller, params={"scope": "friends"})
        assert [row["user_id"] for row in board["entries"]] == [referral, caller]
    finally:
        api.client.close()
        store.close()


def test_daily_panel_endpoint_shape():
    api = Api()
    alice = api.new_user("alice")
    panel = api.ok("GET", "/me/daily-panel", as_user=alice)
    assert panel["token_balance"] == 0
    assert {c["id"] for c in panel["challenges"]} == {"win-1", "play-3-games", "keep-streak"}
    assert panel["streak"]["count"] == 0


def test_store_catalog_and_idempotent_purchase():
    api = Api()
    alice = api.new_user("alice", tokens=100)
    catalog = api.ok("GET", "/store/catalog", as_user=alice)
    avatars = [item for item in catalog["items"] if item["kind"] == "avatar"]
    frames = [item for item in catalog["items"] if item["kind"] == "frame"]
    assert avatars and all(item["price"] == 25 for item in avatars)
    assert len(frames) == 4
    item = avatars[0]
    bought = api.ok("POST", "/store/purchase", as_user=alice,
                    json={"item_id": item["id"], "idempotency_key": "order-1"})
    assert bought["token_balance"] == 75
    replay = api.ok("POST", "/store/purchase", as_user=alice,
                    json={"item_id": item["id"], "idempotency_key": "order-1"})
    assert replay["token_balance"] == 75
    store = api.platform._store
    charges = [m for m in store.list_token_movements(limit=100) if m.reason == "store_purchase"]
    assert len(charges) == 1 and charges[0].amount == -25


def test_store_purchase_needs_balance():
    api = Api()
    alice = api.new_user("alice")
    catalog = api.ok("GET", "/store/catalog", as_user=alice)
    response = api.request("POST", "/store/purchase", as_user=alice,
                           json={"item_id": catalog["items"][0]["id"], "idempotency_key": "k1"})
    assert error(response)[0] == 409


def test_avatar_picker_allow_list_and_persistence():
    api = Api()
    alice = api.new_user("alice")
    panel = api.ok("GET", "/me/avatar", as_user=alice)
    assert panel["picture_url"] in USER_AVATARS
    choice = USER_AVATARS[0]
    updated = api.ok("POST", "/me/avatar", as_user=alice, json={"picture_url": choice})
    assert updated["picture_url"] == choice
    rejected = api.request("POST", "/me/avatar", as_user=alice,
                           json={"picture_url": "https://example.com/photo.png"})
    assert error(rejected)[0] == 400
    # The choice survives a restart: the startup backfill must not overwrite it.
    GamePlatform(store=api.platform._store)
    assert api.platform._store.get_user(alice).picture_url == choice


def test_store_avatar_requires_ownership():
    api = Api()
    alice = api.new_user("alice", tokens=100)
    store_picture = STORE_AVATARS[0]
    rejected = api.request("POST", "/me/avatar", as_user=alice, json={"picture_url": store_picture})
    assert error(rejected)[0] == 409
    catalog = api.ok("GET", "/store/catalog", as_user=alice)
    item = next(i for i in catalog["items"] if i["picture"] == store_picture)
    api.ok("POST", "/store/purchase", as_user=alice,
           json={"item_id": item["id"], "idempotency_key": "buy-avatar"})
    updated = api.ok("POST", "/me/avatar", as_user=alice, json={"picture_url": store_picture})
    assert updated["picture_url"] == store_picture


def test_update_user_rejects_non_catalog_picture():
    api = Api()
    alice = api.new_user("alice")
    response = api.request("PATCH", f"/users/{alice}", as_user=alice,
                           json={"picture_url": "https://example.com/x.png"})
    assert error(response)[0] == 400


def test_snapshot_round_trip_keeps_stats_and_progress():
    store = InMemoryStore()
    # Pin the platform clock to the match day used by _finish: challenge
    # progress is recorded under the clock day, and this test queries the
    # 2026-12-09 rows explicitly. With the real clock the test fails on any
    # later date (verified failing on the unmerged core branch on 2026-12-10).
    platform = GamePlatform(store=store, clock=lambda: dt.datetime(2026, 12, 9, 15, 0, tzinfo=UTC))
    alice = _verified(platform, "mona")
    bob = _verified(platform, "noah")
    _finish(platform, match_id="snap1", game_id="g1", winner=alice, loser=bob)
    restored = InMemoryStore.of_snapshot(store.snapshot())
    assert restored.get_player_stats(alice.id).wins == 1
    rows = restored.list_daily_challenge_progress(user_id=alice.id, day=core_rewards.day_ny(dt.datetime(2026, 12, 9, 15, 0, tzinfo=UTC)))
    assert any(row.challenge_id == "win-1" and row.completed for row in rows)
    assert restored.get_user(alice.id).streak_count == 1


def test_winner_derivation_matches_result_out_logic():
    now = dt.datetime(2026, 12, 9, 15, 0, tzinfo=UTC)
    match = Match(
        id="w1", game_id="g1", owner_user_id="u1", game_version=1, status="over",
        seats=(Seat(player_index=0, kind="human", user_id="u1"),
               Seat(player_index=1, kind="human", user_id="u2")),
        state={"winner": "u2"}, turn_of_player_indices=None, end_reason="finished",
        moves=(), hidden_for_user_ids=frozenset(), created_at=now, updated_at=now)
    assert core_rewards.winner_seat_indices(match) == (1,)
    assert core_rewards.is_competitive_finish(match) is True
