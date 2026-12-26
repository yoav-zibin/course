"""Real PID 1 job-to-cgroup proof for a disposable GitHub-hosted Linux runner."""

from dataclasses import dataclass
import errno
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import subprocess
import time


HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("fixture_dbus_job", HERE / "dbus_job.py")
dbus = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dbus)
require = dbus.require
CGROUP = Path("/sys/fs/cgroup")


def spin(predicate, seconds=9):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        value = predicate()
        if value:
            return value
        time.sleep(0.04)
    raise RuntimeError("Expected synthetic transition was not observed within the deadline")


def note(path, value):
    with path.open("x", encoding="utf-8") as output:
        json.dump(value, output)
        output.write("\n")
        output.flush()
        os.fsync(output.fileno())
    directory = os.open(path.parent, os.O_DIRECTORY | os.O_CLOEXEC)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)


@dataclass
class Bound:
    unit: str
    invocation: str
    group: Path
    fd: int
    device: int
    inode: int
    main_pid: int
    child_pid: int


class Fixture:
    def __init__(self, root):
        self.root = root
        self.units = {role: f"{root.name}-{role}.service" for role in ("operator", "host", "late", "gate")}
        self.manager = dbus.Manager(self.units.values())
        self.boot = Path("/proc/sys/kernel/random/boot_id").read_text().strip()
        self.issued = set()
        self.bound = {}
        self.trace = []

    def systemctl(self, *args, optional=False):
        output = subprocess.run(["/usr/bin/systemctl", "--system", "--no-pager", *args],
                                capture_output=True, text=True, timeout=6, check=False,
                                env=os.environ | {"LC_ALL":"C","SYSTEMD_COLORS":"0","SYSTEMD_PAGER":"cat"})
        require(optional or output.returncode == 0, "Synthetic manager inspection failed")
        return output.stdout

    def state(self, unit):
        values = self.systemctl("show", "--property=ActiveState,LoadState,ControlGroup,InvocationID,MainPID,Transient",
                                unit, optional=True)
        return dict(line.split("=",1) for line in values.splitlines() if "=" in line)

    def pending(self, unit):
        return any(unit in line.split()[1:2] for line in self.systemctl("list-jobs","--no-legend","--plain").splitlines())

    def marker(self, role, name):
        return self.root / role / name

    def reserve(self, role):
        directory = self.root / role
        directory.mkdir(mode=0o700)
        parent = os.open(self.root, os.O_DIRECTORY | os.O_CLOEXEC)
        try:
            os.fsync(parent)
        finally:
            os.close(parent)
        note(directory/"claim.json", {"unit":self.units[role],"manager":self.manager.owner,"boot":self.boot})
        return directory

    def launch(self, role, **options):
        unit = self.units[role]
        require(role not in self.issued and self.state(unit).get("LoadState")=="not-found",
                "Synthetic unit name is not unused")
        directory = self.reserve(role)
        self.issued.add(role)
        argv = ("/usr/bin/python3", "-IB", str(self.root/"worker.py"), str(directory), role)
        receipt = self.manager.start(unit, argv, **options)
        if receipt is not None:
            note(directory/"accepted.json", receipt)
        return receipt

    def wait_job(self, role, receipt):
        def observed():
            self.manager.pump()
            expected = (receipt["number"], receipt["path"], self.units[role], "done")
            return expected if expected in self.manager.completed else None
        result = spin(observed)
        note(self.marker(role,"job-done.json"), list(result))
        return result

    def cgroup_data(self, fd, name):
        item = os.open(name, os.O_RDONLY | os.O_CLOEXEC | os.O_NOFOLLOW, dir_fd=fd)
        with os.fdopen(item, encoding="ascii") as source:
            return source.read()

    def populated(self, fd):
        values = dict(line.split() for line in self.cgroup_data(fd,"cgroup.events").splitlines())
        require(values.get("populated") in {"0","1"}, "Missing kernel population field")
        return values["populated"]=="1"

    def capture(self, role, *, child=False):
        unit = self.units[role]
        paths = [self.marker(role,"main.pid")]
        if child:
            paths.append(self.marker(role,"child.pid"))
        spin(lambda: all(path.is_file() and path.stat().st_size for path in paths))
        state = self.state(unit)
        group = CGROUP / f"system.slice/{unit}"
        require(state.get("ControlGroup")==f"/system.slice/{unit}" and state.get("Transient")=="yes",
                "Manager control group is not the exact transient identity")
        invocation = state.get("InvocationID","")
        require(re.fullmatch(r"[0-9a-f]{32}",invocation) and invocation != "0"*32,
                "Worker invocation identity missing")
        fd = os.open(group, os.O_DIRECTORY | os.O_CLOEXEC | os.O_NOFOLLOW)
        try:
            info = os.fstat(fd)
            processes = {int(pid) for pid in self.cgroup_data(fd,"cgroup.procs").split()}
            pids = [int(path.read_text()) for path in paths]
            require(int(state.get("MainPID","0"))==pids[0] and set(pids)<=processes and self.populated(fd),
                    "Initial synthetic process evidence is not in the captured cgroup")
            bound = Bound(unit,invocation,group,fd,info.st_dev,info.st_ino,pids[0],pids[-1] if child else 0)
            self.bound[role] = bound
            note(self.marker(role,"bound.json"), {"unit":unit,"invocation":invocation,
                  "cgroup":str(group.relative_to(CGROUP)),"device":info.st_dev,"inode":info.st_ino,"pids":pids})
            return bound
        except BaseException:
            self.bound.pop(role,None)
            os.close(fd)
            raise

    def empty(self, bound):
        try:
            current = bound.group.stat()
        except FileNotFoundError:
            target = os.readlink(f"/proc/self/fd/{bound.fd}")
            if target == f"{bound.group} (deleted)":
                return "captured-cgroup-unlinked"
            return None
        require((current.st_dev,current.st_ino)==(bound.device,bound.inode),
                "Synthetic cgroup path was reused by another inode")
        try:
            return None if self.populated(bound.fd) else "same-cgroup-kernel-empty"
        except OSError as error:
            if error.errno in {errno.ENOENT, errno.ENODEV}:
                return None
            raise

    def drained(self, role):
        bound=self.bound[role]
        state=self.state(bound.unit)
        if state.get("ActiveState") not in {"inactive","failed",""} or self.pending(bound.unit):
            return None
        if state.get("LoadState") != "not-found":
            require(state.get("InvocationID") in {bound.invocation,"0"*32},
                    "Worker invocation was reused before drain")
        return self.empty(bound)

    def valid(self, role, receipt, completion, drain):
        if receipt is None:
            return False
        exact_job = (receipt["number"], receipt["path"], self.units[role], "done")
        require(self.manager.owner_name()==self.manager.owner and
                Path("/proc/sys/kernel/random/boot_id").read_text().strip()==self.boot, "System manager epoch changed")
        return (completion==exact_job and role in self.bound and not self.pending(self.units[role])
                and receipt["manager"]==self.manager.owner and drain in {
                    "captured-cgroup-unlinked", "same-cgroup-kernel-empty"
                })

    def run(self):
        operator = self.launch("operator")
        operator_job = self.wait_job("operator",operator)
        self.capture("operator")
        host = self.launch("host")
        host_job = self.wait_job("host",host)
        bound = self.capture("host",child=True)
        require(not self.valid("host",host,host_job,self.drained("host")),"Live host was admitted as drained")
        self.marker("host","release-main").touch(exist_ok=False)
        spin(lambda:self.state(bound.unit).get("MainPID")=="0")
        current = {int(pid) for pid in self.cgroup_data(bound.fd,"cgroup.procs").split()}
        require(bound.child_pid in current and bound.main_pid not in current and self.populated(bound.fd)
                and not self.valid("host",host,host_job,self.drained("host")),
                "Live descendant did not hold the synthetic launch")
        self.marker("host","release-child").touch(exist_ok=False)
        host_drain=spin(lambda:self.drained("host"))
        require(not self.valid("operator",operator,operator_job,self.drained("operator")),
                "Operator is still alive after host drain")
        self.marker("operator","release-main").touch(exist_ok=False)
        operator_drain=spin(lambda:self.drained("operator"))
        host_drain=spin(lambda:self.drained("host"))
        require(self.valid("host",host,host_job,host_drain) and
                self.valid("operator",operator,operator_job,operator_drain),
                "Accepted host and operator did not obtain a full positive fence")
        self.trace.append({"transition":"positive-fenced","host_drain":host_drain,"operator_drain":operator_drain,
                           "live_descendant_observed":True,"host_receipt":host,"operator_receipt":operator,
                           "host_completion":host_job,"operator_completion":operator_job,
                           "host_binding":json.loads(self.marker("host","bound.json").read_text()),
                           "operator_binding":json.loads(self.marker("operator","bound.json").read_text())})

        self.launch("gate",gate_worker=True)
        spin(lambda:self.marker("gate","main.pid").is_file())
        absent = self.launch("late", asynchronous=True, gate=self.units["gate"])
        unit = self.units["late"]
        spin(lambda:self.pending(unit))
        require(self.state(unit).get("MainPID")=="0" and not self.marker("late","main.pid").exists()
                and not self.valid("late",absent,None,None), "Queued late worker was not held before dispatch")
        self.trace.append({"transition":"late-held-before-worker", "job_pending":True, "worker_observed":False})
        self.marker("gate","release-main").touch(exist_ok=False)
        self.capture("late",child=True)
        self.marker("late","release-main").touch(exist_ok=False)
        self.marker("late","release-child").touch(exist_ok=False)
        late_drain=spin(lambda:self.drained("late"))
        require(not self.marker("late","accepted.json").exists()
                and not self.valid("late",absent,None,late_drain), "Ambiguous launch advanced to a positive fence")
        retained = self.marker("late","claim.json").read_bytes()
        try:
            self.reserve("late")
        except FileExistsError:
            pass
        else:
            raise RuntimeError("A second use of the claimed output was accepted")
        require(self.marker("late","claim.json").read_bytes()==retained,"Original one-use claim was changed")
        self.trace.append({"transition":"late-held-after-worker-drain","drain":late_drain,
                           "accepted_receipt":False,"duplicate_output_refused":True,
                           "worker_binding":json.loads(self.marker("late","bound.json").read_text())})
        return self.trace

    def cleanup(self):
        for role in ("late","host","operator","gate"):
            if role in self.issued:
                unit=self.units[role]
                self.systemctl("stop",unit,optional=True)
                state=self.state(unit)
                require(state.get("ActiveState") in {"inactive","failed",""} and not self.pending(unit),
                        "An owned synthetic system unit remains active")
            if role in self.bound:
                bound=self.bound[role]
                try:
                    require(self.empty(bound) is not None, "An owned synthetic cgroup remains populated")
                finally:
                    os.close(bound.fd)
        self.manager.close()


def alarm(_number, _frame):
    raise TimeoutError("Disposable job-to-cgroup fixture exceeded its time limit")


def main():
    require(os.geteuid()==0 and os.environ.get("GITHUB_ACTIONS")=="true"
            and os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted"
            and Path("/proc/1/comm").read_text().strip()=="systemd"
            and (CGROUP/"cgroup.controllers").is_file(),
            "Run only on an allocated disposable hosted GitHub runner with systemd PID 1 and cgroup v2")
    version=subprocess.check_output(["/usr/bin/systemctl","--version"],text=True,timeout=5).splitlines()[0]
    require(int(version.split()[1])>=255,"Require hosted systemd 255 or later")
    os.umask(0o077)
    root=Path("/run")/("pair-fence-ci-"+secrets.token_hex(8))
    root.mkdir(mode=0o700)
    shutil.copyfile(HERE/"worker.py",root/"worker.py")
    signal.signal(signal.SIGALRM,alarm)
    signal.alarm(85)
    fixture=Fixture(root)
    try:
        trace=fixture.run()
    finally:
        signal.alarm(15)
        fixture.cleanup()
        signal.alarm(0)
        shutil.rmtree(root)
    print(json.dumps({"systemd":version,"observations":trace},indent=2))


if __name__=="__main__":
    main()
