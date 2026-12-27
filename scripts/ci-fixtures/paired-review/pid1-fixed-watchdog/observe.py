"""Read-only verifier for the fixed disposable hosted service. No start or stop."""

import json
import os
from pathlib import Path
import re
import subprocess
import time
from typing import NamedTuple

UNIT = "buildplay-ci-fixed-drain.service"
CGROUP = f"/system.slice/{UNIT}"
GROUP = Path("/sys/fs/cgroup" + CGROUP)
EVIDENCE = Path("/run/buildplay-ci-fixed-drain/evidence")
IDENTITY = ("LoadState", "ActiveState", "SubState", "InvocationID", "MainPID", "ControlGroup",
            "Result", "FragmentPath", "ExitType", "KillMode", "SendSIGKILL", "Restart")


class Member(NamedTuple):
    ticks: int
    state: str
    pgid: int
    group: str
    uid: int


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def manager(*args):
    return subprocess.check_output(("/usr/bin/systemctl", "--system", "--no-pager", *args),
                                   text=True, timeout=1, env={"LC_ALL": "C", "PATH": "/usr/bin:/bin"})


def state():
    raw = manager("show", "--property=" + ",".join(IDENTITY), UNIT)
    parsed = dict(line.split("=", 1) for line in raw.splitlines())
    require(set(parsed) == set(IDENTITY), "Unexpected manager fields")
    return parsed


def member(pid):
    directory = Path("/proc") / str(pid)
    try:
        fields = (directory / "stat").read_text().rsplit(")", 1)[1].split()
        group = (directory / "cgroup").read_text().strip()
        return Member(int(fields[19]), fields[0], int(fields[2]), group, directory.stat().st_uid)
    except FileNotFoundError:
        return None


def record(name):
    file = EVIDENCE / name
    try:
        raw = file.read_bytes()
    except FileNotFoundError:
        return None
    require(file.resolve(strict=True) == file and file.stat().st_uid == 0 and len(raw) <= 512,
            "Unexpected synthetic evidence")
    return json.loads(raw)


def wait_until(deadline, action):
    while time.monotonic() < deadline:
        value = action()
        if value:
            return value
        time.sleep(0.035)
    raise TimeoutError("Timed out verifying fixed synthetic scope")


def kernel_state(fd, captured):
    try:
        stat = GROUP.stat()
    except FileNotFoundError:
        return "captured-cgroup-unlinked"
    require((stat.st_dev, stat.st_ino) == captured, "Captured cgroup replaced")
    flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC
    with os.fdopen(os.open("cgroup.events", flags, dir_fd=fd)) as stream:
        parsed = dict(line.split() for line in stream)
    require(parsed["populated"] in ("0", "1"), "Invalid recursive population flag")
    return "same-cgroup-kernel-empty" if parsed["populated"] == "0" else None


def observe(invocation, after_checker_exit):
    require(os.geteuid() == 0 and os.environ.get("GITHUB_ACTIONS") == "true"
            and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted",
            "Disposable hosted controller only")
    require(re.fullmatch(r"[a-f0-9]{32}", invocation) and invocation != "0" * 32,
            "Expected already accepted invocation")
    launched = state()
    require(all(launched[key] == value for key, value in {
        "LoadState": "loaded", "ActiveState": "active", "InvocationID": invocation, "ControlGroup": CGROUP,
        "FragmentPath": f"/run/systemd/system/{UNIT}", "ExitType": "cgroup",
        "KillMode": "control-group", "SendSIGKILL": "yes", "Restart": "no",
    }.items()), "Unexpected owned unit")
    fd = os.open(GROUP, os.O_DIRECTORY | os.O_CLOEXEC | os.O_NOFOLLOW)
    try:
        info = os.fstat(fd)
        captured = info.st_dev, info.st_ino
        started = time.monotonic()
        checker, descendant = wait_until(started + 2, lambda: (
            (record("checker.json"), record("grandchild.json"))
            if record("checker.json") and record("grandchild.json") else None))
        for row in (checker, descendant):
            require(type(row["pid"]) is int and row["pid"] > 1 and row["invocation"] == invocation,
                    "Unexpected worker record")
            live = member(row["pid"])
            require(live is not None and live.state != "Z" and live.ticks == row["start_ticks"]
                    and live.pgid == row["pgid"] and live.group == "0::" + CGROUP and live.uid == 0,
                    "Unexpected worker identities")
        watchdog = member(checker["watchdog_pid"])
        require(watchdog is not None and watchdog.uid == 0 and watchdog.group == "0::" + CGROUP
                and watchdog.pgid == checker["pgid"] == descendant["pgid"] == checker["watchdog_pid"]
                and descendant["ignores_term"] is True, "Not the actual watched process group")

        def checker_closed_first():
            marker = record("checker-term.json")
            live = member(descendant["pid"])
            return (marker is not None and marker == {k: v for k, v in checker.items() if k != "watchdog_pid"}
                    and member(checker["pid"]) is None and live is not None and live.state != "Z"
                    and live.ticks == descendant["start_ticks"] and live.group == "0::" + CGROUP
                    and kernel_state(fd, captured) is None)

        wait_until(started + 7, checker_closed_first)
        checker_elapsed_ms = round((time.monotonic() - started) * 1000)
        after_checker_exit()

        def terminal():
            current = state()
            require(current["InvocationID"] == invocation, "Owned invocation replaced")
            if current["ActiveState"] != "failed":
                return None
            require(current["Result"] == "timeout" and current["MainPID"] == "0", "No PID 1 timeout termination")
            pending = manager("list-jobs", "--plain", "--no-legend")
            require(not any(UNIT in line.split()[1:2] for line in pending.splitlines()), "Owned job still pending")
            if member(descendant["pid"]) is not None or member(checker["watchdog_pid"]) is not None:
                return None
            require(record("natural-backstop.json") is None, "Child reached its natural backstop")
            return kernel_state(fd, captured)

        result = wait_until(started + 14, terminal)
        elapsed_from_birth = (time.monotonic_ns() - descendant["born_ns"]) // 1_000_000
        require(0 < elapsed_from_birth < 19_000, "Drain did not precede the child's safety cutoff")
        return {"phase": "fixed-pid1-descendant-drain", "checker_exited_first": True,
                "pid1_result": "timeout", "recursive_drain": result, "natural_backstop": False,
                "checker_elapsed_ms": checker_elapsed_ms, "drain_elapsed_ms": round((time.monotonic() - started) * 1000),
                "checker_pid": checker["pid"], "checker_start_ticks": checker["start_ticks"],
                "grandchild_pid": descendant["pid"], "grandchild_start_ticks": descendant["start_ticks"],
                "grandchild_elapsed_ms": elapsed_from_birth}
    finally:
        os.close(fd)
