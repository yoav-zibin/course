"""Inert Linux checker and descendant. Only the fixed static unit starts it."""

import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import time

ROOT = Path("/run/buildplay-ci-fixed-drain")
EVIDENCE = ROOT / "evidence"
CGROUP = "0::/system.slice/buildplay-ci-fixed-drain.service"


def identity():
    pid = os.getpid()
    ticks = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[19]
    return {"pid": pid, "start_ticks": int(ticks), "pgid": os.getpgrp(), "uid": os.geteuid()}


def record(name, value):
    temp = EVIDENCE / (name + ".new")
    with temp.open("x", encoding="utf-8") as stream:
        json.dump(value, stream, sort_keys=True)
        stream.write("\n")
    temp.rename(EVIDENCE / name)


def main():
    invocation = os.environ.get("INVOCATION_ID", "")
    if (Path(__file__).resolve() != ROOT / "worker.py" or Path.cwd() != ROOT or os.geteuid() != 0
            or Path("/proc/self/cgroup").read_text().strip() != CGROUP
            or not re.fullmatch(r"[a-f0-9]{32}", invocation)):
        return 2
    args = sys.argv[1:]
    if args == ["grandchild"]:
        signal.signal(signal.SIGTERM, signal.SIG_IGN)
        born = time.monotonic_ns()
        record("grandchild.json", identity() | {"invocation": invocation, "ignores_term": True, "born_ns": born})
        limit = born / 1_000_000_000 + 19
        while time.monotonic() < limit:
            time.sleep(0.1)
        record("natural-backstop.json", {"invocation": invocation})
        return 2
    if args or sys.stdin.buffer.read(20) != b"fixed-hosted-drain\n":
        return 2

    def acknowledge_term(_signum, _frame):
        record("checker-term.json", identity() | {"invocation": invocation})
        raise SystemExit(124)

    signal.signal(signal.SIGTERM, acknowledge_term)
    record("checker.json", identity() | {"invocation": invocation, "watchdog_pid": os.getppid()})
    child = subprocess.Popen(("/usr/bin/python3", "-IB", str(ROOT / "worker.py"), "grandchild"),
                             stdin=subprocess.DEVNULL, close_fds=True)
    # Leave stdout inherited so the grandchild keeps the inert pipe open.
    return child.wait()


if __name__ == "__main__":
    raise SystemExit(main())
