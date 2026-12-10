"""Join codes: the short lived 8 character codes on the Invite machine.

A join code is a second code type beside the permanent 4 letter match link
code (which these tests also prove is unchanged and cannot be redeemed as
a join code). Redeeming seats the player through accept_invite, so seating,
attribution and scoring match the link path.
"""

import datetime as dt
import re
from dataclasses import replace

import pytest

from game_platform.models import Seat
from game_platform.service import JOIN_CODE_ALPHABET, TooManyRequestsError
from game_platform.tests.helpers import Api, error

NOT_FOUND = (404, "join code not found or no longer valid")


def _lobby(api: Api, owner: str, *, counts: tuple[int, ...] = (2, 3, 4)) -> str:
    return api.new_match(owner=owner, game_id=api.new_game(owner=owner, allowed_player_counts=counts))


def _create(api: Api, match_id: str, *, as_user: str) -> dict:
    response = api.request("POST", f"/matches/{match_id}/join-code", as_user=as_user)
    assert response.status_code == 201, response.text
    return response.json()


def _get(api: Api, match_id: str, *, as_user: str) -> dict:
    return api.ok("GET", f"/matches/{match_id}/join-code", as_user=as_user)


def _redeem(api: Api, user: str, code: str):
    return api.request("POST", "/join-codes/redeem", as_user=user, json={"code": code})


# (1) Creation format and expiry


def test_creation_returns_an_8_char_code_from_the_alphabet_with_24h_expiry(api: Api) -> None:
    alice = api.new_user("alice")
    match_id = _lobby(api, alice)
    created = _create(api, match_id, as_user=alice)
    code = created["code"]
    assert len(code) == 8
    assert all(char in JOIN_CODE_ALPHABET for char in code)
    assert not set(code) & set("ILOU")
    created_at = dt.datetime.fromisoformat(created["created_at"])
    expires_at = dt.datetime.fromisoformat(created["expires_at"])
    assert expires_at - created_at == dt.timedelta(hours=24)
    # GET shows the same live code, and the stored record is a join code.
    assert _get(api, match_id, as_user=alice)["code"] == code
    invite = api.platform._store.get_invite(code)
    assert invite is not None and invite.purpose == "join_code"
    assert invite.match_id == match_id


def test_get_join_code_is_none_before_creation(api: Api) -> None:
    alice = api.new_user("alice")
    match_id = _lobby(api, alice)
    body = _get(api, match_id, as_user=alice)
    assert body["code"] is None and body["expires_at"] is None


# (13) Only players may create


def test_a_non_player_creating_a_code_gets_403(api: Api) -> None:
    alice, mallory = api.new_user("alice"), api.new_user("mallory")
    match_id = _lobby(api, alice)
    response = api.request("POST", f"/matches/{match_id}/join-code", as_user=mallory)
    assert response.status_code == 403
    response = api.request("GET", f"/matches/{match_id}/join-code", as_user=mallory)
    assert response.status_code == 403
    response = api.request("POST", f"/matches/{match_id}/join-code/revoke", as_user=mallory)
    assert response.status_code == 403


# (2) and (3): normalization, and redeeming seats the user


def test_redeem_normalizes_input_and_seats_the_user(api: Api) -> None:
    alice, bob = api.new_user("alice"), api.new_user("bob")
    match_id = _lobby(api, alice)
    code = _create(api, match_id, as_user=alice)["code"]
    typed = f"  {code[:4].lower()} - {code[4:].lower()} "
    joined = _redeem(api, bob, typed)
    assert joined.status_code == 200, joined.text
    assert api.summary(joined.json())["players"] == ["alice", "bob"]


# (4) Redeeming twice takes no second seat


def test_redeeming_twice_takes_no_second_seat(api: Api) -> None:
    alice, bob = api.new_user("alice"), api.new_user("bob")
    match_id = _lobby(api, alice)
    code = _create(api, match_id, as_user=alice)["code"]
    assert _redeem(api, bob, code).status_code == 200
    again = _redeem(api, bob, code)
    assert again.status_code == 200, again.text
    assert api.summary(again.json())["players"] == ["alice", "bob"]
    invite = api.platform._store.get_invite(code)
    assert [a.user_id for a in invite.acceptances] == [bob]


# (5) Uniform 404s, and the permanent code is not a join code


def test_wrong_empty_and_permanent_codes_all_get_the_uniform_404(api: Api) -> None:
    alice, bob = api.new_user("alice"), api.new_user("bob")
    match_id = _lobby(api, alice)
    _create(api, match_id, as_user=alice)
    assert error(_redeem(api, bob, "ZZZZZZZZ")) == NOT_FOUND
    assert error(_redeem(api, bob, "")) == NOT_FOUND
    assert error(_redeem(api, bob, "   ")) == NOT_FOUND
    permanent = api.ok("GET", f"/matches/{match_id}", as_user=alice)["invite_code"]
    assert re.fullmatch(r"[a-z]{4}", permanent)
    assert error(_redeem(api, bob, permanent)) == NOT_FOUND
    assert error(_redeem(api, bob, permanent.upper())) == NOT_FOUND
    # The permanent code still works as a link code, unchanged.
    joined = api.ok("POST", f"/invites/{permanent}/accept", as_user=bob)
    assert api.summary(joined)["players"] == ["alice", "bob"]


# (6) Expired codes


def test_an_expired_code_gets_the_uniform_404(api: Api) -> None:
    alice, bob = api.new_user("alice"), api.new_user("bob")
    match_id = _lobby(api, alice)
    code = _create(api, match_id, as_user=alice)["code"]
    invite = api.platform._store.get_invite(code)
    past = dt.datetime(2020, 1, 1, tzinfo=dt.timezone.utc)
    api.platform._store.put_invite(replace(invite, expires_at=past))
    assert error(_redeem(api, bob, code)) == NOT_FOUND
    # And GET no longer displays it as live.
    assert _get(api, match_id, as_user=alice)["code"] is None


# (7) Rotation and explicit revoke


def test_rotation_revokes_the_old_code_and_revoke_works(api: Api) -> None:
    alice, bob, carol = [api.new_user(name) for name in ("alice", "bob", "carol")]
    match_id = _lobby(api, alice)
    first = _create(api, match_id, as_user=alice)["code"]
    second = _create(api, match_id, as_user=alice)["code"]
    assert second != first
    assert api.platform._store.get_invite(first).revoked
    assert error(_redeem(api, bob, first)) == NOT_FOUND
    assert _redeem(api, bob, second).status_code == 200
    # Explicit revoke kills the live code for everyone else.
    response = api.request("POST", f"/matches/{match_id}/join-code/revoke", as_user=alice)
    assert response.status_code == 204, response.text
    assert _get(api, match_id, as_user=alice)["code"] is None
    assert error(_redeem(api, carol, second)) == NOT_FOUND


# (8) A full match's code is dead


def test_a_full_match_code_is_dead(api: Api) -> None:
    alice = api.new_user("alice")
    others = [api.new_user(name) for name in ("bob", "carol", "dave")]
    eve = api.new_user("eve")
    match_id = _lobby(api, alice)
    code = _create(api, match_id, as_user=alice)["code"]
    stored = api.platform._store.get_match(match_id)
    seats = (*stored.seats, *(
        Seat(player_index=index + 1, kind="human", user_id=user_id)
        for index, user_id in enumerate(others)
    ))
    api.platform._store.put_match(replace(stored, seats=seats))
    assert error(_redeem(api, eve, code)) == NOT_FOUND
    assert _get(api, match_id, as_user=alice)["code"] is None


# (9) A deleted match's code is dead


def test_a_deleted_match_code_is_dead(api: Api) -> None:
    alice, bob = api.new_user("alice"), api.new_user("bob")
    match_id = _lobby(api, alice)
    code = _create(api, match_id, as_user=alice)["code"]
    api.ok("DELETE", f"/matches/{match_id}", as_user=alice)
    assert error(_redeem(api, bob, code)) == NOT_FOUND


# (10) Started and finished matches


def test_a_started_match_code_is_dead_and_revoked(api: Api) -> None:
    alice, bob, carol = [api.new_user(name) for name in ("alice", "bob", "carol")]
    match_id = _lobby(api, alice)
    code = _create(api, match_id, as_user=alice)["code"]
    api.ok("POST", f"/matches/{match_id}/join", as_user=bob)
    api.ok("POST", f"/matches/{match_id}/start", as_user=alice)
    # The lifecycle hook revoked the code when the match started.
    assert api.platform._store.get_invite(code).revoked
    assert _get(api, match_id, as_user=alice)["code"] is None
    assert error(_redeem(api, carol, code)) == NOT_FOUND


def test_a_finished_match_code_is_dead(api: Api) -> None:
    alice, bob, carol = [api.new_user(name) for name in ("alice", "bob", "carol")]
    match_id = _lobby(api, alice)
    code = _create(api, match_id, as_user=alice)["code"]
    api.ok("POST", f"/matches/{match_id}/join", as_user=bob)
    api.ok("POST", f"/matches/{match_id}/start", as_user=alice)
    finished = api.move(match_id, as_user=alice, next_turn=None)
    assert finished.is_success, finished.text
    assert api.summary(finished.json())["status"] == "over"
    assert error(_redeem(api, carol, code)) == NOT_FOUND
    assert _get(api, match_id, as_user=alice)["code"] is None


# (11) Rate limits


def test_redeem_rate_limit_per_user_trips_at_10_and_returns_429(api: Api) -> None:
    alice, bob = api.new_user("alice"), api.new_user("bob")
    _lobby(api, alice)
    for _ in range(10):
        assert _redeem(api, bob, "ZZZZZZZZ").status_code == 404
    assert _redeem(api, bob, "ZZZZZZZZ").status_code == 429


def test_redeem_rate_limit_per_source_trips_at_30(api: Api) -> None:
    alice = api.new_user("alice")
    _lobby(api, alice)
    users = [api.new_user(f"user{i}") for i in range(31)]
    for user in users[:30]:
        assert _redeem(api, user, "ZZZZZZZZ").status_code == 404
    # The 31st distinct user still shares the TestClient source address.
    assert _redeem(api, users[30], "ZZZZZZZZ").status_code == 429


def test_redeem_rate_limit_total_trips_at_1000(api: Api) -> None:
    platform = api.platform
    for index in range(1000):
        platform._check_join_code_redeem_limit(
            caller_id=f"user-{index}", source=f"source-{index}"
        )
    with pytest.raises(TooManyRequestsError):
        platform._check_join_code_redeem_limit(caller_id="one-more", source="elsewhere")


# (12) Attribution and scoring match the link path


def test_redeem_attributes_exactly_like_the_link_path(api: Api) -> None:
    ann = api.new_user("ann")
    bob, carol = api.new_user("bob"), api.new_user("carol")
    link_match = _lobby(api, ann)
    code_match = _lobby(api, ann)
    permanent = api.ok("GET", f"/matches/{link_match}", as_user=ann)["invite_code"]
    api.ok("POST", f"/invites/{permanent}/accept", as_user=bob)
    code = _create(api, code_match, as_user=ann)["code"]
    assert _redeem(api, carol, code).status_code == 200
    store = api.platform._store
    via_link = store.get_user(bob)
    via_code = store.get_user(carol)
    assert via_link.invited_by_user_id == ann
    assert via_code.invited_by_user_id == ann
    assert via_code.invited_via_match_id == code_match
    assert via_link.invited_via_match_id == link_match
    assert via_code.invite_source == via_link.invite_source
    assert via_code.invite_source is not None
    # The acceptance (the invitee scoring record) is recorded the same way.
    link_invite = store.get_invite(permanent)
    code_invite = store.get_invite(code)
    assert [a.user_id for a in link_invite.acceptances] == [bob]
    assert [a.user_id for a in code_invite.acceptances] == [carol]
    assert code_invite.acceptances[0].signed_up == link_invite.acceptances[0].signed_up
