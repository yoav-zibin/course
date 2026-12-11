"""Local-only controls and host-timed auto-advance at the portable boundary.

The same fixture drives the portal's validation, so a game cannot be accepted
by one side and refused by the other. Timer behaviour itself is the host's
and is covered in frontends/portal/tests/autoAdvance.test.ts.
"""
import json
from pathlib import Path

import pytest

from game_platform.declarative_ui import (
    DeclarativeLogic, DeclarativeUIError, validate_response,
)
from game_platform.tests.test_declarative_ui import spec, state_changed

CASES = json.loads(
    (Path(__file__).parent / "fixtures/declarative/auto-advance-cases.json").read_text())


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_auto_advance_cases_validate_like_the_portal(case):
    response = {"scene": {"controls": case["controls"]}}
    if "auto_advance" in case:
        response["auto_advance"] = case["auto_advance"]
    if case["valid"]:
        assert validate_response(spec(), response) == response
    else:
        with pytest.raises(DeclarativeUIError):
            validate_response(spec(), response)


RECAP = """
const gameUI = {reduce(message, local) {
  const state = message.type === 'ui_event' ? message.state_changed : message;
  let step = (local && local.step) || 0;
  if (message.type === 'ui_event' && message.event.id === 'next') step++;
  if (message.type === 'ui_event' && message.event.id === 'skip') step = 3;
  const result = {scene: {controls: [
      {id: 'next', kind: 'button', label: 'Next', local_only: true, disabled: step >= 3},
      {id: 'skip', kind: 'button', label: 'Skip', local_only: true, disabled: step >= 3},
      {id: 'add', kind: 'button', label: 'Add one'}]},
    local_state: {step}};
  if (step < 3 && !state.replay)
    result.auto_advance = {key: 'recap:' + state.move_count + ':' + step,
                           delay_ms: 900, event_id: 'next'};
  if (message.type === 'ui_event' && message.event.id === 'add')
    result.make_move = {add: 1};
  return result;
}};
"""


def test_a_recap_reducer_is_accepted_for_every_viewer_and_never_moves():
    logic = DeclarativeLogic(spec(RECAP))
    for viewer in [state_changed(move_count=4),
                   state_changed(move_count=4, acting_for_player_index=None),
                   state_changed(move_count=4, acting_for_player_index=None,
                                 my_player_index=None),
                   state_changed(move_count=4, acting_for_player_index=None,
                                 status="over")]:
        result = logic.reduce(viewer)
        assert result["auto_advance"] == {"key": "recap:4:0", "delay_ms": 900,
                                          "event_id": "next"}
        assert "make_move" not in result
        # The timer's tap and a hand-tapped Skip are the same local event.
        for event, step in [("next", 1), ("skip", 3)]:
            advanced = logic.reduce(
                {"type": "ui_event", "event": {"type": "tap", "id": event},
                 "state_changed": viewer}, result["local_state"])
            assert advanced["local_state"] == {"step": step}
            assert "make_move" not in advanced
        assert "auto_advance" not in advanced, "the last step offers no timer"


def test_an_off_turn_or_replay_response_still_cannot_emit_a_move():
    """The host knows which control was local-only and refuses its move even
    on the player's own turn; the server probe, which sees one message at a
    time, still refuses every viewer who could not move at all."""
    logic = DeclarativeLogic(spec(RECAP))
    for viewer in [state_changed(move_count=4, acting_for_player_index=None),
                   state_changed(move_count=4, status="over"),
                   state_changed(move_count=4, replay={"move_count": 2})]:
        with pytest.raises(DeclarativeUIError):
            logic.reduce({"type": "ui_event", "event": {"type": "tap", "id": "add"},
                          "state_changed": viewer})
