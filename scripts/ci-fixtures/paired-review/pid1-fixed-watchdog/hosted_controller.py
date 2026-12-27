"""Run the fixed positive test only on the existing disposable validation runner."""

from hashlib import sha256
import json
import os
from pathlib import Path
import pwd
import runpy
import secrets
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = Path("/run/buildplay-ci-fixed-drain")
UNIT = "buildplay-ci-fixed-drain.service"
UNIT_FILE = Path("/run/systemd/system") / UNIT
LEASE_SOURCE = HERE.parent / "fdstore_fixture.py"
LEASE_SHA = "8d5534a42dc1040f035f5754aa80c72d26b08fbaaa2a38407da9bef51279cae2"
SOURCES = {
    "buildplay-ci-fixed-drain.service": "9f551f9c2cb29b2ae78b8018a86a6475967757fa9eababefb0dae0cd5a654bb9",
    "worker.sh": "d41c36a2cfaa9df68fe82da4fa460f6784f81c0eda12a3b9f5af3e7ef3e5f597",
    "worker.py": "730ee48ac528776c3ee1bc13d84c452234497162d805037cb359ad76832ba79e",
    "observe.py": "2ef19f3f29d7ca954dfc7aa98770f538289f1707a7021a407047fedde7f352ed",
}


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def pin(path, expected):
    raw = path.read_bytes()
    require(path.resolve(strict=True) == path and sha256(raw).hexdigest() == expected, "Exact hosted input differs")
    return raw


def put_new(path, raw, mode):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_CLOEXEC | os.O_NOFOLLOW, mode)
    with os.fdopen(fd, "wb") as target:
        target.write(raw)


def unit_absent():
    observed = subprocess.run(("/usr/bin/systemctl", "--system", "show", "--no-pager",
                               "--property=LoadState", UNIT), text=True, capture_output=True, timeout=2,
                              env={"LC_ALL": "C", "PATH": "/usr/bin:/bin"}, check=False)
    return observed.returncode in (0, 1, 4) and observed.stdout.splitlines() == ["LoadState=not-found"]


def main():
    require(len(sys.argv) == 1 and os.geteuid() == 0 and os.environ.get("GITHUB_ACTIONS") == "true"
            and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
            and os.environ.get("GITHUB_REF") == "refs/heads/codex/paired-review-systemd-255"
            and Path("/proc/1/comm").read_text().strip() == "systemd", "Disposable isolated validation runner only")
    account = pwd.getpwuid(int(os.environ["SUDO_UID"]))
    require(account.pw_uid > 0 and account.pw_name == "runner", "Expected ordinary hosted runner account")
    version = subprocess.check_output(("/usr/bin/systemctl", "--version"), text=True, timeout=3).splitlines()[0]
    require(version.split()[1] == "255", "Expected hosted systemd 255")
    pinned = {name: pin(HERE / name, expected) for name, expected in SOURCES.items()}
    lease_source = pin(LEASE_SOURCE, LEASE_SHA)
    observe = runpy.run_path(str(HERE / "observe.py"))
    require(not ROOT.exists() and not ROOT.is_symlink() and not UNIT_FILE.exists() and not UNIT_FILE.is_symlink()
            and unit_absent(), "Synthetic service or paths already exist")

    os.umask(0o077)
    ROOT.mkdir(mode=0o700)
    (ROOT / "evidence").mkdir(mode=0o700)
    put_new(ROOT / "worker.py", pinned["worker.py"], 0o400)
    put_new(ROOT / "worker.sh", pinned["worker.sh"], 0o400)
    put_new(UNIT_FILE, pinned[UNIT], 0o644)
    lease_root = Path("/run") / ("pair-lease-fixture-" + secrets.token_hex(8))
    lease_root.mkdir(mode=0o700)
    lease_script = lease_root / "fixture.py"
    put_new(lease_script, lease_source, 0o400)
    driver = runpy.run_path(str(LEASE_SOURCE))["Driver"](lease_root, lease_script)
    driver.prepare()
    lease, anchor = driver.lease("full")
    require(driver.acknowledged("full", lease), "Both original disposable locks must be acknowledged")
    driver.kill_lease(lease, anchor)
    driver.observe("before-fixed-start", "full", lease, "blocked", anchor=anchor)
    observe["manager"]("daemon-reload")
    staged = observe["state"]()
    require(staged["LoadState"] == "loaded" and staged["ActiveState"] == "inactive"
            and staged["FragmentPath"] == str(UNIT_FILE), "Fixed unit load differs")
    observe["manager"]("start", UNIT)
    active = observe["state"]()
    result = observe["observe"](
        active["InvocationID"],
        lambda: driver.observe("checker-exited-grandchild-live", "full", lease, "blocked", anchor=anchor),
    )

    # The stock FD-store helper applies its independent terminal/cgroup check again.
    after = observe["state"]()
    require(after["InvocationID"] == active["InvocationID"] and after["Result"] == "timeout"
            and after["ActiveState"] == "failed", "Fixed worker postdrain authority differs")
    driver.observe("fixed-drained-before-cleanup", "full", lease, "blocked", anchor=anchor)
    require(all(row["store_count"] == 2 and row["anchor_active"] for row in driver.evidence),
            "Lease did not outlive the worker")
    driver.host_groups[UNIT] = observe["CGROUP"]
    driver.cleanup_store(lease, UNIT)
    driver.observe("released-after-fixed-drain", "full", lease, "acquired", anchor=anchor)
    release = driver.evidence[-1]
    require(release["store_count"] == 0 and release["anchor_active"], "Independent lock readmission missing")

    driver.cleanup()
    observe["manager"]("reset-failed", UNIT)
    UNIT_FILE.unlink()
    observe["manager"]("daemon-reload")
    require(unit_absent(), "Synthetic unit did not cleanly disappear")
    shutil.rmtree(lease_root)
    shutil.rmtree(ROOT)
    print(json.dumps({"result": result, "locks": driver.evidence}, sort_keys=True), flush=True)


if __name__ == "__main__":
    main()
