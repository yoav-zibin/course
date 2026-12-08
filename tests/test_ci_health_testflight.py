"""A partial Actions rerun can carry forward a successful TestFlight upload."""
import importlib.util
from pathlib import Path
import sys
from unittest.mock import Mock

import pytest


@pytest.mark.parametrize("upload_hour, expected", [(10, "426.1"), (11, "426.2"), (12, "426.3")])
def test_version_uses_attempt_that_executed_upload(monkeypatch, upload_hour, expected):
    path = Path(__file__).resolve().parents[1] / "scripts/check-ci-health.py"
    spec = importlib.util.spec_from_file_location("ci_health", path)
    monitor = importlib.util.module_from_spec(spec)
    # The VM uses PyJWT for store authentication, which this check never needs.
    monkeypatch.setitem(sys.modules, "jwt", Mock())
    spec.loader.exec_module(monitor)

    def timestamp(hour):
        return f"2026-12-07T{hour:02d}:00:00Z"

    attempts = {
        f"actions/runs/42/attempts/{n}": {
            "id": 42, "run_number": 426, "run_attempt": n, "run_started_at": timestamp(9 + n),
        }
        for n in (1, 2, 3)
    }
    jobs = [{"name": "BuildPlay iOS (TestFlight upload)", "conclusion": "success",
             "run_attempt": 3, "started_at": timestamp(upload_hour)}]
    responses = {**attempts, "actions/runs/42/jobs": {"jobs": jobs}}
    monkeypatch.setattr(monitor, "github", lambda path, **query: responses[path])
    assert monitor.testflight_version(attempts["actions/runs/42/attempts/3"]) == expected
