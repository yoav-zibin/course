"""Public URL entry points and verified native domain associations."""

import re

from game_platform.tests.helpers import Api


def test_short_invite_opens_shared_application_without_a_redirect(api: Api):
    response = api.request("GET", "/match/wxyz")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert 'id="root"' in response.text
    assert response.history == []
    for invalid in ("WXYZ", "abc-de", "1234"):
        assert api.request("GET", f"/match/{invalid}").status_code == 404


def test_game_link_opens_the_portal_without_a_redirect(api: Api):
    response = api.request("GET", "/game/bundled-tictactoe")
    assert response.status_code == 200
    assert 'id="root"' in response.text
    assert response.history == []


def test_stable_match_link_opens_the_portal_without_a_redirect(api: Api):
    response = api.request("GET", "/match/abcdef")
    assert response.status_code == 200
    assert 'id="root"' in response.text
    assert response.history == []


def test_invite_management_and_qr_pages_are_removed(api: Api):
    assert api.request("GET", "/invites").status_code == 404
    assert api.request("GET", "/invites/wxyz/qr.svg").status_code == 404


def test_domain_associations_are_public_json_with_current_signed_apps(api: Api):
    headers = {"Accept": "text/html"}
    apple = api.request("GET", "/.well-known/apple-app-site-association", headers=headers)
    android = api.request("GET", "/.well-known/assetlinks.json", headers=headers)
    for response in (apple, android):
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("application/json")
        assert response.history == []
    details = apple.json()["applinks"]["details"]
    assert len(details) == 1
    assert details[0]["appIDs"] == ["3B24UCE5E7.fun.buildplay.sample"]
    exclusion, *routes = details[0]["components"]
    assert exclusion == {"#": "app-login=*", "exclude": True}
    assert {route["/"] for route in routes} == {
        "/", "/portal", "/portal/", "/static/portal.html", "/match/*", "/game/*", "/user/*",
    }
    assert {entry["target"]["package_name"] for entry in android.json()} == {"fun.buildplay", "fun.buildplay.debug"}
    for entry in android.json():
        assert entry["relation"] == ["delegate_permission/common.handle_all_urls"]
        assert all(re.fullmatch(r"(?:[0-9A-F]{2}:){31}[0-9A-F]{2}", value)
                   for value in entry["target"]["sha256_cert_fingerprints"])
