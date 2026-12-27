"""Inert child shapes for an isolated hosted runner."""

import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parent


def record(path, value):
    pending = path.with_suffix(".pending")
    with pending.open("x") as output:
        json.dump(value, output)
    os.rename(pending, path)


def elevated():
    if os.geteuid() != 0:
        raise SystemExit(2)
    pid = os.fork()
    if pid:
        _, status = os.waitpid(pid, 0)
        return os.waitstatus_to_exitcode(status)
    os.setsid()
    signal.signal(signal.SIGTERM, signal.SIG_IGN)
    record(ROOT / "child.json", {"pid": os.getpid(), "sid": os.getsid(0), "uid": os.geteuid(), "ignores_term": signal.getsignal(signal.SIGTERM) == signal.SIG_IGN,
                                 "invocation": os.environ.get("FIXTURE_OWNER", "")})
    end = time.monotonic() + 17
    while time.monotonic() < end:
        if (ROOT / "release-good").is_file():
            os.write(1, b"fixture-complete\n")
            return 0
        time.sleep(0.025)
    record(ROOT / "natural-backstop.json", {"expired": True})
    return 2


def ordinary(case):
    if os.geteuid() == 0 or case not in {"good", "timeout"}:
        raise SystemExit(2)
    invocation = os.environ["INVOCATION_ID"]
    record(ROOT / "evidence/ordinary.json", {"pid": os.getpid(), "uid": os.geteuid(), "invocation": invocation})
    child = subprocess.Popen(
        ("/usr/bin/sudo", "-n", "--", "/usr/bin/env", "-i", "PATH=/usr/sbin:/usr/bin:/sbin:/bin", "LC_ALL=C",
         "FIXTURE_OWNER=" + invocation, "/usr/bin/python3", "-IB", str(ROOT / "endpoint.py"), "elevated"),
        stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True,
        close_fds=True,
    )
    try:
        stdout, stderr = child.communicate(timeout=4)
    except subprocess.TimeoutExpired:
        if case != "timeout":
            return 2
        record(ROOT / "evidence/wrapper-expired.json", {"invocation": invocation, "timeout": True})
        # The service manager owns the cgroup beyond this wrapper result.
        return 124
    return 0 if case == "good" and child.returncode == 0 and stdout.splitlines() == [b"fixture-complete"] and not stderr else 2


def main():
    if (len(sys.argv) != 2 or not ROOT.is_relative_to("/run") or not ROOT.parent.name.startswith("sudo-drain-ci-")
            or ROOT.name not in {"good", "timeout"} or ROOT.stat().st_uid != 0):
        return 2
    return elevated() if sys.argv[1] == "elevated" else ordinary(sys.argv[1])


if __name__ == "__main__":
    raise SystemExit(main())
