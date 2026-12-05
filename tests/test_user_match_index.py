"""Personal match pages use user-owned IDs and batch point reads."""

from dataclasses import replace
from unittest.mock import patch

from game_platform import user_match_index
from game_platform.tests.fake_firestore import query_store
from game_platform.tests.helpers import Api


def test_index_pages_and_updates_match_visibility_without_collection_queries(monkeypatch):
    monkeypatch.setattr(user_match_index, "LEAF_SIZE", 2)
    store = query_store("indexed_matches")
    api = Api(store=store)
    try:
        alice, bob = api.new_user("Alice"), api.new_user("Bob")
        game = api.new_game(owner=alice)
        match_ids = [api.new_match(owner=alice, game_id=game) for _ in range(5)]
        shared = api.new_match(owner=alice, joiners=[bob], game_id=game)
        match_ids.append(shared)
        filters = [("visible_to", "array_contains", alice)]
        index = store.raw_get(store.ref("users", alice))["match_ids"]
        assert index["ready"] and index["children"]
        with patch.object(store, "_query", side_effect=AssertionError("collection query")):
            first = store.page("matches", filters=filters, scope=alice, limit=2)
            second = store.page("matches", filters=filters, scope=alice, limit=2,
                                cursor=first.next_cursor)
            last = store.page("matches", filters=filters, scope=alice, limit=2,
                              cursor=second.next_cursor)
            assert {row.id for page in [first, second, last] for row in page.items} == set(match_ids)
            assert last.next_cursor is None
            match = store.get_match(shared)
            store.put_match(replace(match, hidden_for_user_ids=frozenset({alice})))
            assert shared not in {m.id for m in store.list_visible_matches_involving(alice)}
            assert shared in {m.id for m in store.list_visible_matches_involving(bob)}
            store.delete_match(shared)
            assert shared not in {m.id for m in store.list_visible_matches_involving(bob)}
    finally:
        store.close()


def test_existing_users_backfill_without_switching_to_a_partial_index(monkeypatch):
    monkeypatch.setattr(user_match_index, "BACKFILL_PAGE", 2)
    store = query_store("match_index_backfill")
    api = Api(store=store)
    try:
        user = api.new_user("Legacy user")
        game = api.new_game(owner=user)
        expected = {api.new_match(owner=user, game_id=game) for _ in range(3)}
        user_ref = store.ref("users", user)
        row = store.raw_get(user_ref)
        row.pop("match_ids")
        store.raw_put(user_ref, row)
        filters = [("visible_to", "array_contains", user)]
        first = store.page("matches", filters=filters, scope=user)
        assert {match.id for match in first.items} == expected
        assert not store.raw_get(user_ref)["match_ids"]["ready"]
        second = store.page("matches", filters=filters, scope=user)
        assert {match.id for match in second.items} == expected
        assert store.raw_get(user_ref)["match_ids"]["ready"]
        with patch.object(store, "_query", side_effect=AssertionError("collection query")):
            filtered = store.page("matches", filters=filters + [("game_id", "==", game)], scope=user)
            assert {match.id for match in filtered.items} == expected
    finally:
        store.close()
