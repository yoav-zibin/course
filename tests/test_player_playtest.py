"""Boundary checks for independent player review, without a model or browser."""
import base64
import json

import pytest

from game_platform import player_playtest


def observation():
    return {"ok": True, "view": {
        "width": 390, "height": 844, "seat": 1, "seats": 3,
        "text": "Rules. Choose how to play.",
        "screenshot": {
            "mime_type": "image/jpeg", "data": base64.b64encode(b"\xff\xd8\xffframe").decode(),
        },
        "controls": [{"label": "Private host selector"}],
        "version": "private candidate designation",
    }, "private_state": {"secret": "private host diagnostic"}}


def report():
    return {
        "grades": {name: {"grade": 4, "evidence": "Observed Portal behavior.", "observations": [1]}
                   for name in ("onboarding", "control_clarity", "feedback", "match_flow")},
        "findings": [], "rules": "used", "walkthrough": "finished",
        "result": "The terminal screen announced a winner.", "incomplete_reason": "",
    }


def test_only_player_actions_and_observations_pass_the_boundary():
    commands = []

    def browser(command):
        commands.append(command)
        return observation() if command["action"] == "observe" else {
            "ok": False, "error": "Private browser diagnostic",
        }

    controls = player_playtest.PlayerControls(browser, "computer")
    assert {tool["name"] for tool in controls.tools()} == {"observe", "tap", "drag", "scroll", "key"}
    for name, args in (
        ("tap", {"x": 1, "y": 1}), ("shell", {"command": "ls"}),
        ("key", {"key": "F12"}), ("switch_seat", {"seat": 2}),
    ):
        assert "error" in controls.call(name, args)
    assert commands == []

    screenshot = controls.call("observe", {})
    assert screenshot.info == {
        "observation": 1, "viewport": {"width": 390, "height": 844},
        "visible_text": "Rules. Choose how to play.", "view": 1, "views": 3,
    }
    assert screenshot.url.startswith("data:image/jpeg;base64,")
    assert "error" in controls.call("tap", {"x": 390, "y": 1})
    assert "error" in controls.call("tap", {"x": 1, "y": 1, "selector": "body"})
    rejected = controls.call("tap", {"x": 1, "y": 1})
    assert "Private" not in rejected["error"]
    assert commands == [{"action": "observe"}, {"action": "tap", "x": 1, "y": 1}]


@pytest.mark.parametrize("citation", [1, 2])
@pytest.mark.parametrize("budget", [{}, {"review_seconds": 1800}])
def test_review_uses_fresh_restricted_turn_and_requires_real_observation(monkeypatch, citation, budget):
    def run(user, instructions, prompt, **options):
        assert user == "unprivileged-test-runner"
        assert instructions == "Fixed reviewer rubric"
        assert json.loads(prompt) == {"mode": "multiplayer", "players": 3}
        assert not options["web_search"] and options["security_review"]
        assert options["player_review_seconds"] == budget.get("review_seconds", 900)
        assert "switch_seat" not in {tool["name"] for tool in options["tools"]}
        options["call_tool"]("observe", {})
        accepted = report()
        accepted["grades"]["feedback"]["observations"] = [citation]
        return json.dumps(accepted)

    def review():
        return player_playtest.review_lane(
            "unprivileged-test-runner", lambda _: observation(), mode="multiplayer",
            players=3, instructions="Fixed reviewer rubric", **budget,
        )

    monkeypatch.setattr(player_playtest, "run_codex", run)
    if citation == 1:
        result = review()
        assert result.observations == 1
        assert result.assessment["grades"]["feedback"]["grade"] == 4
        assert not hasattr(result, "completed")
    else:
        with pytest.raises(player_playtest.PlaytestError, match="observed Portal evidence"):
            review()


@pytest.mark.parametrize("budget", [899, 1801, 1800.0, True])
def test_invalid_review_budget_is_rejected_before_launch(budget):
    with pytest.raises(ValueError, match="between 900 and 1800 seconds"):
        player_playtest.review_lane("reviewer", None, mode="computer", players=2,
                                    instructions="Fixed reviewer rubric", review_seconds=budget)


def test_seat_switch_requires_explicit_multiplayer_assignment():
    commands = []

    def browser(command):
        commands.append(command)
        return observation()

    controls = player_playtest.PlayerControls(browser, "multiplayer", allow_seat_switch=True)
    controls.call("observe", {})
    assert controls.call("switch_seat", {"seat": 2}) == {"ok": True}
    assert commands[-1] == {"action": "switch_seat", "seat": 2}
    assert "error" in controls.call("tap", {"x": 1, "y": 1})


@pytest.mark.parametrize("limit", [800, 1600])
def test_review_reports_action_limit_and_accepts_only_captured_citations(monkeypatch, limit):
    action_usage = {}

    def run(user, instructions, prompt, **options):
        call = options["call_tool"]
        for ordinal in range(1, limit + 1):
            assert call("observe", {}).info["observation"] == ordinal
        assert "action limit" in call("observe", {})["error"]
        assessment = report()
        assessment["grades"]["feedback"]["observations"] = [limit]
        assessment["incomplete_reason"] = "The action limit was reached before the result screen."
        return json.dumps(assessment)

    monkeypatch.setattr(player_playtest, "run_codex", run)
    options = {} if limit == 800 else {"action_limit": limit}
    result = player_playtest.review_lane(
        "unprivileged-test-runner", lambda _: observation(), mode="computer", players=2,
        instructions="Fixed reviewer rubric", record_action_usage=action_usage.update, **options,
    )
    assert result.observations == limit
    assert action_usage == {
        "review_action_limit": limit, "actions_dispatched": limit, "action_limit_reached": True,
    }


@pytest.mark.parametrize("limit", [799, 1601, True])
def test_review_rejects_invalid_action_limit(limit):
    with pytest.raises(ValueError, match="action limit between 800 and 1600"):
        player_playtest.PlayerControls(lambda _: pytest.fail("unexpected tool dispatch"), "computer", action_limit=limit)


def test_long_online_review_keeps_wait_on_fixed_seat_and_counts_captured_view(monkeypatch):
    commands = []
    action_usage = {}

    def browser(command):
        commands.append(command)
        return observation()

    def run(user, instructions, prompt, **options):
        assert json.loads(prompt) == {"mode": "multiplayer", "players": 3}
        assert not options["web_search"] and options["security_review"]
        assert options["player_review_seconds"] == 1800
        tools = {tool["name"] for tool in options["tools"]}
        assert "wait_for_turn" in tools and "switch_seat" not in tools
        call = options["call_tool"]
        assert call("observe", {}).info["observation"] == 1
        assert call("wait_for_turn", {}).info["observation"] == 2
        assessment = report()
        assessment["grades"]["feedback"]["observations"] = [2]
        return json.dumps(assessment)

    monkeypatch.setattr(player_playtest, "run_codex", run)
    result = player_playtest.review_lane(
        "unprivileged-test-runner", browser, mode="multiplayer", players=3,
        instructions="Fixed reviewer rubric", review_seconds=1800, action_limit=1600,
        wait_for_turn=True, record_action_usage=action_usage.update,
    )
    assert result.observations == 2
    assert commands == [{"action": "observe"}, {"action": "wait_for_turn"}]
    assert action_usage == {
        "review_action_limit": 1600, "actions_dispatched": 2, "action_limit_reached": False,
    }
