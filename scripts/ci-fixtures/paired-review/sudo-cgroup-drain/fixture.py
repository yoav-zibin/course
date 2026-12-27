"""Private draft. Run only in the existing disposable hosted synthetic job."""

from hashlib import sha256
import json
import os
from pathlib import Path
import pwd
import secrets
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent


def read_record(path):
    if not path.exists():
        return None
    with path.open("rb") as stream:
        raw = stream.read(1025)
    if len(raw) > 1024:
        raise RuntimeError("Synthetic evidence size exceeded")
    return json.loads(raw)


def member(pid, cgroup):
    try:
        return Path(f"/proc/{pid}/cgroup").read_text().strip() == "0::" + cgroup
    except FileNotFoundError:
        return False


def exercise(pipe, fence, driver, account, root, case, lease, anchor):
    fixture = root / case
    fixture.mkdir(mode=0o755)
    fixture.chmod(0o755)
    evidence = fixture / "evidence"
    evidence.mkdir(mode=0o700)
    os.chown(evidence, account.pw_uid, account.pw_gid)
    program = fixture / "endpoint.py"
    shutil.copyfile(HERE / "endpoint.py", program)
    program.chmod(0o444)
    unit = f"{root.name}-{case}.service"
    pipe.require(pipe.properties(account, "operator", unit)["LoadState"] == "not-found", "Synthetic unit already exists")
    owner = pipe.user_bus_owner(account)
    pipe.require(owner is not None, "Synthetic manager unavailable")
    driver.observe(case + "-before-start", "full", lease, "blocked", anchor=anchor)
    monitor = subprocess.Popen(
        ("/usr/bin/systemd-run", "--user", "--quiet", "--wait", f"--unit={unit}", "--slice=app.slice",
         "--property=Type=exec", "--property=ExitType=cgroup", "--property=KillMode=control-group",
         "--property=SendSIGKILL=yes", "--property=Restart=no", "--property=RuntimeMaxSec=10s",
         "--property=TimeoutStopSec=3s", "/usr/bin/python3", "-IB", str(program), case),
        env=pipe.user_env(account), user=account.pw_uid, group=account.pw_gid, extra_groups=[],
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    observed = fence.spin(lambda: read_record(evidence / "ordinary.json"), seconds=3)
    bound = pipe.capture(fence, account, "operator", unit, observed)
    try:
        group = "/" + str(bound.group.relative_to(fence.CGROUP))
        child = fence.spin(lambda: read_record(fixture / "child.json"), seconds=3)
        pid = child["pid"]
        pipe.require(observed["invocation"] == bound.invocation == child["invocation"]
                     and monitor.poll() is None and type(pid) is int and pid > 1
                     and pid == child["sid"] and child["uid"] == 0 and child["ignores_term"] is True
                     and Path(f"/proc/{pid}").stat().st_uid == 0 and member(pid, group)
                     and os.getsid(pid) == pid, "Elevated separate session did not stay in the named cgroup")
        reader = object.__new__(fence.Fixture)
        pipe.require(reader.populated(bound.fd), "Cgroup was never populated")
        if case == "good":
            (fixture / "release-good").touch(exist_ok=False)
        else:
            expired = fence.spin(lambda: read_record(evidence / "wrapper-expired.json"), seconds=7)
            pipe.require(expired == {"invocation": bound.invocation, "timeout": True}
                         and member(pid, group) and reader.populated(bound.fd),
                         "No retained elevated child at wrapper timeout")
            driver.observe("timeout-still-populated", "full", lease, "blocked", anchor=anchor)
        drain = fence.spin(lambda: pipe.drained(fence, account, "operator", unit, bound), seconds=19)
        status = monitor.wait(timeout=4)
        pid_absent = not Path(f"/proc/{pid}").exists()
        backstop = (fixture / "natural-backstop.json").exists()
        try:
            terminal_owner = pipe.user_bus_owner(account)
        except (OSError, RuntimeError, subprocess.SubprocessError):
            terminal_owner = None
        manager_identity = ("same" if terminal_owner == owner else
                            "unavailable" if terminal_owner is None else "changed")
        print(json.dumps({"phase": "sudo-drain-terminal-observation", "case": case, "terminal_status": status,
                          "expected_terminal": "zero" if case == "good" else "nonzero",
                          "recorded_pid_absent": pid_absent, "natural_backstop": backstop,
                          "manager_identity": manager_identity, "kernel_drain": drain},
                         sort_keys=True), file=sys.stderr, flush=True)
        pipe.require((status == 0) == (case == "good") and pid_absent and not backstop
                     and manager_identity == "same", "Terminal wait, child death or epoch differs")
        driver.observe(case + "-drained", "full", lease, "blocked", anchor=anchor)
        return {"scenario": case, "owned_invocation": True, "separate_session_same_cgroup": True,
                "terminal": "normal" if case == "good" else "timeout",
                "drain": drain, "run_starts": 1}
    finally:
        os.close(bound.fd)


def main():
    if (os.geteuid() != 0 or len(sys.argv) != 1 or os.environ.get("GITHUB_ACTIONS") != "true"
            or os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted"
            or Path("/proc/1/comm").read_text().strip() != "systemd"):
        raise SystemExit("Disposable hosted systemd fixture only")
    account = pwd.getpwuid(int(os.environ["SUDO_UID"]))
    if account.pw_uid == 0:
        raise SystemExit("Expected ordinary hosted account")
    version = subprocess.check_output(("/usr/bin/systemctl", "--version"), text=True, timeout=4).splitlines()[0]
    if version.split()[1] != "255":
        raise SystemExit("Expected hosted systemd 255")
    # Latches are the existing source proofs from the branch-only synthetic CI job.
    pipe_path = HERE.parent / "cross-manager-pipe/fixture.py"
    available = {
        pipe_path: "ccfea402ce54a26c94136248ca46a2ae34871d593bde06127d85d26666a9897d",
        HERE.parent / "real-fence/fixture.py": "e1d08d0a2a3e351f29e8009ec77d68913d9ef07fb0f6b1b85e9a48ea4f909dd2",
        HERE.parent / "fdstore_fixture.py": "8d5534a42dc1040f035f5754aa80c72d26b08fbaaa2a38407da9bef51279cae2",
        HERE.parent / "real-fence/dbus_job.py": "9394f31ef3517cb1613c70aa286263ceb9ca3a556ef544337f5121f56dde2614",
    }
    if any(sha256(path.read_bytes()).hexdigest() != digest for path, digest in available.items()):
        raise SystemExit("Exact hosted fixture imports differ")
    # No protected paths, projects, credentials or production locks are read.
    import importlib.util
    spec = importlib.util.spec_from_file_location("drain_cross_manager_fixture", pipe_path)
    pipe = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(pipe)
    fence = pipe.load("drain_real_fence", HERE.parent / "real-fence/fixture.py")
    lease_code = pipe.load("drain_lease", HERE.parent / "fdstore_fixture.py")
    os.umask(0o077)
    subprocess.run(("/usr/bin/systemctl", "--system", "start", f"user@{account.pw_uid}.service"),
                   check=True, timeout=10, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    fence.spin(lambda: pipe.user_bus_owner(account), seconds=8)
    root = Path("/run") / ("sudo-drain-ci-" + secrets.token_hex(8))
    root.mkdir(mode=0o755)
    root.chmod(0o755)
    lease_dir = Path("/run") / ("pair-lease-fixture-" + secrets.token_hex(8))
    lease_dir.mkdir(mode=0o700)
    lease_worker = lease_dir / "fixture.py"
    shutil.copyfile(HERE.parent / "fdstore_fixture.py", lease_worker)
    driver = lease_code.Driver(lease_dir, lease_worker)
    driver.prepare()
    lease, anchor = driver.lease("full")
    pipe.require(driver.acknowledged("full", lease), "Expected original synthetic locks")
    driver.kill_lease(lease, anchor)
    driver.observe("guard-retained", "full", lease, "blocked", anchor=anchor)
    # Timeout is the final case. Failure leaves the FD store untouched on the disposable host.
    results = [exercise(pipe, fence, driver, account, root, case, lease, anchor) for case in ("good", "timeout")]
    pipe.require(driver.show(lease, "MainPID") == "0" and driver.show(lease, "ActiveState") == "inactive",
                 "Synthetic lease is not safe to clean")
    driver.run("/usr/bin/systemctl", "--system", "clean", "--what=fdstore", lease)
    driver.observe("drain-proved-then-released", "full", lease, "acquired", anchor=anchor)
    states = [row["transition"] for row in driver.evidence]
    driver.cleanup()
    shutil.rmtree(root)
    shutil.rmtree(lease_dir)
    print(json.dumps({"results": results, "lock_progression": states, "starts_after_timeout": 0}), flush=True)


if __name__ == "__main__":
    main()
