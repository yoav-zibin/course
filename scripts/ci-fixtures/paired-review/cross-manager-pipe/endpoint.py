"""Fixed inert operator and worker. Protocol only, no browser, manager or credentials."""
import fcntl
import json
import os
from pathlib import Path
import re
import stat
import sys
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
from stock_framing import BrowserPipe


def require(ok):
    if not ok:
        raise RuntimeError("Synthetic pipe endpoint invariant failed")


def record(path, value):
    with path.open("x") as stream:
        stream.write(json.dumps(value) + "\n")


def main():
    root = Path(__file__).resolve().parent
    require(root.parent == Path("/run") and re.fullmatch(r"pair-pipe-ci-[a-f0-9]{16}", root.name)
            and root.stat().st_uid == 0 and os.getuid() != 0 and len(sys.argv) == 2)
    role = sys.argv[1]
    require(role in {"operator", "host"})
    io = {}
    for fd, label, mode in ((0, "stdin", os.O_RDONLY), (1, "stdout", os.O_WRONLY)):
        info = os.fstat(fd)
        require(stat.S_ISFIFO(info.st_mode) and fcntl.fcntl(fd, fcntl.F_GETFL) & os.O_ACCMODE == mode)
        io[label] = [info.st_dev, info.st_ino]
    require(io["stdin"] != io["stdout"])
    output = root / "evidence"
    record(output / (role + "-open.json"), {"pid": os.getpid(), "uid": os.getuid(), "io": io})
    deadline = time.monotonic() + 35
    while not (root / "release").is_file():
        require(time.monotonic() < deadline)
        time.sleep(0.025)
    if role == "operator":
        pipe = BrowserPipe(sys.stdin.buffer, sys.stdout.buffer, timeout=10)
        require(pipe({"action": "observe"}) == {"ok": True, "view": {"sentinel": "inert-pipe"}})
        record(output / "operator-reply.json", {"reply": True})
    else:
        require(json.loads(sys.stdin.buffer.readline(1024)) == {"action": "observe"})
        sys.stdout.write('{"ok":true,"view":{"sentinel":"inert-pipe"}}\n')
        sys.stdout.flush()
        require(sys.stdin.buffer.read(1) == b"")
        record(output / "host-eof.json", {"eof": True})


if __name__ == "__main__":
    main()
