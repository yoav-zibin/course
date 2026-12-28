"""Collect aggregate evidence only, from outside the diagnostic cgroup."""
import hashlib
import json
import re
import time
from pathlib import Path
from sys import argv

from ownership import manager

CGROOT = Path("/sys/fs/cgroup")
MEMORY_BYTES = 1536 * 1024 * 1024
PROCESS_CLASS = {
    "node": "node",
    "python": "python",
    "python3": "python",
    "chrome": "chromium",
    "chrome-headless": "chromium",
    "chromium": "chromium",
}


def integer(path):
    return int(path.read_text().strip())


def counters(path):
    return {key: int(value) for key, value in
            (line.split() for line in path.read_text().splitlines())}


def process_totals(group):
    totals = {"node": [0, 0], "chromium": [0, 0], "python": [0, 0], "other": [0, 0]}
    pids = set()
    for members in group.rglob("cgroup.procs"):
        try:
            pids.update(members.read_text().split())
        except FileNotFoundError:
            continue
    for pid in pids:
        try:
            status = dict(line.split(":", 1) for line in
                          Path("/proc", pid, "status").read_text().splitlines())
            name = status["Name"].strip()
            count_rss = totals[PROCESS_CLASS.get(name, "other")]
            count_rss[0] += 1
            count_rss[1] += int(status.get("VmRSS", "0").split()[0])
        except FileNotFoundError:
            continue
    return totals


def sample(group, phase):
    stats = counters(group / "memory.stat")
    return {"phase": phase, "monotonic_seconds": time.monotonic(),
            "current_bytes": integer(group / "memory.current"),
            "peak_bytes": integer(group / "memory.peak"),
            "anon_bytes": stats["anon"], "file_bytes": stats["file"],
            "events": counters(group / "memory.events"),
            "process_count_and_rss_kib": process_totals(group)}


def cgroup_of(pid):
    row = Path("/proc", str(pid), "cgroup").read_text().strip()
    if not row.startswith("0::/"):
        raise ValueError("Process lacks unified cgroup identity")
    return (CGROOT / row.removeprefix("0::/")).resolve()


def process_birth(pid):
    return Path("/proc", str(pid), "stat").read_text().rsplit(")", 1)[1].split()[19]


def main():
    unit, scratch, actor_wrapper, arm = argv[1:]
    if arm not in {"stationary", "progression"} or not re.fullmatch(
            rf"blind-memory-{arm}-[0-9]+-[0-9]+-[a-f0-9]{{32}}", unit):
        raise ValueError("Unexpected diagnostic unit")
    group = (CGROOT / "system.slice" / f"{unit}.service").resolve(strict=True)
    if cgroup_of("self").is_relative_to(group) or cgroup_of(actor_wrapper).is_relative_to(group):
        raise ValueError("Observer and actor wrapper must stay outside the tested cgroup")
    if integer(group / "memory.max") != MEMORY_BYTES or integer(group / "memory.swap.max") != 0:
        raise ValueError("Browser cap or swap limit failed")
    directory = Path(scratch)
    owner = json.loads((directory / "unit-owner.json").read_bytes())
    pid = owner["leader"]["pid"]
    birth = owner["leader"]["birth"]
    inode = owner["cgroup_inode"]
    invocation = owner["invocation"]
    actor = json.loads((directory / "actor-owner.json").read_bytes())
    if (owner["unit"] != unit or actor["pid"] != int(actor_wrapper)
            or process_birth(actor_wrapper) != actor["birth"]):
        raise ValueError("Unbound owned unit or actor")

    def validate_invocation():
        current = manager(unit)
        if (current["MainPID"] != str(pid) or current["InvocationID"] != invocation
                or current["ControlGroup"] != owner["leader"]["cgroup"]):
            raise ValueError("Unexpected diagnostic invocation at sample boundary")

    validate_invocation()
    with (directory / "observer-identity.json").open("x") as output:
        json.dump({"unit_invocation": invocation, "unit_pid": pid,
                   "unit_pid_start_ticks": birth, "cgroup_inode": inode,
                   "actor_wrapper_outside": True, "sampler_outside": True}, output)
    deadline = time.monotonic() + 2520
    with (directory / "memory.jsonl").open("x", buffering=1) as output:
        def emit(phase, marker=None, digest=None):
            if group.stat().st_ino != inode or process_birth(pid) != birth or cgroup_of(pid) != group:
                raise ValueError("Observed unit disappeared or changed identity before the final sample")
            row = sample(group, phase)
            if marker is not None:
                row.update(marker=marker, marker_sha256=digest)
            print(json.dumps(row), file=output, flush=True)

        emit("before")
        (directory / "sample-authorized").touch(exist_ok=False)
        handshakes = {}
        while not (directory / "driver-exit").exists():
            for phase in ("measure-start", "measure-stop"):
                request = directory / "evidence" / f"{phase}.json"
                if request.exists() and phase not in handshakes:
                    raw = request.read_bytes()
                    marker = json.loads(raw)
                    fields = {"arm", "match", "moves", "ordinal"}
                    if phase == "measure-stop":
                        fields.add("dose")
                    if (set(marker) != fields or marker["arm"] != arm
                            or not re.fullmatch(r"[0-9a-f]{20}", marker["match"])
                            or type(marker["moves"]) is not int or type(marker["ordinal"]) is not int
                            or marker["ordinal"] < 1):
                        raise ValueError("Incorrect phase arm or marker shape")
                    if phase == "measure-start":
                        if handshakes or marker["moves"] != 0:
                            raise ValueError("Incorrect measurement start")
                    else:
                        start = handshakes["measure-start"]
                        if (marker["moves"] != {"stationary": 0, "progression": 719}[arm]
                                or marker["dose"] != 2342 or marker["match"] != start["match"]
                                or marker["ordinal"] - start["ordinal"] != 2342):
                            raise ValueError("Incorrect measurement end")
                    validate_invocation()
                    emit(phase, marker, hashlib.sha256(raw).hexdigest())
                    (directory / "evidence" / f"{phase}.ack").touch(exist_ok=False)
                    handshakes[phase] = marker
            if time.monotonic() >= deadline:
                emit("observer_deadline")
                raise TimeoutError("Diagnostic driver exceeded the observer deadline")
            time.sleep(5)
            emit("periodic")
        emit("driver_closed")
        (directory / "sample-complete").touch(exist_ok=False)
        status = (directory / "driver-exit").read_text().strip()
        if status == "0" and list(handshakes) != ["measure-start", "measure-stop"]:
            raise ValueError("Completed actor lacked both measurement boundaries")


if __name__ == "__main__":
    main()
