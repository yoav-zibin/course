"""Exercise the c6 and derived launch commands with no operating-system services."""
import contextlib
from hashlib import sha256
import io
import json
import os
from pathlib import Path
import pwd
import runpy
import socket
import subprocess
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
PATH = "audit/run-blind-play-vm.py"
BASE = "690b6e4e8cb54f6bc4f4a3f918053603561f35f2c8db70f9c201ce05f405b775"
POST = "f3a749c3d13b5e3697ec3732e2710435add7bfec15247829974f2f1f50cc3c1d"
POLICY = "/etc/systemd/system/buildplay-wideaudits.slice"
POLICY_SHA = "2bb8e00351b54d68f477070936982d92a72ac2e1dc1751c66bf4d8c65d7496de"
OPT_IN = "BUILDPLAY_BLIND_FIXED_SIX_WIDE"


def deny(*_args, **_kwargs):
    raise AssertionError("Fixture refused real network or service I/O")


def exercise(source, root, *, opt=None, setup_diff=None, game_diff=None, fault=None, expected="ordinary"):
    launcher = source["main"].__globals__
    settings = root / "fixture.json"
    evidence = root / "evidence"
    portal = root / "portal"
    catalog = root / "catalog.json"
    portal.mkdir(exist_ok=True)
    settings.write_text(json.dumps({
        "mode": "multiplayer", "players": 6, "allowed_seats": list(range(1, 7)),
        "catalog": catalog.name, "width": 390, "height": 844, "mobile": True,
    } | (setup_diff or {})))
    game = {
        "id": "generic-fixed-game", "version": 1, "renderer_type": "declarative",
        "allowed_player_counts": [2, 6, 7], "supported_match_kinds": ["multiplayer"],
    } | (game_diff or {})
    catalog.write_text(json.dumps([game]))
    calls = []
    commands, list_calls = [], []

    def query(argv, *, text):
        assert text
        calls.append(argv)
        if argv[:2] == ["/usr/bin/systemctl", "show"]:
            result = {
                "FragmentPath": str(root / "units/buildplay-wideaudits.slice"),
                "DropInPaths": "", "TasksMax": "352", "MemoryMax": "1610612736", "MemorySwapMax": "0",
                "CPUQuotaPerSecUSec": "500ms", "CPUWeight": "10", "IOWeight": "10",
            }
            if argv[2] == "buildplay.slice":
                return "TasksMax=infinity\n"
            assert argv[2] == "buildplay-wideaudits.slice"
            if fault == "policy":
                result["CPUQuotaPerSecUSec"] = "1s"
            return "".join(f"{k}={v}\n" for k, v in result.items())
        if argv[:3] == ["/usr/bin/systemctl", "list-units", "buildplay-blind-play-*.service"]:
            return "buildplay-blind-play-foreign.service loaded active running\n" if fault == "busy" else ""
        deny(argv)

    def account(uid):
        assert uid == 1016
        return SimpleNamespace(pw_name="fixed-six-fixture")

    def execute(argv, *, check, **kwargs):
        assert check is False
        if argv[:4] == ["/usr/bin/sudo", "-n", "-l", "--"]:
            assert kwargs == {"timeout": 5, "stdin": subprocess.DEVNULL,
                              "stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL}
            assert not commands and not list_calls
            assert argv[4] == "/usr/bin/systemd-run"
            assert "--unit=buildplay-blind-play-wide" in argv and "--property=TasksMax=224" in argv
            list_calls.append(tuple(argv))
            if fault == "list-timeout":
                raise subprocess.TimeoutExpired(argv, 5, stderr="protected fixture text")
            if fault == "list-unavailable":
                raise OSError("protected fixture text")
            return subprocess.CompletedProcess(argv, 1 if fault == "list-denied" else 0)
        assert not kwargs and argv[:3] == ["/usr/bin/sudo", "-n", "/usr/bin/systemd-run"]
        assert "--uid=fixed-six-fixture" in argv
        assert list_calls == ([tuple([*argv[:2], "-l", "--", *argv[2:]])] if expected == "wide" else [])
        commands.append(argv)
        return subprocess.CompletedProcess(argv, 0)

    runtime = {"ROOT": root, "DEPOT": root / "depot", "PYTHON": root / "venv",
               "SYSTEM_UNIT_ROOT": root / "units", "CGROUP_ROOT": root / "cgroup"}
    with (patch.dict(launcher, runtime), patch.dict(os.environ, {OPT_IN: opt} if opt is not None else {}, clear=True),
          patch.object(sys, "argv", ["launcher", str(settings), str(evidence), "--portal-app", str(portal)]),
          patch.object(os, "getuid", return_value=1016), patch.object(pwd, "getpwuid", side_effect=account),
          patch.object(os, "umask"),
          patch.object(subprocess, "check_output", side_effect=query), patch.object(subprocess, "run", side_effect=execute),
          patch.object(subprocess, "Popen", side_effect=deny), patch.object(socket.socket, "connect", deny),
          patch.object(socket.socket, "connect_ex", deny), patch.object(socket, "getaddrinfo", deny),
          contextlib.redirect_stderr(io.StringIO()) as stderr):
        try:
            assert source["main"]() == 0
        except SystemExit as e:
            assert e.code == 2 and expected == "refused"
    if expected == "refused":
        assert not commands
        assert len(list_calls) == (1 if fault and fault.startswith("list-") else 0)
        if fault and fault.startswith("list-"):
            assert "protected fixture text" not in stderr.getvalue()
            assert ("not confirmed" if fault == "list-denied" else "could not complete") in stderr.getvalue()
        return None
    [command] = commands
    assert (len(calls) == 3) if expected == "wide" else not calls
    assert ("--slice=buildplay-wideaudits.slice" if expected == "wide" else "--slice=buildplay-audits.slice") in command
    assert ("--property=TasksMax=224" if expected == "wide" else "--property=TasksMax=192") in command
    assert ("--unit=buildplay-blind-play-wide" in command) == (expected == "wide")
    assert "--property=MemoryMax=1536M" in command and "--property=MemorySwapMax=0" in command
    assert all(OPT_IN not in arg for arg in command)
    return [arg for arg in command if not arg.startswith(("--unit=", "--property=Bind"))]


def main():
    old = ROOT / "pilot-toads-biscuit-c6a59babb" / PATH
    patch_file = HERE / "fixed-six-wide-c6.patch"
    assert sha256(old.read_bytes()).hexdigest() == BASE
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        patched = root / PATH
        patched.parent.mkdir()
        patched.write_bytes(old.read_bytes())
        subprocess.run(["/usr/bin/patch", "--batch", "--fuzz=0", "--silent", "-p1", "-i", str(patch_file)],
                       cwd=root, check=True)
        assert sha256(patched.read_bytes()).hexdigest() == POST
        original, draft = runpy.run_path(str(old)), runpy.run_path(str(patched))
        for file in original["RUNTIME_FILES"]:
            path = root / file
            path.parent.mkdir(exist_ok=True, parents=True)
            path.touch()
        for folder in ("static", "depot/browsers", "depot/current/game_platform/node_modules", "venv", "units"):
            (root / folder).mkdir(exist_ok=True, parents=True)
        policy = Path(POLICY).read_bytes()
        assert sha256(policy).hexdigest() == POLICY_SHA
        (root / "units/buildplay-wideaudits.slice").write_bytes(policy)
        assert exercise(original, root) == exercise(draft, root)
        seven = {"players": 7, "allowed_seats": list(range(1, 8))}
        assert exercise(original, root, setup_diff=seven) == exercise(draft, root, setup_diff=seven)
        wide = exercise(draft, root, opt="1", expected="wide")
        assert [arg.replace("buildplay-wideaudits.slice", "buildplay-audits.slice").replace("TasksMax=224", "TasksMax=192")
                for arg in wide] == exercise(draft, root)
        for params in (
            {"opt": "yes"}, {"setup_diff": seven},
            {"setup_diff": {"allowed_seats": [1, 2, 3, 4, 5, 5]}},
            {"setup_diff": {"mode": "pass_and_play"}},
            {"setup_diff": {"width": True}},
            {"game_diff": {"renderer_type": "custom"}},
            {"game_diff": {"allowed_player_counts": [2, 5, 7]}},
            {"game_diff": {"supported_match_kinds": ["computer"]}},
            {"fault": "policy"}, {"fault": "busy"},
            {"fault": "list-denied"}, {"fault": "list-timeout"}, {"fault": "list-unavailable"},
        ):
            opts = {"opt": "1", **params, "expected": "refused"}
            exercise(draft, root, **opts)
        (root / "units/buildplay-wideaudits.slice").write_text("wrong bytes")
        exercise(draft, root, opt="1", expected="refused")
        print("Exact ordinary six and legacy seven commands preserved. Fixed-six uses only wide unit, slice and 224 tasks.")
        print("Wide list probe and unchanged dispatch use the same complete generated argv, with private output suppressed.")
        print("14 denied inputs reached no launch, including list refusal, timeout and unavailability.")
        print("No real systemd, sudo, browser or network execution.")


if __name__ == "__main__":
    main()
