from dataclasses import replace

from game_platform.cosmetics import COSMETICS, display_picture
from game_platform.service import GamePlatform, _refresh_profile_from_provider
from game_platform.store import InMemoryStore
from game_platform.tests.helpers import Api, error


def _api_with_tokens(tokens: int) -> tuple[Api, str, InMemoryStore]:
    store = InMemoryStore()
    api = Api(store=store)
    alice = api.new_user("alice")
    store.put_user(replace(store.get_user(alice), token_balance=tokens))
    return api, alice, store


def _merge_body(into_user_id: str, api: Api) -> dict:
    return {"into_user_id": into_user_id, "into_password": api.passwords_by_user_id[into_user_id]}


def _avatar_id() -> str:
    return next(c.id for c in COSMETICS if c.kind == "avatar")


def test_catalog_is_public_and_sells_the_reserved_profile_pictures() -> None:
    api = Api()
    catalog = api.ok("GET", "/store/cosmetics")
    avatars = [item for item in catalog if item["kind"] == "avatar"]
    assert len(avatars) == 10
    assert len({item["picture"] for item in avatars}) == 10
    assert {item["id"] for item in catalog} >= {"frame-gold", "name-aqua"}


def test_store_shows_the_callers_balance_and_ownership() -> None:
    api, alice, _ = _api_with_tokens(7)
    store = api.ok("GET", "/users/me/store", as_user=alice)
    assert store == {"token_balance": 7, "owned_cosmetic_ids": [], "equipped_cosmetic_ids": []}


def test_purchase_spends_tokens_from_the_balance() -> None:
    api, alice, _ = _api_with_tokens(25)
    store = api.ok("POST", "/users/me/cosmetics/frame-bronze", as_user=alice)
    assert store["token_balance"] == 5
    assert store["owned_cosmetic_ids"] == ["frame-bronze"]
    assert api.ok("GET", "/users/me/store", as_user=alice)["token_balance"] == 5


def test_purchase_needs_enough_tokens_and_leaves_the_balance_alone() -> None:
    api, alice, _ = _api_with_tokens(0)
    response = api.request("POST", "/users/me/cosmetics/frame-silver", as_user=alice)
    assert error(response) == (409, "you don't have enough tokens")
    assert api.ok("GET", "/users/me/store", as_user=alice)["token_balance"] == 0


def test_cannot_buy_the_same_cosmetic_twice_or_an_unknown_one() -> None:
    api, alice, _ = _api_with_tokens(100)
    api.ok("POST", "/users/me/cosmetics/name-aqua", as_user=alice)
    twice = api.request("POST", "/users/me/cosmetics/name-aqua", as_user=alice)
    assert error(twice) == (409, "you already own this cosmetic")
    unknown = api.request("POST", "/users/me/cosmetics/no-such-thing", as_user=alice)
    assert error(unknown) == (404, "cosmetic not found")


def test_equipping_replaces_the_cosmetic_of_the_same_kind() -> None:
    api, alice, _ = _api_with_tokens(500)
    for cosmetic_id in ("frame-bronze", "frame-gold", "name-aqua"):
        api.ok("POST", f"/users/me/cosmetics/{cosmetic_id}", as_user=alice)

    api.ok("PUT", "/users/me/equipped/frame-bronze", as_user=alice)
    store = api.ok("PUT", "/users/me/equipped/frame-gold", as_user=alice)
    assert store["equipped_cosmetic_ids"] == ["frame-gold"]

    store = api.ok("PUT", "/users/me/equipped/name-aqua", as_user=alice)
    assert store["equipped_cosmetic_ids"] == ["frame-gold", "name-aqua"]


def test_equipping_needs_ownership() -> None:
    api, alice, _ = _api_with_tokens(0)
    response = api.request("PUT", "/users/me/equipped/frame-gold", as_user=alice)
    assert error(response) == (409, "you don't own this cosmetic")


def test_unequip_is_idempotent() -> None:
    api, alice, _ = _api_with_tokens(50)
    api.ok("POST", "/users/me/cosmetics/name-ember", as_user=alice)
    api.ok("PUT", "/users/me/equipped/name-ember", as_user=alice)
    for _ in range(2):
        store = api.ok("DELETE", "/users/me/equipped/name-ember", as_user=alice)
        assert store["equipped_cosmetic_ids"] == []
        assert store["owned_cosmetic_ids"] == ["name-ember"]


def test_other_players_see_the_frame_and_name_color_worn() -> None:
    api, alice, _ = _api_with_tokens(500)
    bob = api.new_user("bob")
    api.ok("POST", "/users/me/cosmetics/frame-gold", as_user=alice)
    api.ok("POST", "/users/me/cosmetics/name-aqua", as_user=alice)
    api.ok("PUT", "/users/me/equipped/frame-gold", as_user=alice)
    api.ok("PUT", "/users/me/equipped/name-aqua", as_user=alice)
    seen = api.ok("GET", f"/users/{alice}", as_user=bob)
    assert (seen["frame"], seen["name_color"]) == ("frame-gold", "#4fd1c5")


def test_a_bought_avatar_is_seen_by_others_and_taking_it_off_restores_the_original() -> None:
    api, alice, store = _api_with_tokens(50)
    bob = api.new_user("bob")
    original = store.get_user(alice).picture_url
    api.ok("POST", f"/users/me/cosmetics/{_avatar_id()}", as_user=alice)
    api.ok("PUT", f"/users/me/equipped/{_avatar_id()}", as_user=alice)

    worn = next(c for c in COSMETICS if c.id == _avatar_id())
    assert api.ok("GET", f"/users/{alice}", as_user=bob)["picture_url"] == worn.picture
    # The user's own picture is untouched; only what others see changes.
    assert store.get_user(alice).picture_url == original

    api.ok("DELETE", f"/users/me/equipped/{_avatar_id()}", as_user=alice)
    assert api.ok("GET", f"/users/{alice}", as_user=bob)["picture_url"] == original


def test_a_provider_picture_refresh_does_not_replace_a_worn_avatar() -> None:
    platform = GamePlatform(store=InMemoryStore())
    user = platform.create_user(display_name="alice", picture_url="https://example.com/old.png")
    platform._store.put_user(replace(user, token_balance=50))
    platform.purchase_cosmetic(caller_id=user.id, cosmetic_id=_avatar_id())
    platform.equip_cosmetic(caller_id=user.id, cosmetic_id=_avatar_id())

    current = platform.get_user(user.id)
    refreshed = _refresh_profile_from_provider(
        current, display_name="alice", email="", picture_url="https://example.com/new.png"
    )
    # The provider's photo may replace the stored picture, but the worn avatar is
    # what everyone sees.
    worn = next(c for c in COSMETICS if c.id == _avatar_id())
    assert display_picture(refreshed) == worn.picture


def test_merging_moves_both_accounts_tokens_to_the_survivor() -> None:
    api, alice, store = _api_with_tokens(30)
    bob = api.new_user("bob")
    store.put_user(replace(store.get_user(bob), token_balance=12))
    api.ok("POST", f"/users/{bob}/merge", as_user=bob, json=_merge_body(alice, api))
    assert api.ok("GET", "/users/me/store", as_user=alice)["token_balance"] == 42
    assert store.get_user(bob).token_balance == 0


def test_merging_refunds_a_cosmetic_both_accounts_bought_and_keeps_worn_ones() -> None:
    api, alice, store = _api_with_tokens(100)
    bob = api.new_user("bob")
    store.put_user(replace(store.get_user(bob), token_balance=100))
    for user in (alice, bob):
        api.ok("POST", "/users/me/cosmetics/frame-silver", as_user=user)
    api.ok("POST", "/users/me/cosmetics/name-aqua", as_user=bob)
    api.ok("PUT", "/users/me/equipped/name-aqua", as_user=bob)

    api.ok("POST", f"/users/{bob}/merge", as_user=bob, json=_merge_body(alice, api))
    store_after = api.ok("GET", "/users/me/store", as_user=alice)
    # Alice: 100 - 50 (silver) = 50. Bob: 100 - 50 - 30 (aqua) = 20. The silver both
    # bought is refunded in full, so the survivor holds 50 + 20 + 50.
    assert store_after["owned_cosmetic_ids"] == ["frame-silver", "name-aqua"]
    assert store_after["equipped_cosmetic_ids"] == ["name-aqua"]
    assert store_after["token_balance"] == 120


