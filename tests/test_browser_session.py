"""The optional browser backup must never override an explicit logout."""
from dataclasses import replace
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from game_platform.tests.helpers import Api

ORIGIN = "https://example.test"
HEADERS = {"origin": ORIGIN, "x-buildplay-session": "1"}
BINDING = "a" * 32
BASE = "/auth/browser-session/"


def create_browser(behind_proxy=False):
    api = Api()
    user = api.new_user("Returning player")
    app = api.client.app
    headers = HEADERS
    if behind_proxy:
        upstream = ProxyHeadersMiddleware(app, trusted_hosts="127.0.0.1")

        async def app(scope, receive, send):
            # Model TLS termination with the original Host and a loopback
            # HTTP connection carrying the edge's forwarded scheme.
            scope = {**scope, "scheme": "http", "client": ("127.0.0.1", 12345)}
            await upstream(scope, receive, send)

        headers = {**HEADERS, "x-forwarded-proto": "https", "sec-fetch-site": "same-origin"}
    client = TestClient(app, base_url=ORIGIN, headers=headers)
    client.cookies.set("__Host-bp-browser", BINDING)
    auth = {"X-User-Id": user, "X-User-Password": api.passwords_by_user_id[user]}
    return api, user, client, auth


@pytest.mark.parametrize("behind_proxy", [False, True])
def test_same_origin_recovery_and_logout(behind_proxy):
    api, user, client, auth = create_browser(behind_proxy)
    assert client.post(BASE + "restore").json() is None
    unauthenticated = client.post(BASE + "save")
    assert unauthenticated.status_code == 401
    assert "x-buildplay-recovery-rejected" not in unauthenticated.headers
    saved = client.post(BASE + "save", headers=auth)
    assert saved.status_code == 200
    cookie = saved.headers["set-cookie"]
    assert all(part in cookie for part in ("__Host-bp-recovery=", "Secure", "HttpOnly", "SameSite=strict", "Path=/"))
    assert auth["X-User-Password"] not in cookie
    assert "set-cookie" not in client.post(BASE + "save", headers=auth).headers
    replay = client.cookies.get("__Host-bp-recovery")
    assert replay.split(".")[1] not in str(api.platform._store.get_user(user).browser_sessions)
    for headers in ({"origin": "https://other.test"}, {"sec-fetch-site": "cross-site"}, {"x-buildplay-session": ""}):
        refused = client.post(BASE + "restore", headers=headers)
        assert refused.status_code == 403
        assert refused.headers["x-buildplay-recovery-rejected"] == "browser-context"
    if behind_proxy:
        refused = client.post(BASE + "save", headers={**auth, "x-forwarded-proto": "http"})
        assert refused.status_code == 403
        assert refused.headers["x-buildplay-recovery-rejected"] == "browser-context"
    result = client.post(BASE + "restore")
    assert "no-store" in result.headers["cache-control"]
    assert result.json()["id"] == user
    assert result.json()["password"] == auth["X-User-Password"]
    assert "browser_sessions" not in result.json()
    client.cookies.delete("__Host-bp-browser")
    assert client.post(BASE + "restore").json() is None
    assert client.post(BASE + "forget", headers={"x-buildplay-browser": BINDING}).is_success
    client.cookies.set("__Host-bp-browser", BINDING)
    client.cookies.set("__Host-bp-recovery", replay)
    assert client.post(BASE + "restore").json() is None


def test_recovery_expires_and_is_invalid_after_password_rotation():
    api, user, client, auth = create_browser()
    assert client.post(BASE + "save", headers=auth).is_success
    api.platform._clock._now += timedelta(days=91)
    assert client.post(BASE + "restore").json() is None
    assert client.post(BASE + "save", headers=auth).is_success
    assert client.post(BASE + "restore").json()["id"] == user
    with api.platform._lock:
        account = api.platform._store.get_user(user)
        api.platform._store.put_user(replace(account, password="rotated"))
    assert client.post(BASE + "restore").json() is None


def test_clubs_cannot_replace_regular_recovery():
    api, regular, client, auth = create_browser()
    assert client.post(BASE + "save", headers=auth).status_code == 200
    club = api.ok("POST", "/api/clubs/auth/guest", json={"display_name": "Clubs guest"})
    response = client.post(BASE + "save", headers={"X-User-Id": club["id"], "X-User-Password": club["password"]})
    assert response.status_code == 401
    assert client.post(BASE + "restore").json()["id"] == regular


@pytest.mark.parametrize("from_club", [False, True])
@pytest.mark.parametrize("query", [False, True])
def test_browser_signup_requires_consent_and_only_creates_a_separate_login(from_club, query):
    from game_platform.tests.test_clubs import scoped_api
    from game_platform.models import User

    api = scoped_api(query)
    email = "player@example.com"
    kind = "club_email" if from_club else "email"
    source, _ = api.platform.login_with_linked_account(kind=kind, identifier=email, display_name="Member")
    assert isinstance(source, User)
    client = TestClient(api.client.app, base_url=ORIGIN, headers=HEADERS)
    client.cookies.set("__Host-bp-browser", BINDING)
    client.cookies.set("__Host-bp-club-browser", "b" * 32)

    def save(user, club):
        headers = {"X-User-Id": user.id, "X-User-Password": user.password}
        assert client.post(BASE + ("save-club" if club else "save"), headers=headers).is_success

    path = BASE + ("regular-signup" if from_club else "club-signup")
    body = {"selected": source.id}
    assert client.post(path, json=body).json() is None
    save(source, from_club)
    assert client.post(path, json=body, headers={"origin": "https://other.test"}).status_code == 403
    assert client.post(path, json={"selected": "stale"}).json() is None
    assert client.post(path, json=body).json() == {"login": email}
    assert client.post(path, json={**body, "confirm": "other@example.com"}).json() is None
    target_kind = "email" if from_club else "club_email"
    assert not api.platform._find_by_linked_account(target_kind, email)
    body["confirm"] = email
    response = client.post(path, json=body)
    assert "no-store" in response.headers["cache-control"]
    account = response.json()["account"]
    assert account["account_type"] == ("regular" if from_club else "club")
    assert account["password"] != source.password and account["user_id"] != source.id
    assert account["linked_accounts"][0]["kind"] == target_kind
    assert client.post(path, json=body).json() is None
    target = api.platform.get_user(account["user_id"])
    assert account["tokens_credited"] == account["token_credit_total"] == target.token_balance == (10 if from_club else 0)
    assert not target.replaced_user_ids and not target.friend_ids
    save(target, not from_club)
    regular, club = (target, source) if from_club else (source, target)
    assert client.post(BASE + "restore").json()["id"] == regular.id
    assert client.post(BASE + "forget-club", headers={"x-buildplay-browser": "b"*32}).is_success
    assert not api.platform.get_user(club.id).browser_sessions
    assert client.post(BASE + "restore").json()["id"] == regular.id


def test_only_independently_verified_addresses_can_be_used_for_signup():
    from game_platform.browser_session import verified_email
    from game_platform.models import LinkedAccount

    api, uid, client, auth = create_browser()
    assert client.post(BASE + "save", headers=auth).is_success
    user = api.platform.get_user(uid)
    assert client.post(BASE + "club-signup", json={"selected": uid}).json() is None
    address = "person@example.com"
    login = LinkedAccount(kind="google", identifier="subject", linked_at=user.created_at,
                          provider_profile={"email": address})
    assert verified_email(replace(user, email=address, linked_accounts=(login,))) is None
    verified = replace(login, provider_profile={"email": address, "email_verified": True})
    assert verified_email(replace(user, linked_accounts=(verified,))) == address
    invitation = replace(login, kind="club_email", identifier=address, provider_profile={"invitation_only": True})
    assert verified_email(replace(user, account_type="club", linked_accounts=(invitation,))) is None


@pytest.mark.parametrize("query", [False, True])
@pytest.mark.parametrize("legacy", [False, True])
def test_club_invitation_needs_independent_inbox_verification_for_regular_signup(query, legacy):
    from game_platform.browser_session import verified_email
    from game_platform.models import LinkedAccount
    from game_platform.tests.test_clubs import scoped_api

    api = scoped_api(query)
    email = "organizer@example.test"
    link = LinkedAccount(kind="club_email", identifier=email, linked_at=api.platform.now(),
                         provider_profile={} if legacy else {"invitation_only": True})
    owner = api.platform.create_user(account_type="club", display_name="Organizer", email=email,
                                     linked_accounts=(link,))
    assert verified_email(api.platform.get_user(owner.id)) is None
    challenge, code, _ = api.platform.start_verification(kind="club_email", identifier=email)
    result = api.ok("POST", "/api/clubs/auth/email/verify", json={"verification_id": challenge, "code": code})
    assert result["user_id"] == owner.id
    assert verified_email(api.platform.get_user(owner.id)) == email


@pytest.mark.parametrize("query", [False, True])
@pytest.mark.parametrize("saved", [False, True])
def test_pre_split_sessions_can_initialize_only_their_own_clubs_once(query, saved):
    from game_platform import clubs
    from game_platform.models import LinkedAccount
    from game_platform.tests.test_clubs import scoped_api, setup_club

    api = scoped_api(query)
    uid, _, _ = setup_club(api)
    store = api.platform._store
    login = LinkedAccount(kind="email", identifier="legacy@example.com", linked_at=api.platform.now())
    user = replace(api.platform.get_user(uid), account_type="regular", linked_accounts=(login,))
    store.put_user(user)
    club = clubs.lookup(store, "game-night")
    member, = club["members"].values()
    member.pop("account_type")
    clubs.save(store, club)
    auth = {"X-User-Id": uid, "X-User-Password": user.password}
    path = BASE + "club-signup"
    body = {"selected": uid, "resume": True}

    def browser(letter):
        client = TestClient(api.client.app, base_url=ORIGIN, headers=HEADERS)
        client.cookies.set("__Host-bp-browser", letter * 32)
        return client

    old = [browser("a"), browser("b")] if saved else []
    for client in old:
        assert client.post(BASE+"save", headers=auth).json() == {"saved": True}
    assert api.ok("POST", "/admin/club-invitations/game-night/provision") == {"provisioned": 1}
    seat, = clubs.lookup(store, "game-night")["members"].values()
    assert seat["uid"] != uid
    for client in old or [browser("c")]:
        assert client.post(BASE+"save", headers=auth).json()["initial_club"]
        assert client.post(path, json={"selected": uid}).json() is None
        assert client.post(path, json={**body, "selected": "other"}).json() is None
        fresh = browser("d")
        assert fresh.post(BASE+"save", headers=auth).json() == {"saved": True}
        assert fresh.post(path, json=body).json() is None
        account = client.post(path, json=body).json()["resumed"]
        assert account["user_id"] == seat["uid"] and account["account_type"] == "club"
        assert account["password"] != user.password
        assert client.post(path, json=body).json() is None
        assert client.post(BASE+"restore").json()["id"] == uid
    assert "initial" not in (store.get_analytics("club_accounts", uid) or {})
