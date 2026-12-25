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
        player_playtest.PlayerControls(lambda _: pytest.fail("unexpected tool dispatch"), "multiplayer", action_limit=limit)


@pytest.mark.parametrize("mode, seconds, limit", [
    ("computer", 900, 1601),
    ("computer", 1800, 3201),
    ("multiplayer", 1800, 1601),
    ("pass_and_play", 900, 1601),
    ("pass_and_play", 1800, 4801),
])
def test_extended_actions_require_local_play_and_explicit_long_wall_budget(monkeypatch, mode, seconds, limit):
    monkeypatch.setattr(player_playtest, "run_codex", lambda *args, **kw: pytest.fail("unexpected review"))
    with pytest.raises(ValueError, match="action limit between|1800-second"):
        player_playtest.review_lane(
            "unprivileged-test-runner", lambda _: observation(), mode=mode, players=4,
            instructions="Fixed reviewer rubric", review_seconds=seconds, action_limit=limit,
        )


@pytest.mark.parametrize("mode, limit", [("computer", 3200), ("pass_and_play", 4800)])
@pytest.mark.parametrize("citation, valid", [(2000, True), (2001, False)])
def test_extended_review_accepts_only_actual_high_ordinal_citations(monkeypatch, mode, limit, citation, valid):
    def run(user, instructions, prompt, **options):
        assert options["security_review"] and not options["web_search"]
        for ordinal in range(1, 2001):
            assert options["call_tool"]("observe", {}).info["observation"] == ordinal
        assessment = report()
        assessment["grades"]["feedback"]["observations"] = [citation]
        return json.dumps(assessment)

    monkeypatch.setattr(player_playtest, "run_codex", run)
    kwargs = {"mode": mode, "players": 4, "instructions": "Fixed reviewer rubric",
              "review_seconds": 1800, "action_limit": limit}
    if valid:
        assert player_playtest.review_lane("unprivileged-test-runner", lambda _: observation(),
                                           **kwargs).observations == 2000
    else:
        with pytest.raises(player_playtest.PlaytestError, match="observed Portal evidence"):
            player_playtest.review_lane("unprivileged-test-runner", lambda _: observation(), **kwargs)


@pytest.mark.parametrize("mode, limit", [("computer", 3200), ("pass_and_play", 4800)])
def test_extended_controls_stop_dispatching_at_mode_limit(mode, limit):
    controls = player_playtest.PlayerControls(lambda _: observation(), mode, action_limit=limit)
    assert controls.call("observe", {}).info["observation"] == 1
    for _ in range(limit - 1):
        assert controls.call("key", {"key": "Tab"}) == {"ok": True}
    assert "action limit" in controls.call("observe", {})["error"]
    assert controls.actions == limit and controls.action_limit_reached is True
