"""Failed game calls leave complete private replay evidence after the queue retires."""

import datetime as dt
import json
import logging
import random
from types import SimpleNamespace

import pytest

from game_platform import observability
from game_platform.game_logic import GameLogic
from game_platform.game_replay_log import EVENT, decode_replay
from game_platform.models import GameRules
from game_platform.service import GamePlatform, PlatformError


def test_failed_call_logs_lossless_replay_without_creating_a_queue_row(caplog):
    schemas = {"state": True, "move": True, "view": True}
    noise = random.Random(7).randbytes(28_000).hex()
    source = 'const game = {viewFor() {throw new Error("fixture failure");}};\n//' + noise
    logic = GameLogic(source, game_schemas=schemas)
    platform = GamePlatform()
    platform._logic_for = lambda game: logic
    context = {"players": [{"id": "p1", "kind": "human"}], "pot": 0, "move_count": 4}
    platform._game_ctx = lambda match: context
    seed = 2**255 + 123
    platform._logic_seed = lambda match, function: seed
    platform._store.put_game_server_bug = lambda row: pytest.fail("retired queue was written")
    now = dt.datetime(2026, 11, 28, 16, 0, tzinfo=dt.UTC)
    platform._clock = lambda: now
    game = SimpleNamespace(
        id="example", name="Example", version=3, description="fixture",
        server_code=source, game_schemas=schemas, import_package={"rules_text": "fixture rules"},
        rules=GameRules(allowed_player_counts=(1,), allows_leave_mid_match=False,
                        allows_join_mid_match=False),
    )
    match = SimpleNamespace(id="match", moves=[None] * 4)
    state = {"board": "hidden-game-value"}
    request = observability.REQUEST_ID.set("request-fixture")
    try:
        with pytest.raises(PlatformError):
            platform._call_logic(game, match, "viewFor", state, "p1")
        records = [(record, json.loads(observability.JsonFormatter().format(record)))
                   for record in caplog.records
                   if getattr(record, "_event", None) in (EVENT, "game_function_error")]
    finally:
        observability.REQUEST_ID.reset(request)
    chunks = [(r, row) for r, row in records if row["event"] == EVENT]
    (_, summary), = [(r, row) for r, row in records if row["event"] == "game_function_error"]
    assert len(chunks) == summary["replay_parts"] > 1
    assert all(getattr(r, "_file_only") and len(json.dumps(row)) < 14_000 for r, row in chunks)
    assert all(row["request_id"] == "request-fixture" for _, row in records)
    assert "hidden-game-value" not in json.dumps(summary)
    assert not {"seed", "inputs", "ctx", "error"} & summary.keys()
    entries = [{"jsonPayload": row} for _, row in reversed(chunks)]
    report = decode_replay(entries + entries[:1], summary["replay_id"])
    assert report["arguments"] == [state, "p1"]
    assert report["ctx"] == context
    assert report["seed"] == str(seed)
    assert report["frozen_time_millis"] == int(now.timestamp() * 1000)
    assert report["server_code"] == source
    assert report["game_schemas"] == schemas
    assert report["isolate_calls"] is True
    assert report["textual_rules"] == "fixture rules"
    assert report["duration_seconds"] == summary["duration_seconds"]
    assert report["time_limit_seconds"] == summary["time_limit_seconds"]
    with pytest.raises(ValueError, match="missing"):
        decode_replay(entries[:-1], summary["replay_id"])


def test_private_events_reach_only_the_structured_file(tmp_path, capsys):
    root = logging.getLogger()
    saved, level = list(root.handlers), root.level
    path = tmp_path / "error.log"
    try:
        observability.setup_logging("INFO", "json", str(path))
        observability.log_event(EVENT, "private fixture", level=logging.ERROR, file_only=True)
        observability.log_event("game_function_timeout", "visible summary", level=logging.ERROR)
        stderr = capsys.readouterr().err
        assert "visible summary" in stderr
        assert "private fixture" not in stderr
        rows = [json.loads(line) for line in path.read_text().splitlines()]
        assert [row["event"] for row in rows] == [EVENT, "game_function_timeout"]
    finally:
        for handler in root.handlers:
            handler.close()
        root.handlers[:] = saved
        root.setLevel(level)
