"""Disposable hosted adapter for the exact joined collector phase sequence."""
from hashlib import sha256
import importlib.util
import json
import os
from pathlib import Path
import pwd
import secrets
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
STOCK = HERE.parent / "cross-manager-pipe"
COLLECTOR = HERE / "joined_collector.py"
COLLECTOR_SHA = "3757ba451bf384fccfffe39c1db2cccdc7db85650856e26f4aaecd656bb9258f"


def load(name, path, expected):
    raw = path.read_bytes()
    if sha256(raw).hexdigest() != expected:
        raise RuntimeError("Exact disposable integration input differs")
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    exec(compile(raw, str(path), "exec"), module.__dict__)
    return module


def main():
    if (os.geteuid() != 0 or len(sys.argv) != 1 or os.environ.get("GITHUB_ACTIONS") != "true"
            or os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted"
            or Path("/proc/1/comm").read_text().strip() != "systemd"):
        raise RuntimeError("Disposable hosted systemd only")
    account = pwd.getpwuid(int(os.environ["SUDO_UID"]))
    if account.pw_uid <= 0:
        raise RuntimeError("Disposable runner account must be unprivileged")
    version = subprocess.check_output(["/usr/bin/systemctl", "--version"], text=True, timeout=5).splitlines()[0]
    if int(version.split()[1]) != 255:
        raise RuntimeError("Expected hosted systemd 255")
    os.umask(0o077)
    joined = load("hosted_exact_joined_collector", COLLECTOR, COLLECTOR_SHA)
    stock = load("hosted_joined_stock_pipe", STOCK / "fixture.py", joined.BUNDLE["fixture.py"])
    pair = load("hosted_joined_paired_gate", STOCK / "paired_fixture.py", joined.BUNDLE["paired_fixture.py"])
    for name, expected in stock.DEPENDENCIES.items():
        if sha256((STOCK / name).read_bytes()).hexdigest() != expected:
            raise RuntimeError("Exact inherited D-Bus or lease dependency differs")
    fence = stock.load("hosted_joined_real_fence", STOCK / "../real-fence/fixture.py")
    lease = stock.load("hosted_joined_lease", STOCK / "../fdstore_fixture.py")
    subprocess.run(["/usr/bin/systemctl", "--system", "start", f"user@{account.pw_uid}.service"],
                   timeout=12, check=True)
    fence.spin(lambda: (Path(f"/run/user/{account.pw_uid}") / "bus").is_socket())
    user_owner = fence.spin(lambda: stock.user_bus_owner(account), seconds=9)
    root = Path("/run") / ("joined-collector-ci-" + secrets.token_hex(8))
    root.mkdir(mode=0o700)
    lane_roots = tuple(Path("/run") / ("pair-pipe-ci-" + secrets.token_hex(8)) for _ in range(2))
    if len(set(lane_roots)) != 2:
        raise RuntimeError("Hosted lane roots repeated")
    for lane in lane_roots:
        lane.mkdir()
        lane.chmod(0o711)
    bundle = root / "bundle"
    bundle.mkdir()
    for name in ("endpoint.py", "stock_framing.py"):
        data = (STOCK / name).read_bytes()
        if sha256(data).hexdigest() != joined.BUNDLE[name]:
            raise RuntimeError("Inert actor bytes differ")
        (bundle / name).write_bytes(data)
    lease_root = Path("/run") / ("pair-lease-fixture-" + secrets.token_hex(8))
    lease_root.mkdir()
    lease_script = lease_root / "fixture.py"
    shutil.copyfile(STOCK / "../fdstore_fixture.py", lease_script)
    driver = lease.Driver(lease_root, lease_script)
    driver.prepare()

    # Replace only physical locations and installed authority with disposable
    # holdings. The launch, accepted-role capture, drain and ordering stay exact.
    joined.INSTALLED, joined.LANE_ROOTS = bundle, lane_roots

    class HostedJoined(joined.Joined):
        def __init__(self):
            self.stock, self.fence, self.pair, self.account = stock, fence, pair, account
            self.user_owner, self.journal = user_owner, root

        def acquire(self):
            self.unit, self.anchor = driver.lease("full")
            if not driver.acknowledged("full", self.unit):
                raise RuntimeError("The hosted lease lacks its two exact descriptors")

        def check_held(self):
            stock.observe(driver, self.unit, self.anchor, "joined-checkpoint", "blocked")

        def kill_guardian(self):
            driver.kill_lease(self.unit, self.anchor)

        def finish(self, first, second):
            def fenced():
                return all(stock.drained(fence, account, role, item.unit, item) in pair.DRAINED
                           for lane in (first, second) for role, item in lane[2].items())

            host = first[2]["host"]
            driver.host_groups[host.unit] = "/" + str(host.group.relative_to(fence.CGROUP))
            pair.verified_pair_release([first[1], second[1]], None, fenced,
                                       lambda: driver.cleanup_store(self.unit, host.unit))
            stock.observe(driver, self.unit, self.anchor, "explicit-cleanup", "acquired")
            driver.cleanup()
            for lane in (first, second):
                for item in lane[2].values():
                    os.close(item.fd)
            self.report = {"lanes": [first[1], second[1]], "locks": driver.evidence}

    adapter = HostedJoined()
    joined.coordinate(adapter)
    print(json.dumps({"collector_sha256": COLLECTOR_SHA, "systemd": version,
                      "disposable_authority": True, **adapter.report}, sort_keys=True))
    for path in (*lane_roots, lease_root, root):
        shutil.rmtree(path)


if __name__ == "__main__":
    main()
