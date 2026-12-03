"""The per-call API_CALL log line: every API call, with its route template,
result, timings, sizes, bodies and external-service calls."""

import json
import logging

import pytest

from game_platform.observability import (
    REQUEST_ID,
    begin_call_stats,
    end_call_stats,
    timed_external,
)
from game_platform.tests.helpers import Api


def _api_calls(caplog) -> list[dict]:
    calls = []
    for record in caplog.records:
        message = record.getMessage()
        if "API_CALL " in message:
            calls.append(json.loads(message.split("API_CALL ", 1)[1]))
    return calls


@pytest.fixture(autouse=True)
def _capture_api_calls(caplog):
    caplog.set_level(logging.INFO, logger="game_platform.events")


def test_every_api_call_is_logged_with_its_route_template(api: Api, caplog):
    user_id = api.new_user("Alice")
    api.request("GET", f"/users/{user_id}", as_user=user_id)

    calls = _api_calls(caplog)
    by_route = {(call["method"], call["route"]): call for call in calls}
    assert ("POST", "/users") in by_route
    assert ("GET", "/users/<user_id>") in by_route

    call = by_route[("GET", "/users/<user_id>")]
    assert call["status"] == 200
    assert call["result"] == "ok"
    assert call["handler"] == "get_user"
    assert call["path"] == f"/users/{user_id}"
    assert call["duration_s"] >= 0
    assert call["duration_ms"] >= 0
    assert call["cpu_s"] >= 0
    assert call["request_arrived_at"].endswith("Z")
    assert call["response_sent_at"].endswith("Z")
    assert call["response_sent_at"] >= call["request_arrived_at"]
    assert isinstance(call["request_bytes"], int)
    assert call["response_bytes"] > 0
    assert call["external_calls"] == {}
    assert call["request_id"]


def test_user_logs_omit_signup_credentials_and_private_profile_fields(api: Api, caplog):
    user_id = api.new_user("Bob", tokens=47)
    profile = api.ok("GET", f"/users/{user_id}", as_user=user_id)
    assert profile["token_balance"] == 47
    api.ok("GET", "/users", as_user=user_id, params={"ids": user_id})

    calls = _api_calls(caplog)
    assert [(call["method"], call["route"], call["status"]) for call in calls] == [
        ("POST", "/users", 201),
        ("GET", "/users/<user_id>", 200),
        ("GET", "/users", 200),
    ]
    assert all(call["response_bytes"] > 0 for call in calls)
    assert all("request_body" not in call and "response_body" not in call for call in calls)
    assert api.passwords_by_user_id[user_id] not in caplog.text


def test_failed_call_logs_error_status_and_route_template(api: Api, caplog):
    response = api.request("GET", "/users/no-such-user")
    assert response.status_code == 404

    calls = _api_calls(caplog)
    failed = [call for call in calls if call["route"] == "/users/<user_id>"][-1]
    assert failed["status"] == 404
    assert failed["result"] == "error"


def test_push_device_endpoint_is_redacted_from_request_query_and_bodies(api: Api, caplog):
    user = api.new_user("Phone owner")
    endpoint = "expo:ExponentPushToken[private-device]"
    response = api.request("POST", "/push/native-subscriptions", as_user=user,
                           json={"token": endpoint.removeprefix("expo:"), "platform": "ios"})
    assert response.status_code == 201
    api.ok("GET", "/push/subscriptions", as_user=user)
    api.ok("DELETE", "/push/subscriptions", as_user=user, params={"endpoint": endpoint})
    calls = [call for call in _api_calls(caplog)
             if call["route"] in {"/push/subscriptions", "/push/native-subscriptions"}]
    assert len(calls) == 3
    assert calls[0]["request_body"]["token"] == "<redacted>"
    assert calls[0]["response_body"]["endpoint"] == "<redacted>"
    assert calls[1]["response_body"][0]["endpoint"] == "<redacted>"
    assert calls[2]["query"]["endpoint"] == "<redacted>"
    assert "private-device" not in caplog.text
    invalid = api.request("POST", "/push/subscriptions", as_user=user,
                          json={"endpoint": endpoint, "keys": {"p256dh": "invalid", "auth": "invalid"}})
    assert invalid.status_code == 422
    failed = _api_calls(caplog)[-1]
    assert failed["response_body"]["detail"][0]["loc"] == ["body", "endpoint"]
    assert failed["response_body"]["detail"][0]["input"] == "<redacted>"
    assert "private-device" not in caplog.text


def test_static_requests_are_not_logged(api: Api, caplog):
    api.client.get("/static/does-not-exist.js")

    assert not any(
        call["route"].startswith("/static") for call in _api_calls(caplog)
    )


def test_push_auth_and_rejected_verification_codes_do_not_reach_logs(api: Api, caplog):
    user = api.new_user("Browser owner")
    auth = "private-browser-auth"
    invalid = api.request("POST", "/push/subscriptions", as_user=user,
        json={"endpoint": "https://push.example.com/private-browser",
              "keys": {"p256dh": "invalid", "auth": auth}})
    assert invalid.status_code == 422
    call = _api_calls(caplog)[-1]
    assert call["request_body"]["keys"]["auth"] == "<redacted>"
    errors = call["response_body"]["detail"]
    assert next(row for row in errors if row["loc"][-1] == "auth")["input"] == "<redacted>"
    assert auth not in caplog.text
    for code in (739251, [739251]):
        invalid = api.request("POST", "/auth/email/verify",
                              json={"verification_id": "fake", "code": code})
        assert invalid.status_code == 422
        call = _api_calls(caplog)[-1]
        assert call["route"] == "/auth/email/verify"
        assert "request_body" not in call and "response_body" not in call
    assert "739251" not in caplog.text


def test_authentication_logs_omit_contact_details_in_request_and_response(api: Api, caplog):
    user = api.new_user("Fixture")
    email = "private-contact@example.test"
    api.platform.login_with_linked_account(
        kind="email", identifier=email, display_name="Fixture", email=email, as_user_id=user,
    )
    profile = api.ok("GET", "/auth/me", as_user=user)
    assert email in json.dumps(profile)
    api.request("POST", "/auth/email/start", json={"email": email})

    calls = [call for call in _api_calls(caplog) if call["route"].startswith("/auth/")]
    assert {call["route"] for call in calls} == {"/auth/me", "/auth/email/start"}
    assert all("request_body" not in call and "response_body" not in call for call in calls)
    assert email not in caplog.text


def test_timed_external_records_on_the_current_request():
    token = REQUEST_ID.set("test-request")
    try:
        begin_call_stats("test-request")
        with timed_external("firestore"):
            pass
        with timed_external("firestore"):
            pass
        with timed_external("model_api"):
            pass
        stats = end_call_stats("test-request")
    finally:
        REQUEST_ID.reset(token)
    assert stats is not None
    snapshot = stats.snapshot()
    assert snapshot["firestore"]["calls"] == 2
    assert snapshot["firestore"]["seconds"] >= 0
    assert snapshot["model_api"]["calls"] == 1
    assert end_call_stats("test-request") is None


def test_timed_external_is_a_no_op_without_a_request():
    token = REQUEST_ID.set(None)
    try:
        with timed_external("firestore"):
            pass
    finally:
        REQUEST_ID.reset(token)
