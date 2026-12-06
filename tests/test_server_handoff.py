"""Regression coverage for the production route switch and writer fence."""

import importlib.util
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

import pytest
from google.api_core.exceptions import ServiceUnavailable

from game_platform.tests.test_write_back_firestore import PausedFirestore
from game_platform.write_back_firestore import WriteBackFirestore


def test_switch_preserves_public_and_loopback_routes():
    path = Path(__file__).resolve().parents[1] / "deploy/slot-manager.py"
    spec = importlib.util.spec_from_file_location("slot_manager", path)
    manager = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(manager)
    initial = "buildplay.fun {\n    reverse_proxy 127.0.0.1:8000 {\n        lb_try_duration 15s\n    }\n}\n"
    first = manager.route(initial, 8001) + manager.LOCAL % 8001
    second = manager.route(first, 8002)
    assert manager.active_port(second) == 8002
    assert second.count("reverse_proxy 127.0.0.1:8002") == 2
    assert "http://127.0.0.1:8000" in second
    assert manager.route(second, 8001) == first
    with pytest.raises(RuntimeError):
        manager.active_port(first.replace("8001", "8002", 1))


def test_handoff_waits_for_acknowledged_write_and_seals_writer():
    remote = PausedFirestore()
    cache = WriteBackFirestore(remote, flush_timeout=.01)
    ref = cache.collection("moves").document("accepted")
    ref.set({"turn": 1})
    assert remote.entered_commit.wait(5)
    with ThreadPoolExecutor(max_workers=1) as pool:
        closed = pool.submit(cache.close, handoff=True)
        try:
            with pytest.raises(TimeoutError):
                closed.result(.05)
        finally:
            remote.allow_commit.set()
        closed.result(5)
    assert remote.docs[ref.path] == {"turn": 1}
    with pytest.raises(ServiceUnavailable):
        cache._publish({})
