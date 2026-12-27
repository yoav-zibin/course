"""Fixed-purpose managed inert join. No browser, supplied command or caller parameters."""

from hashlib import sha256
import importlib.util
import json
import os
from pathlib import Path
import pwd
import signal
import stat
import sys

INSTALLED = Path("/usr/local/lib/buildplay/paired-review-joined")
MANAGED = Path("/usr/local/lib/buildplay/paired-review-smoke")
COLLECTOR = "buildplay-paired-review-joined.service"
STATE = Path("/var/lib/buildplay-paired-review-joined")
LANE_ROOTS = (Path("/run/pair-pipe-ci-a580b9a0604376cd"),
              Path("/run/pair-pipe-ci-a580b9a0604376ce"))
OLD_RESULT = Path("/var/lib/buildplay-paired-review-smoke/reservation/result.json")
OLD_RESULT_SHA = "5092065db8aa5e0ca72f8cabc638473691152108df714b28ac7560cc2ccdb193"
SMOKE_SHA = "31f4cd2c137e66a70c0af8f88891ecc9fb33eed4d51172ead983b335a00c0c60"
BUNDLE = {
    "fixture.py": "ccfea402ce54a26c94136248ca46a2ae34871d593bde06127d85d26666a9897d",
    "paired_fixture.py": "acf2c14c74b6c2f29ae230139c741f37058225042ea90aac76e28a31d8114e57",
    "endpoint.py": "23419d0744ac664e2e077a69579b6390009115e64f8d8422bd127b4c7e9fc34b",
    "stock_framing.py": "322445a2a21aa33a1ed202e62a93fbcdcb6d33d8897d5452534a6d5bf9362351",
}


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def root_bytes(path):
    for parent in path.parents:
        info = parent.lstat()
        require(stat.S_ISDIR(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o022,
                "Untrusted installed parent")
    fd = os.open(path, os.O_RDONLY | os.O_CLOEXEC | os.O_NOFOLLOW)
    with os.fdopen(fd, "rb") as source:
        info = os.fstat(source.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
                and not info.st_mode & 0o022 and info.st_size <= 32_768, "Untrusted installed file")
        return source.read(32_769)


def load_pinned(name, path, expected):
    raw = root_bytes(path)
    require(sha256(raw).hexdigest() == expected, "Managed source digest drift")
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    # Execute the checked bytes, not a second open of the named source.
    exec(compile(raw, str(path), "exec"), module.__dict__)
    return module


def coordinate(adapter):
    """Order the fixed two-lane proof. Failure leaves prior evidence and the lease."""
    adapter.acquire()
    first = adapter.admit(0)
    adapter.check_held()
    second = adapter.admit(1)
    adapter.check_overlap(first, second)
    adapter.check_held()
    adapter.kill_dispatchers(first, second)
    adapter.kill_guardian()
    adapter.check_held()
    adapter.check_populated(first)
    adapter.check_populated(second)
    adapter.drain(first)
    adapter.check_populated(second)
    adapter.check_held()
    adapter.drain(second)
    adapter.check_held()
    adapter.finish(first, second)


class Joined:
    def __init__(self, smoke, lease, fence, stock, pair):
        self.smoke, self.lease, self.fence, self.stock, self.pair = smoke, lease, fence, stock, pair
        self.config = smoke.settings()
        self.lease.LEASE, self.lease.ANCHOR = smoke.LEASE, smoke.ANCHOR
        self.manager = lease.Manager()
        self.account = pwd.getpwnam(self.config["username"])
        own = self.manager.properties(COLLECTOR, ("MainPID", "ControlGroup"))
        require(own["MainPID"] == str(os.getpid()) and own["ControlGroup"] == "/system.slice/" + COLLECTOR
                and Path("/proc/self/cgroup").read_text().strip() == "0::" + own["ControlGroup"],
                "Execution must be inside the exact joined collector unit")
        self.manager_epoch = fence.dbus.Manager([smoke.LEASE, smoke.ANCHOR])
        require(sha256(root_bytes(OLD_RESULT)).hexdigest() == OLD_RESULT_SHA,
                "Prior managed synthetic release proof differs")
        require(STATE.lstat().st_uid == 0 and stat.S_IMODE(STATE.lstat().st_mode) == 0o700,
                "Joined durable state root is not protected")
        self.journal = STATE / "reservation"
        self.journal.mkdir(mode=0o700)
        self.note("identity", {"boot": self.config["boot_id"], "uid": self.config["uid"],
                               "lanes": [str(root) for root in LANE_ROOTS]})
        for root in LANE_ROOTS:
            state = root.lstat()
            require(stat.S_ISDIR(state.st_mode) and state.st_uid == 0
                    and stat.S_IMODE(state.st_mode) == 0o711 and not any(root.iterdir()),
                    "Fixed lane runtime directory is not unused and protected")
        self.user_owner = fence.spin(lambda: stock.user_bus_owner(self.account), seconds=9)
        self.check_epoch()
        self.milestone = 0

    def note(self, label, payload):
        self.fence.note(self.journal / f"{label}.json", payload)

    def check_epoch(self):
        require(self.manager_epoch.owner_name() == self.manager_epoch.owner
                and Path("/proc/sys/kernel/random/boot_id").read_text().strip() == self.config["boot_id"],
                "PID 1 or boot continuity changed")

    def acquire(self):
        for unit in (self.smoke.ANCHOR, self.smoke.LEASE):
            state = self.manager.properties(unit, ("ActiveState", "UnitFileState", "MainPID"))
            require(state == {"ActiveState": "inactive", "UnitFileState": "static", "MainPID": "0"},
                    "An existing guardian or anchor is occupied")
        require(self.manager.properties(self.smoke.LEASE, ("NFileDescriptorStore",)) ==
                {"NFileDescriptorStore": "0"}, "Previous managed lease retained descriptors")
        jobs = self.manager.read("systemctl", "list-jobs", "--plain", "--no-legend")
        require(not any(unit in jobs for unit in (self.smoke.ANCHOR, self.smoke.LEASE)),
                "Guardian or anchor has a pending job")
        self.smoke.stock_user_challenge(self.config, False, self.journal, "before", self.fence)
        self.manager.read("systemctl", "start", self.smoke.ANCHOR)
        self.anchor = self.manager.verify_anchor()
        self.manager.read("systemctl", "start", self.smoke.LEASE)
        self.check_held()

    def check_held(self):
        self.check_epoch()
        expected = {name: self.lease.Inode(os.major(row["device"]), os.minor(row["device"]), row["inode"])
                    for name, row in self.config["locks"].items()}
        require(self.manager.verify_anchor() == self.anchor and self.manager.stored() == expected,
                "Anchor or exact stock descriptor store changed")
        self.milestone += 1
        self.smoke.stock_user_challenge(self.config, True, self.journal, f"held-{self.milestone}", self.fence)

    def admit(self, index):
        root = LANE_ROOTS[index]
        output = root / "evidence"
        output.mkdir()
        os.chown(output, self.account.pw_uid, self.account.pw_gid)
        for name in ("endpoint.py", "stock_framing.py"):
            target = root / name
            raw = root_bytes(INSTALLED / name)
            require(sha256(raw).hexdigest() == BUNDLE[name], "Inert endpoint or framing bytes differ")
            with target.open("xb") as stream:
                stream.write(raw)
            target.chmod(0o444)
        names = {role: f"{root.name}-{role}.service" for role in self.pair.ROLES}
        for role, unit in names.items():
            state = self.stock.properties(self.account, role, unit)
            pending = self.stock.status(self.account, role, "list-jobs", "--plain", "--no-legend")
            require(state.get("LoadState") == "not-found" and
                    not any(unit in row.split()[1:2] for row in pending.splitlines()), "Lane has prior job or unit")
        self.note(f"lane-{index}-intent", {"units": names, "user_manager": self.user_owner})
        evidence, binding, dispatcher = self.pair.admit_lane(
            self.stock, self.fence, self.account, self.user_owner, (root, output, names))
        self.note(f"lane-{index}-accepted", evidence)
        return index, evidence, binding, dispatcher

    def check_overlap(self, first, second):
        self.pair.no_overlap([first[1], second[1]])

    def kill_dispatchers(self, *lanes):
        for _, _, _, dispatcher in lanes:
            os.kill(dispatcher, signal.SIGKILL)
            _, result = os.waitpid(dispatcher, 0)
            require(os.WIFSIGNALED(result) and os.WTERMSIG(result) == signal.SIGKILL,
                    "Synthetic dispatcher loss was not witnessed")

    def kill_guardian(self):
        self.manager.read("systemctl", "kill", "--kill-whom=main", "--signal=SIGKILL", self.smoke.LEASE)
        keys = ("ActiveState", "MainPID", "ExecMainStatus")
        self.fence.spin(lambda: self.manager.properties(self.smoke.LEASE, keys) ==
                        {"ActiveState": "failed", "MainPID": "0", "ExecMainStatus": "9"})
        self.manager.read("systemctl", "reset-failed", self.smoke.LEASE)

    def check_populated(self, lane):
        reader = object.__new__(self.fence.Fixture)
        require(all(reader.populated(item.fd) for item in lane[2].values()), "Lane ceased to be physically live")

    def drain(self, lane):
        index, evidence, binding, _ = lane
        root = LANE_ROOTS[index]
        (root / "release").touch(exist_ok=False)
        reply = root / "evidence/operator-reply.json"
        eof = root / "evidence/host-eof.json"
        self.fence.spin(lambda: all(p.is_file() and p.stat().st_size for p in (reply, eof)), seconds=14)
        evidence["reply"] = json.loads(reply.read_bytes()) == {"reply": True}
        evidence["eof"] = json.loads(eof.read_bytes()) == {"eof": True}
        evidence["drains"] = {
            role: self.fence.spin(lambda: self.stock.drained(self.fence, self.account, role, item.unit, item))
            for role, item in binding.items()
        }
        self.stock.verify_epochs(self.fence.dbus, self.account, evidence["roles"])
        self.note(f"lane-{index}-drained", evidence)

    def finish(self, first, second):
        def fenced():
            self.check_held()
            for lane in (first, second):
                self.stock.verify_epochs(self.fence.dbus, self.account, lane[1]["roles"])
            jobs = self.manager.read("systemctl", "list-jobs", "--plain", "--no-legend")
            return (self.manager.properties(self.smoke.LEASE, ("ActiveState", "MainPID")) ==
                    {"ActiveState": "inactive", "MainPID": "0"}
                    and not any(unit in jobs for unit in (self.smoke.LEASE, self.smoke.ANCHOR))
                    and all(self.stock.drained(self.fence, self.account, role, item.unit, item) in self.pair.DRAINED
                            for lane in (first, second) for role, item in lane[2].items()))

        def cleanup():
            self.note("cleanup-authority", {"manager": self.manager_epoch.owner, "anchor": self.anchor,
                                            "lanes": [first[1]["drains"], second[1]["drains"]]})
            self.manager.read("systemctl", "clean", "--what=fdstore", self.smoke.LEASE)

        self.pair.verified_pair_release([first[1], second[1]], None, fenced, cleanup)
        require(self.manager.properties(self.smoke.LEASE, ("NFileDescriptorStore",)) ==
                {"NFileDescriptorStore": "0"} and self.manager.verify_anchor() == self.anchor,
                "Explicit cleanup did not leave zero store and exact anchor")
        self.smoke.stock_user_challenge(self.config, False, self.journal, "released", self.fence)
        self.manager.read("systemctl", "stop", self.smoke.ANCHOR)
        for lane in (first, second):
            for item in lane[2].values():
                os.close(item.fd)
        self.note("result", {"decision": "released", "mode": "managed-inert-joined", "lanes": 2})


def main():
    require(os.geteuid() == 0 and len(sys.argv) == 1 and Path(__file__).resolve() == INSTALLED / "joined_collector.py"
            and Path("/proc/1/comm").read_text().strip() == "systemd", "Only exact installed inert collector may run")
    os.umask(0o077)
    smoke = load_pinned("joined_existing_smoke", MANAGED / "smoke.py", SMOKE_SHA)
    config = smoke.settings()
    lease = load_pinned("joined_existing_lease", MANAGED / "lease_base.py", config["sources"]["lease_base.py"])
    fence = load_pinned("joined_existing_fence", MANAGED / "fence.py", config["sources"]["fence.py"])
    stock = load_pinned("joined_pipe_stock", INSTALLED / "fixture.py", BUNDLE["fixture.py"])
    pair = load_pinned("joined_pipe_pair", INSTALLED / "paired_fixture.py", BUNDLE["paired_fixture.py"])
    coordinate(Joined(smoke, lease, fence, stock, pair))
    print(json.dumps({"decision": "released", "mode": "managed-inert-joined", "lanes": 2}))


if __name__ == "__main__":
    main()
