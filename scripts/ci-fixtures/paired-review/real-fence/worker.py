"""Inert disposable process. It has no manager client or network IO."""

import os
from pathlib import Path
import re
import sys
import time


def wait_for(path):
    deadline = time.monotonic() + 32
    while not path.is_file():
        if time.monotonic() >= deadline:
            raise RuntimeError("Synthetic worker timed out")
        time.sleep(0.03)


def run():
    if len(sys.argv) != 3:
        raise RuntimeError("Expected fixed synthetic worker role")
    directory, role = Path(sys.argv[1]), sys.argv[2]
    root = directory.parent
    if (root.parent != Path("/run") or not re.fullmatch(r"pair-fence-ci-[0-9a-f]{16}", root.name)
            or role not in ("operator", "host", "late", "gate") or directory.name != role
            or root.resolve(strict=True) != root or root.stat().st_uid != 0
            or root.stat().st_mode & 0o077):
        raise RuntimeError("Unexpected synthetic worker directory")
    unit = f"{root.name}-{role}.service"
    if Path("/proc/self/cgroup").read_text().strip() != f"0::/system.slice/{unit}":
        raise RuntimeError("Worker is outside its exact synthetic cgroup")
    if role in ("host", "late"):
        pid = os.fork()
        if pid == 0:
            try:
                (directory / "child.pid").write_text(str(os.getpid()))
                wait_for(directory / "release-child")
                os._exit(0)
            except BaseException:
                os._exit(1)
    (directory / "main.pid").write_text(str(os.getpid()))
    wait_for(directory / "release-main")


if __name__ == "__main__":
    run()
