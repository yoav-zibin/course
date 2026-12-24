"""Check task sizing for the isolated VM browser without launching a service."""
import importlib.util
from pathlib import Path

import pytest


SCRIPT = Path(__file__).resolve().parents[1] / "audit" / "run-blind-play-vm.py"
SPEC = importlib.util.spec_from_file_location("blind_play_vm", SCRIPT)
assert SPEC is not None and SPEC.loader is not None
VM = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(VM)


def roster(players):
    return {"mode": "multiplayer", "players": players, "allowed_seats": list(range(1, players + 1))}


CATALOG = [{
    "id": "fixture", "version": 1, "renderer_type": "declarative", "allowed_player_counts": list(range(2, 11)),
}]


@pytest.mark.parametrize("players, expected", [(2, 192), (5, 192), (6, 192), (7, 224), (9, 288), (10, 320), (11, 192)])
def test_online_browser_task_allowance_is_bounded(players, expected):
    assert VM.browser_task_limit(roster(players), CATALOG) == expected


@pytest.mark.parametrize("setup", [
    None, {}, {"mode": "unknown"}, {**roster(10), "mode": "pass_and_play"},
    {**roster(10), "players": "10"}, {**roster(10), "players": True},
    {**roster(10), "allowed_seats": [1]}, {**roster(10), "allowed_seats": list(range(1, 10)) + [9]},
    {**roster(10), "allowed_seats": [True, *range(2, 11)]},
    {**roster(10), "width": 100}, {**roster(10), "height": "844"}, {**roster(10), "mobile": 1},
])
def test_unknown_or_malformed_setup_does_not_increase_task_allowance(setup):
    assert VM.browser_task_limit(setup, CATALOG) == 192


@pytest.mark.parametrize("catalog", [
    None, [], CATALOG * 2, [{"allowed_player_counts": [10]}],
    [{**CATALOG[0], "allowed_player_counts": [2, 5]}],
    [{**CATALOG[0], "allowed_player_counts": [10.0]}],
    [{**CATALOG[0], "id": "../fixture"}], [{**CATALOG[0], "version": False}],
    [{**CATALOG[0], "supported_match_kinds": ["pass_and_play"]}],
])
def test_unverified_catalog_roster_does_not_increase_task_allowance(catalog):
    assert VM.browser_task_limit(roster(10), catalog) == 192
