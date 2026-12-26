"""Disposable hosted systemd lease proof. No browser, application, or network IO."""

import ctypes
import fcntl
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import time


PREFIX = "pair-lease-fixture-"
LOCKS = ("qa", "common")
TIMEOUT_SECONDS = 95
COMMAND_SECONDS = 7
CGROUP_ROOT = Path("/sys/fs/cgroup")


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def spin(predicate, seconds=7):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if predicate():
            return
        time.sleep(0.05)
    raise RuntimeError("Timed out waiting for a synthetic fixture transition")


def lock_fd(path):
    fd = os.open(path, os.O_RDWR | os.O_CLOEXEC | os.O_NOFOLLOW)
    if not stat.S_ISREG(os.fstat(fd).st_mode):
        os.close(fd)
        raise RuntimeError("Fixture lock is not a regular file")
    return fd


def inode(info):
    return [info.st_dev, info.st_ino]


def note(path, value):
    temporary = path.with_suffix(".tmp")
    with temporary.open("x", encoding="utf-8") as output:
        json.dump(value, output)
        output.write("\n")
    temporary.replace(path)


def fixture_root(raw):
    root = Path(raw)
    require(root.parent == Path("/run") and root.resolve(strict=True) == root
            and re.fullmatch(PREFIX + r"[0-9a-f]{16}", root.name) and root.stat().st_uid == 0
            and (root.stat().st_mode & 0o077) == 0, "Invalid synthetic fixture directory")
    return root


def unit_for(root, case, role):
    require(case in {"partial", "full"} and role in {"lease", "anchor", "host"}, "Invalid synthetic unit role")
    return f"{root.name}-{case}-{role}.service"


def owns_process_scope(root, case, role):
    scope = unit_for(root, case, role)
    return any(scope in row.split("/") for row in Path("/proc/self/cgroup").read_text().splitlines())


def guardian(root, case):
    require(owns_process_scope(root, case, "lease"), "Lease worker is outside its synthetic service")
    lib = ctypes.CDLL("libsystemd.so.0")
    lib.sd_pid_notify_with_fds.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_char_p,
                                           ctypes.POINTER(ctypes.c_int), ctypes.c_uint]
    lib.sd_pid_notify_with_fds.restype = ctypes.c_int
    lib.sd_notify_barrier.argtypes = [ctypes.c_int, ctypes.c_uint64]
    lib.sd_notify_barrier.restype = ctypes.c_int
    lib.sd_notify.argtypes = [ctypes.c_int, ctypes.c_char_p]
    lib.sd_notify.restype = ctypes.c_int

    stored = LOCKS if case == "full" else LOCKS[:1]
    fds = []
    lock_identities = {}
    try:
        for key in LOCKS:
            fd = lock_fd(root / f"{case}-{key}.lock")
            fds.append(fd)
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            lock_identities[key] = inode(os.fstat(fd))
            if key in stored:
                # Regular lock files do not need, and may not support, epoll.
                payload = f"FDSTORE=1\nFDNAME=lease-{key}\nFDPOLL=0".encode()
                rc = lib.sd_pid_notify_with_fds(0, 0, payload, (ctypes.c_int * 1)(fd), 1)
                require(rc > 0, "PID1 did not accept the fixture FDSTORE notification")
        require(lib.sd_notify_barrier(0, 3_000_000) > 0, "Manager notification barrier failed")
        note(root / f"{case}-worker.json", {"offered_names": list(stored), "inodes": lock_identities})
        require(lib.sd_notify(0, b"READY=1") > 0, "Fixture lease readiness failed")
        # Keep the original references until the hosted driver kills this worker.
        time.sleep(60)
    finally:
        for fd in reversed(fds):
            os.close(fd)


def challenge(root, case):
    observations = {}
    for key in LOCKS:
        fd = lock_fd(root / f"{case}-{key}.lock")
        try:
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                result = "acquired"
            except BlockingIOError:
                result = "blocked"
            observations[key] = {"result": result, "inode": inode(os.fstat(fd))}
        finally:
            os.close(fd)
    print(json.dumps(observations))


def host(root, case):
    require(case == "full" and owns_process_scope(root, case, "host"), "Host worker is outside its synthetic service")
    require(not any(os.environ.get(name) for name in ("LISTEN_FDS", "LISTEN_PID", "NOTIFY_SOCKET")),
            "Host received manager descriptor metadata")
    lock_inodes = {tuple(inode((root / f"{case}-{key}.lock").stat())) for key in LOCKS}
    for entry in Path("/proc/self/fd").iterdir():
        try:
            target = entry.stat()
        except FileNotFoundError:
            continue
        require(tuple(inode(target)) not in lock_inodes, "Host inherited a lease descriptor")

    child = os.fork()
    if child == 0:
        try:
            note(root / "child.json", {"pid": os.getpid()})
            spin(lambda: (root / "release-child").exists(), 35)
            os._exit(0)
        except BaseException:
            os._exit(1)
    note(root / "host.json", {"pid": os.getpid(), "child": child})
    spin(lambda: (root / "release-parent").exists(), 30)
    # ExitType=cgroup deliberately leaves the inert descendant alive.


class Driver:
    def __init__(self, root, script):
        self.root = root
        self.script = script
        self.started: set[str] = set()
        self.host_groups = {}
        self.evidence = []

    def run(self, *args, ok=True):
        result = subprocess.run(args, text=True, capture_output=True, timeout=COMMAND_SECONDS,
                                env=os.environ | {"LC_ALL":"C","SYSTEMD_COLORS":"0","SYSTEMD_PAGER":"cat"},
                                check=False)
        if ok:
            require(result.returncode == 0, f"Synthetic command failed: {args[0]} {args[1]} ({result.returncode})")
        return result.stdout

    def identity(self, case, role):
        return unit_for(self.root, case, role)

    def show(self, unit, key):
        return self.run("systemctl", "--system", "show", "--value", f"--property={key}", unit, ok=False).strip()

    def start(self, case, role, properties, argv):
        unit = self.identity(case, role)
        require(unit not in self.started and self.show(unit, "LoadState") == "not-found",
                "Refusing existing or repeated synthetic unit")
        self.started.add(unit)
        self.run("systemd-run", "--system", "--quiet", f"--unit={unit}",
                 "--property=RuntimeMaxSec=65s", "--property=TimeoutStopSec=4s",
                 "--property=Restart=no", "--property=NoNewPrivileges=yes",
                 "--property=PrivateNetwork=yes", "--property=ProtectHome=yes",
                 "--property=InaccessiblePaths=-/run/systemd/private -/run/dbus/system_bus_socket",
                 *[f"--property={value}" for value in properties], *argv)
        return unit

    def worker(self, role, case):
        return [sys.executable, "-IB", str(self.script), role, str(self.root), case]

    def lease(self, case):
        unit = self.start(case, "lease", [
            "Type=notify", "NotifyAccess=main", "TimeoutStartSec=12s", "CollectMode=inactive-or-failed",
            "FileDescriptorStoreMax=2", "FileDescriptorStorePreserve=yes",
        ], self.worker("lease", case))
        anchor = self.start(case, "anchor", [f"After={unit}"], ["/usr/bin/sleep", "60"])
        spin(lambda: self.show(anchor, "ActiveState") == "active")
        require(unit in self.show(anchor, "After").split(), "Independent synthetic anchor lacks its unit reference")
        return unit, anchor

    def store(self, unit):
        value = self.show(unit, "NFileDescriptorStore")
        require(value.isdecimal(), "PID1 did not report FD store count")
        if int(value) == 0:
            return 0, []
        report = self.run("systemd-analyze", "--system", "--no-pager", "fdstore", unit)
        names = sorted(set(re.findall(r"(?<![\w-])lease-(?:qa|common)(?![\w-])", report)))
        return int(value), names

    def observe(self, label, case, unit, expected, *, group=None, anchor=None):
        evidence = json.loads(self.run(*self.worker("challenge", case)))
        if isinstance(expected, str):
            expected = dict.fromkeys(LOCKS, expected)
        require({key: value["result"] for key, value in evidence.items()} ==
                expected, "Independent lock-only challenger disagreed")
        require({key: value["inode"] for key, value in evidence.items()} == self.inodes[case],
                "Synthetic challenger did not inspect original lock inodes")
        n, names = self.store(unit)
        self.evidence.append({"transition":label,"seconds":round(time.monotonic()-self.start_time,3),
                              "guard_state":self.show(unit,"ActiveState"),"store_count":n,"store_names":names,
                              "challenger":evidence,"host_cgroup_populated":self.populated(group) if group else None,
                              "anchor_active":self.show(anchor,"ActiveState")=="active" if anchor else None})

    def acknowledged(self, case, unit):
        if self.store(unit) != (2, ["lease-common", "lease-qa"]):
            return False
        worker = json.loads((self.root / f"{case}-worker.json").read_text())
        return worker == {"offered_names":list(LOCKS),"inodes":self.inodes[case]}

    def kill_lease(self, unit, anchor):
        require(unit in self.started and anchor in self.started, "Unknown synthetic kill target")
        self.run("systemctl","--system","kill","--kill-whom=main","--signal=SIGKILL",unit)
        spin(lambda: self.show(unit,"MainPID") == "0" and self.show(unit,"ActiveState") == "failed")
        require(self.show(unit,"ExecMainStatus")=="9", "Synthetic guardian did not die by SIGKILL")
        # Remove the failed-state reference; the independently running anchor is still required.
        self.run("systemctl","--system","reset-failed",unit)
        wait_for_anchor = lambda: self.show(anchor,"ActiveState")=="active" and unit in self.show(anchor,"After").split()
        spin(wait_for_anchor)
        require(self.show(unit,"LoadState")=="loaded" and self.show(unit,"ActiveState")=="inactive",
                "Lease unit was not retained through attempted collection")

    def populated(self, group):
        if group is None:
            return False
        path = CGROUP_ROOT / group.lstrip("/") / "cgroup.events"
        try:
            values=dict(line.split() for line in path.read_text().splitlines())
        except FileNotFoundError:
            return False
        require(values.get("populated") in {"0","1"}, "Unexpected fixture cgroup population field")
        return values["populated"]=="1"

    def group(self, unit, *, required):
        group=self.show(unit,"ControlGroup")
        if not group:
            require(not required,"Synthetic host cgroup unexpectedly missing")
            return None
        require(group.startswith("/") and ".." not in Path(group).parts and Path(group).name==unit,
                "Unrecognized synthetic host cgroup")
        return group

    def processes(self, group):
        members = CGROUP_ROOT / group.lstrip("/") / "cgroup.procs"
        return {int(pid) for pid in members.read_text().split()}

    def cleanup_store(self, lease, host):
        require(lease in self.started and self.show(lease,"MainPID")=="0", "Lease worker has not closed")
        require(self.show(lease,"ActiveState") in {"inactive","failed"}, "Synthetic lease unit is still active")
        jobs=self.run("systemctl","--system","list-jobs","--no-legend","--plain")
        active_jobs={fields[1] for line in jobs.splitlines() if len(fields:=line.split())>=2}
        require(not {lease,host} & active_jobs, "A synthetic launch can still be pending")
        require(self.show(host,"ActiveState") in {"inactive","failed",""}
                and not self.populated(self.host_groups.get(host) or self.group(host,required=False)),
                "Synthetic host cgroup has not drained")
        self.run("systemctl","--system","clean","--what=fdstore",lease)
        require(self.store(lease)==(0,[]),"The manager retained a fixture descriptor after explicit cleanup")

    def prepare(self):
        self.start_time=time.monotonic()
        self.inodes={}
        for case in ("partial","full"):
            for key in LOCKS:
                path=self.root/f"{case}-{key}.lock"
                with path.open("xb"):
                    pass
            self.inodes[case]={key:inode((self.root/f"{case}-{key}.lock").stat()) for key in LOCKS}

    def verify(self):
        self.prepare()
        lease, anchor = self.lease("partial")
        partial_host = self.identity("partial", "host")
        require(not self.acknowledged("partial",lease) and self.store(lease)==(1,["lease-qa"]),
                "Partial acknowledgement did not remain ineligible")
        self.observe("partial-before-host-refusal","partial",lease,"blocked",anchor=anchor)
        require(partial_host not in self.started and self.show(partial_host,"LoadState")=="not-found",
                "Host started before acknowledgement")
        self.kill_lease(lease,anchor)
        require(self.store(lease)==(1,["lease-qa"]), "Partial lease retained the wrong descriptors")
        self.observe("partial-after-kill","partial",lease,{"qa":"blocked","common":"acquired"},anchor=anchor)
        self.cleanup_store(lease,partial_host)
        self.observe("partial-cleanup","partial",lease,"acquired",anchor=anchor)

        lease, anchor = self.lease("full")
        require(self.acknowledged("full",lease), "Exact descriptor count, names, barrier, or inode proof missing")
        host = self.start("full","host",["Type=exec","ExitType=cgroup","KillMode=control-group"],
                          self.worker("host","full"))
        spin(lambda:(self.root/"host.json").is_file() and (self.root/"child.json").is_file())
        group=self.group(host,required=True)
        self.host_groups[host]=group
        require(self.populated(group),"Synthetic host never populated its cgroup")
        pids=json.loads((self.root/"host.json").read_text())
        child=json.loads((self.root/"child.json").read_text())
        require(pids["child"]==child["pid"] and pids["pid"]!=pids["child"],"Host and child identities disagree")
        require(int(self.show(host,"MainPID"))==pids["pid"] and
                {pids["pid"],pids["child"]} <= self.processes(group),"Both synthetic PIDs must occupy the owned cgroup")
        self.observe("full-pre-kill","full",lease,"blocked",group=group,anchor=anchor)
        self.kill_lease(lease,anchor)
        require(self.populated(group) and self.store(lease)==(2,["lease-common","lease-qa"]),
                "Fatal guardian exit lost one of the manager-owned locks")
        self.observe("full-post-kill-host-live","full",lease,"blocked",group=group,anchor=anchor)
        (self.root/"release-parent").touch(exist_ok=False)
        spin(lambda:self.show(host,"MainPID")=="0")
        require(self.populated(group) and pids["child"] in self.processes(group)
                and pids["pid"] not in self.processes(group),"The test must observe a live descendant after the main exits")
        try:
            self.cleanup_store(lease,host)
        except RuntimeError as error:
            if str(error) != "Synthetic host cgroup has not drained":
                raise
        else:
            raise RuntimeError("Explicit cleanup ran while the synthetic descendant was alive")
        self.observe("full-descendant-live","full",lease,"blocked",group=group,anchor=anchor)
        (self.root/"release-child").touch(exist_ok=False)
        spin(lambda:not self.populated(group) and self.show(host,"ActiveState") in {"inactive","failed",""})
        self.observe("full-drained-before-cleanup","full",lease,"blocked",group=group,anchor=anchor)
        self.cleanup_store(lease,host)
        self.observe("full-after-explicit-cleanup","full",lease,"acquired",group=group,anchor=anchor)
        return self.evidence

    def cleanup(self):
        for case in ("full","partial"):
            host,lease,anchor=(self.identity(case,role) for role in ("host","lease","anchor"))
            if host in self.started:
                self.run("systemctl","--system","stop",host,ok=False)
                group=self.host_groups.get(host) or self.group(host,required=False)
                require(group is not None or self.show(host,"LoadState")=="not-found",
                        "Cleanup could not bind the exact owned host cgroup")
                spin(lambda:not self.populated(group) and self.show(host,"ActiveState") in {"inactive","failed",""},5)
            for unit in (lease,anchor):
                if unit in self.started:
                    self.run("systemctl","--system","stop",unit,ok=False)
                    if unit==lease and self.show(unit,"LoadState")=="loaded" and self.store(unit)[0] > 0:
                        require(self.show(unit,"MainPID")=="0","Cleanup cannot prove synthetic guardian exit")
                        self.cleanup_store(unit,host)


def alarm_handler(_signal, _frame):
    raise TimeoutError("Hosted fixture exceeded its absolute time budget")


def main():
    if len(sys.argv)==4:
        role, raw, case = sys.argv[1:]
        root=fixture_root(raw)
        require(case in {"partial","full"},"Unrecognized synthetic fixture case")
        {"lease":guardian,"host":host,"challenge":challenge}[role](root,case)
        return
    require(len(sys.argv)==1 and os.getuid()==0 and os.environ.get("GITHUB_ACTIONS")=="true"
            and os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted",
            "Run this fixture only on an explicitly allocated disposable GitHub-hosted VM")
    require(re.search(r"\bsystemd\b",Path("/proc/1/comm").read_text()) and
            (CGROUP_ROOT/"cgroup.controllers").is_file(),"A real PID1 systemd and unified cgroups are required")
    version=subprocess.check_output(["systemctl","--version"],text=True,timeout=COMMAND_SECONDS).splitlines()[0]
    require(int(version.split()[1])>=255,"Systemd 255 or later required")
    os.umask(0o077)
    root=Path("/run")/(PREFIX+secrets.token_hex(8))
    root.mkdir(mode=0o700)
    worker=root/"fixture.py"
    shutil.copyfile(Path(__file__),worker)
    driver=Driver(root,worker)
    signal.signal(signal.SIGALRM,alarm_handler)
    signal.alarm(TIMEOUT_SECONDS)
    try:
        evidence=driver.verify()
    finally:
        # Never release a guard when a synthetic host cannot be proven drained.
        # Disposable runner teardown remains the backstop for a failed cleanup.
        signal.alarm(0)
        signal.alarm(20)
        driver.cleanup()
        signal.alarm(0)
        shutil.rmtree(root)
    print(json.dumps({"systemd":version,"observations":evidence},indent=2))


if __name__=="__main__":
    main()
