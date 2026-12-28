"""Record and revalidate only the isolated hosted unit and external timeout child."""
import json
import os
import re
import signal
import subprocess
import sys
import time
from pathlib import Path

CGROOT = Path("/sys/fs/cgroup")
FIELDS = "ActiveState,ControlGroup,ControlPID,ExecMainCode,ExecMainStatus,InvocationID,MainPID,Result,SubState"


def manager(unit):
    raw = subprocess.check_output(["/usr/bin/systemctl", "show", "--property=" + FIELDS,
                                   unit + ".service"], text=True)
    return dict(line.split("=", 1) for line in raw.splitlines())


def process(pid):
    directory = Path("/proc", str(pid))
    stat = directory.joinpath("stat").read_text().rsplit(")", 1)[1].split()
    cgroup = directory.joinpath("cgroup").read_text().strip()
    if not cgroup.startswith("0::/"):
        raise ValueError("Unknown process membership")
    return {"pid": pid, "parent_pid": int(stat[1]), "birth": stat[19],
            "cgroup": cgroup.removeprefix("0::"),
            "comm": directory.joinpath("comm").read_text().strip()}


def save(path, record):
    with path.open("x") as output:
        json.dump(record, output)


def unit_start(unit, directory, group_name):
    observed = manager(unit)
    pid = int(observed["MainPID"])
    if (pid <= 1 or observed["ActiveState"] != "active" or observed["ControlGroup"] != group_name
            or not re.fullmatch(r"[0-9a-f]{32}", observed["InvocationID"])
            or int(observed["InvocationID"], 16) == 0):
        raise ValueError("Unbound hosted unit identity")
    leader = process(pid)
    if leader["cgroup"] != group_name:
        raise ValueError("Hosted unit leader not in expected cgroup")
    group = CGROOT / group_name.lstrip("/")
    save(directory / "unit-owner.json", {
        "unit": unit, "invocation": observed["InvocationID"],
        "leader": leader, "cgroup_inode": group.stat().st_ino,
    })


def unit_stop(unit, directory, group_name):
    owner = json.loads((directory / "unit-owner.json").read_bytes())
    if owner["unit"] != unit or owner["leader"]["cgroup"] != group_name:
        raise ValueError("Unexpected pre-admitted unit identity")
    group = CGROOT / group_name.lstrip("/")
    now = manager(unit)
    save(directory / "owned-before-cleanup.json", now)
    if now["ActiveState"] in ("inactive", "failed") and now["MainPID"] == now["ControlPID"] == "0":
        if now["InvocationID"] not in ("", "0" * 32, owner["invocation"]):
            raise ValueError("Unrelated terminal invocation")
    else:
        if (now["InvocationID"] != owner["invocation"] or now["ControlGroup"] != group_name
                or int(now["MainPID"]) != owner["leader"]["pid"]
                or group.stat().st_ino != owner["cgroup_inode"]
                or process(owner["leader"]["pid"]) != owner["leader"]):
            raise ValueError("Refusing to stop an unverified hosted scope")
        subprocess.run(["/usr/bin/sudo", "/usr/bin/systemctl", "stop", unit + ".service"], check=True)
    after = manager(unit)
    save(directory / "owned-after.json", after)
    if (after["ActiveState"] not in ("inactive", "failed") or after["MainPID"] != "0"
            or after["ControlPID"] != "0" or after["InvocationID"] not in ("", "0" * 32, owner["invocation"])):
        raise ValueError("Hosted unit has no verified terminal state")
    try:
        inode = group.stat().st_ino
        events = (group / "cgroup.events").read_text().splitlines()
    except FileNotFoundError:
        if group.exists():
            raise
        save(directory / "cgroup-after.json", {"state": "absent"})
    else:
        if inode != owner["cgroup_inode"] or "populated 0" not in events:
            raise ValueError("Hosted unit cgroup did not prove owned drain")
        save(directory / "cgroup-after.json", {"state": "empty", "inode": inode})


def actor_start(directory, pid, parent, group_name):
    for _ in range(20):
        actor = process(pid)
        if actor["parent_pid"] != parent or actor["cgroup"].startswith(group_name):
            raise ValueError("Unbound actor child")
        if actor["comm"] == "timeout":
            save(directory / "actor-owner.json", actor)
            return
        time.sleep(0.025)
    raise ValueError("Expected timeout child did not open")


def actor_stop(directory, pid, parent):
    owner = json.loads((directory / "actor-owner.json").read_bytes())
    if owner["pid"] != pid or owner["parent_pid"] != parent:
        raise ValueError("Actor identity does not belong to this launcher")
    try:
        descriptor = os.pidfd_open(pid)
    except ProcessLookupError:
        save(directory / "actor-cleanup.json", {"state": "exited"})
        return
    try:
        try:
            actor = process(pid)
        except FileNotFoundError:
            save(directory / "actor-cleanup.json", {"state": "exited"})
            return
        if actor != owner:
            raise ValueError("Refusing to signal changed actor identity")
        try:
            signal.pidfd_send_signal(descriptor, signal.SIGTERM)
        except ProcessLookupError:
            save(directory / "actor-cleanup.json", {"state": "exited"})
        else:
            save(directory / "actor-cleanup.json", {"state": "owned_timeout_signalled"})
    finally:
        os.close(descriptor)


def main():
    operation, unit, scope, *args = sys.argv[1:]
    if not re.fullmatch(r"blind-memory-(stationary|progression)-[0-9]+-[0-9]+-[a-f0-9]{32}", unit):
        raise ValueError("Unknown diagnostic unit")
    directory = Path(scope).resolve(strict=True)
    group_name = f"/system.slice/{unit}.service"
    if operation == "unit-start":
        unit_start(unit, directory, group_name)
    elif operation == "unit-stop":
        unit_stop(unit, directory, group_name)
    elif operation == "actor-start":
        actor_start(directory, int(args[0]), int(args[1]), group_name)
    elif operation == "actor-stop":
        actor_stop(directory, int(args[0]), int(args[1]))
    else:
        raise ValueError("Unknown ownership operation")


if __name__ == "__main__":
    main()
