"""Random-opponent lobbies and the retired public matchmaking routes."""

from dataclasses import replace

import pytest

from game_platform.tests.helpers import Api


def test_random_opponents_use_game_player_count_and_elo(api: Api) -> None:
    alice, bob, carol, dave = [api.new_user(name) for name in ("Alice", "Bob", "Carol", "Dave")]
    game = api.new_game(owner=alice, allowed_player_counts=(2, 3))
    other_game = api.new_game(owner=alice)
    store = api.platform._store
    for user_id, rating in [(bob, 1599), (carol, 1600)]:
        user = store.get_user(user_id)
        store.put_user(replace(user, game_ratings={game: rating}))

    bracket = "/matches/random-opponent/bracket"
    assert api.request("GET", bracket, params={"game_id": game}).status_code == 401
    for user_id, game_id, lower in [
        (alice, game, 1500), (bob, game, 1500), (carol, game, 1600), (carol, other_game, 1500),
    ]:
        assert api.ok("GET", bracket, as_user=user_id, params={"game_id": game_id}) == {
            "lower": lower, "upper": lower + 99,
        }

    def find(user_id, players=2, game_id=game):
        return api.ok("POST", "/matches/random-opponent", as_user=user_id,
                      json={"game_id": game_id, "target_player_count": players})

    lobby = find(alice)
    match_id = lobby["id"]
    path = f"/matches/{match_id}"
    assert lobby["random_opponent"] and lobby["invite_code"]
    assert lobby["status"] == "waiting_for_players"
    assert find(alice)["id"] == match_id
    assert find(alice, 3)["id"] != match_id
    assert find(alice, game_id=other_game)["id"] != match_id
    assert find(carol)["id"] != match_id
    assert api.ok("GET", path, as_user=alice)["invite_code"] == lobby["invite_code"]
    assert api.ok("POST", path + "/invites", as_user=alice)["token"] == lobby["invite_code"]
    assert api.request("POST", path + "/share", as_user=alice, json={"channel": "share_link"}).status_code == 204
    assert api.request("POST", path + "/join", as_user=dave).status_code == 404
    assert api.request("POST", path + "/start", as_user=alice).status_code == 409
    for suffix in ("", "/history", "/game", "/moves"):
        assert api.request("GET", path + suffix, as_user=dave).status_code == 200
        assert api.request("GET", path + suffix).status_code == 200

    started = find(bob)
    assert started["id"] == match_id and started["status"] == "ongoing"
    assert sorted(player["rating"] for player in started["players"]) == [1500, 1599]
    assert started["invite_code"] == lobby["invite_code"]
    notifications = api.ok("GET", "/users/me/notifications", as_user=alice)["items"]
    assert any(row["event"] == "random_match_started" and row["match_id"] == match_id
               for row in notifications)
    assert api.request("GET", path, as_user=dave).status_code == 200
    assert find(dave)["id"] != match_id


def test_random_lobby_rechecks_elo_and_keeps_remaining_players(api: Api) -> None:
    alice, bob, carol, dave, eve = [api.new_user(name) for name in ("Alice", "Bob", "Carol", "Dave", "Eve")]
    game = api.new_game(owner=alice, allowed_player_counts=(2, 3))

    def find(user_id):
        return api.ok("POST", "/matches/random-opponent", as_user=user_id,
                      json={"game_id": game, "target_player_count": 3})

    match_id = find(alice)["id"]
    assert find(bob)["id"] == match_id
    path = f"/matches/{match_id}"
    assert api.request("POST", path + "/start", as_user=alice).status_code == 409
    store = api.platform._store
    owner = store.get_user(alice)
    store.put_user(replace(owner, game_ratings={game: 1499}))

    waiting = find(carol)
    assert waiting["id"] == match_id and waiting["status"] == "waiting_for_players"
    assert waiting["owner_user_id"] == bob
    assert api.request("GET", path, as_user=alice).status_code == 200
    api.ok("POST", path + "/leave", as_user=bob)
    assert find(dave)["owner_user_id"] == carol
    started = find(eve)
    assert started["id"] == match_id and started["status"] == "ongoing"
    assert {player["user_id"] for player in started["players"]} == {carol, dave, eve}


@pytest.mark.parametrize("path", ["/matches/open", "/v2/matches/open"])
def test_open_match_listing_is_removed(api: Api, path: str) -> None:
    assert api.request("GET", path).status_code == 404
    assert path not in api.client.app.openapi()["paths"]


def test_quick_match_is_removed(api: Api) -> None:
    owner = api.new_user("owner")
    game = api.new_game(owner=owner)
    response = api.request("POST", "/matchmaking/quick-match", as_user=owner,
                           json={"game_id": game})
    assert response.status_code == 404
    assert "/matchmaking/quick-match" not in api.client.app.openapi()["paths"]


def test_online_computer_configuration_is_removed(api: Api) -> None:
    owner = api.new_user("owner")
    match_id = api.new_match(owner=owner, game_id=api.new_game(owner=owner))
    response = api.request("PATCH", f"/matches/{match_id}", as_user=owner,
                           json={"num_computer_opponents": 1})
    assert response.status_code == 405
    assert "patch" not in api.client.app.openapi()["paths"]["/matches/{match_id}"]
