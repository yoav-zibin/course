"""Hosted disposable two-lane extension of the accepted cross-manager pipe fixture."""

from hashlib import sha256
import importlib.util
import json
import os
from pathlib import Path
import pwd
import secrets
import shutil
import signal
import subprocess
import sys


HERE = Path(__file__).resolve().parent
INHERITED = {
    "fixture.py": "ccfea402ce54a26c94136248ca46a2ae34871d593bde06127d85d26666a9897d",
    "endpoint.py": "23419d0744ac664e2e077a69579b6390009115e64f8d8422bd127b4c7e9fc34b",
    "stock_framing.py": "322445a2a21aa33a1ed202e62a93fbcdcb6d33d8897d5452534a6d5bf9362351",
}
ROLES = ("host", "operator")
DRAINED = {"captured-cgroup-unlinked", "same-cgroup-kernel-empty"}


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def no_overlap(lanes):
    streams = [tuple(stream) for lane in lanes for stream in lane["streams"].values()]
    groups = [(role["binding"]["device"], role["binding"]["inode"])
              for lane in lanes for role in lane["roles"].values()]
    units = [role["binding"]["unit"] for lane in lanes for role in lane["roles"].values()]
    namespaces = [lane["host_network_inode"] for lane in lanes]
    require(len(set(streams)) == len(streams) and len(set(groups)) == len(groups)
            and len(set(units)) == len(units) and len(set(namespaces)) == len(namespaces),
            "Two admitted lanes share a stream, cgroup, unit or isolated host network")


def verified_pair_release(lanes, failed_second, final_fence, clear):
    require(len(lanes) == (1 if failed_second else 2), "Exact lane census differs")
    no_overlap(lanes)
    require(all(set(lane["drains"]) == set(ROLES) and all(drain in DRAINED for drain in lane["drains"].values())
                and lane["reply"] and lane["eof"] for lane in lanes), "An accepted role lacks receipt or drain")
    if failed_second:
        require(failed_second["completion"][-1] == "failed" and not failed_second["operator_attempted"],
                "Second attempt does not have a typed manager rejection")
    require(final_fence(), "An exact role can still start or has not drained")
    clear()


def fresh_lane(stock, account):
    root = Path("/run") / ("pair-pipe-ci-" + secrets.token_hex(8))
    root.mkdir()
    os.chmod(root, 0o755)
    output = root / "evidence"
    output.mkdir()
    os.chown(output, account.pw_uid, account.pw_gid)
    for name in ("endpoint.py", "stock_framing.py"):
        shutil.copyfile(stock.HERE / name, root / name)
        os.chmod(root / name, 0o444)
    names = {role: f"{root.name}-{role}.service" for role in ROLES}
    for role, unit in names.items():
        require(stock.properties(account, role, unit).get("LoadState") == "not-found", "Lane identity was used")
    return root, output, names


def admit_lane(stock, fence, account, user_owner, layout):
    root, output, names = layout
    pipes = (*os.pipe2(os.O_CLOEXEC), *os.pipe2(os.O_CLOEXEC))
    request, reply = ([os.fstat(fd).st_dev, os.fstat(fd).st_ino] for fd in (pipes[0], pipes[2]))
    require(request != reply, "Lane reuses its request pipe as a reply")
    dispatcher = os.fork()
    if dispatcher == 0:
        try:
            stock.dispatch(fence.dbus, fence, root, account, names, pipes, user_owner)
        except BaseException:
            os._exit(1)
    for fd in pipes:
        os.close(fd)

    def ready():
        exited = os.waitid(os.P_PID, dispatcher, os.WEXITED | os.WNOHANG | os.WNOWAIT)
        require(exited is None, "Lane dispatcher exited before its role receipts")
        return all((root / name).is_file() and (root / name).stat().st_size for name in (
            "dispatch-complete.json", "host-job.json", "evidence/operator-job.json",
            "evidence/operator-open.json", "evidence/host-open.json"))

    fence.spin(ready)
    bound, proofs = {}, {}
    for role, stdin, stdout, job in (("host", request, reply, root / "host-job.json"),
                                    ("operator", reply, request, output / "operator-job.json")):
        seen = json.loads((output / f"{role}-open.json").read_text())
        proof = json.loads(job.read_text())
        accepted = proof["accepted"]
        require(accepted["unit"] == names[role] and proof["job_removed"] ==
                [accepted["number"], accepted["path"], accepted["unit"], "done"]
                and seen["io"] == {"stdin": stdin, "stdout": stdout}, "Crossed endpoint or unexpected job receipt")
        item = bound[role] = stock.capture(fence, account, role, names[role], seen)
        proof["binding"] = {"unit": item.unit, "invocation": item.invocation, "device": item.device,
                            "inode": item.inode, "pid": item.main_pid, "cgroup": str(item.group.relative_to(fence.CGROUP))}
        proofs[role] = proof
    stock.verify_epochs(fence.dbus, account, proofs)
    host_net = Path(f"/proc/{bound['host'].main_pid}/ns/net").stat().st_ino
    require(host_net != Path("/proc/self/ns/net").stat().st_ino, "Host joined the controller network")
    evidence = {"streams": {"request": request, "reply": reply}, "roles": proofs, "host_network_inode": host_net}
    return evidence, bound, dispatcher


def failed_host_start(stock, fence, account, layout):
    root, output, names = layout
    request_r, request_w = os.pipe2(os.O_CLOEXEC)
    reply_r, reply_w = os.pipe2(os.O_CLOEXEC)
    try:
        # A real Type=exec job fails on an exact absent synthetic executable.
        missing = root / "nonexistent-inert-endpoint"
        require(not missing.exists(), "Expected absent synthetic executable")
        manager, accepted = stock.manager_start(fence.dbus, names["host"], (str(missing),),
                                                (request_r, reply_w), account.pw_uid)
        expected = (accepted["number"], accepted["path"], names["host"], "failed")

        def completion():
            manager.pump()
            return expected if expected in manager.completed else None

        try:
            fence.spin(completion)
            require(manager.owner_name() == accepted["manager"], "Manager changed around failed second start")
        finally:
            manager.close()
    finally:
        for fd in (request_r, request_w, reply_r, reply_w):
            os.close(fd)
    require(not any(output.iterdir()), "Failed second lane wrote endpoint output")
    return {"accepted": accepted, "completion": list(expected), "operator_attempted": False}


def failed_fenced(stock, account, layout):
    names = layout[2]
    for role, unit in names.items():
        state = stock.properties(account, role, unit)
        jobs = stock.status(account, role, "list-jobs", "--no-legend", "--plain")
        if (state.get("ActiveState") not in ("inactive", "failed") or state.get("MainPID") not in ("0", None)
                or any(unit in line.split()[1:2] for line in jobs.splitlines())):
            return False
        if role == "operator" and state.get("LoadState") != "not-found":
            return False
        if role == "host":
            group = Path("/sys/fs/cgroup/system.slice") / unit
            try:
                events = dict(line.split() for line in (group / "cgroup.events").read_text().splitlines())
            except FileNotFoundError:
                if group.exists():
                    return False
            else:
                if events.get("populated") != "0":
                    return False
    return True


def run_case(stock, fence, lease_code, account, user_owner, fail_second):
    lease_root = Path("/run") / ("pair-lease-fixture-" + secrets.token_hex(8))
    lease_root.mkdir()
    script = lease_root / "fixture.py"
    shutil.copyfile(HERE / "../fdstore_fixture.py", script)
    driver = lease_code.Driver(lease_root, script)
    driver.prepare()
    lease, anchor = driver.lease("full")
    require(driver.acknowledged("full", lease), "Both exact synthetic locks not installed")
    stock.observe(driver, lease, anchor, "acknowledged", "blocked")
    layouts, admitted = [], []
    first = fresh_lane(stock, account)
    layouts.append(first)
    admitted.append(admit_lane(stock, fence, account, user_owner, first))
    second = fresh_lane(stock, account)
    layouts.append(second)
    failed = None
    if fail_second:
        failed = failed_host_start(stock, fence, account, second)
        fence.spin(lambda: failed_fenced(stock, account, second))
        stock.observe(driver, lease, anchor, "failed-second-first-still-held", "blocked")
    else:
        admitted.append(admit_lane(stock, fence, account, user_owner, second))
    lanes = [lane for lane, _, _ in admitted]
    no_overlap(lanes)
    reader = object.__new__(fence.Fixture)
    require(all(reader.populated(item.fd) for _, bound, _ in admitted for item in bound.values()),
            "A previously admitted role ended before the loss checkpoint")
    for _, _, dispatcher in admitted:
        os.kill(dispatcher, signal.SIGKILL)
        _, death = os.waitpid(dispatcher, 0)
        require(os.WIFSIGNALED(death) and os.WTERMSIG(death) == signal.SIGKILL, "Dispatcher loss not witnessed")
    driver.kill_lease(lease, anchor)
    stock.observe(driver, lease, anchor, "dispatcher-and-guardian-dead", "blocked")
    require(all(reader.populated(item.fd) for _, bound, _ in admitted for item in bound.values()),
            "An admitted role disappeared before releasing its lane")
    accepted_layouts = layouts[:len(admitted)]
    for index, ((root, output, names), (lane, bound, _)) in enumerate(zip(accepted_layouts, admitted, strict=True)):
        (root / "release").touch(exist_ok=False)
        reply = output / "operator-reply.json"
        eof = output / "host-eof.json"
        fence.spin(lambda: all(path.is_file() and path.stat().st_size for path in (reply, eof)), seconds=14)
        lane["reply"] = json.loads(reply.read_text()) == {"reply": True}
        lane["eof"] = json.loads(eof.read_text()) == {"eof": True}
        lane["drains"] = {role: fence.spin(lambda: stock.drained(fence, account, role, names[role], bound[role]))
                          for role in ROLES}
        require(all(reader.populated(item.fd) for _, waiting, _ in admitted[index + 1:]
                    for item in waiting.values()), "Other lane did not remain isolated and live during first drain")
        stock.observe(driver, lease, anchor, "one-lane-drained", "blocked")
        stock.verify_epochs(fence.dbus, account, lane["roles"])
    stock.observe(driver, lease, anchor, "all-attempts-fenced-before-cleanup", "blocked")

    def final_fence():
        return (all(stock.drained(fence, account, role, item.unit, item) in DRAINED
                    for _, bound, _ in admitted for role, item in bound.items())
                and (not failed or failed_fenced(stock, account, second)))

    host = admitted[0][1]["host"]
    driver.host_groups[host.unit] = "/" + str(host.group.relative_to(fence.CGROUP))
    verified_pair_release(lanes, failed, final_fence, lambda: driver.cleanup_store(lease, host.unit))
    stock.observe(driver, lease, anchor, "explicit-cleanup-released-both", "acquired")
    driver.cleanup()
    for _, bound, _ in admitted:
        for item in bound.values():
            os.close(item.fd)
    for root, _, _ in layouts:
        shutil.rmtree(root)
    shutil.rmtree(lease_root)
    return {"lanes": lanes, "failed_second": failed, "locks": driver.evidence}


def main():
    require(os.geteuid() == 0 and len(sys.argv) == 1 and os.environ.get("GITHUB_ACTIONS") == "true"
            and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
            and Path("/proc/1/comm").read_text().strip() == "systemd", "Disposable hosted PID 1 only")
    account = pwd.getpwuid(int(os.environ["SUDO_UID"]))
    require(account.pw_uid > 0, "Expected unprivileged hosted operator")
    version = subprocess.check_output(["/usr/bin/systemctl", "--version"], text=True, timeout=5).splitlines()[0]
    require(int(version.split()[1]) == 255, "Expected hosted systemd 255")
    for name, wanted in INHERITED.items():
        require(sha256((HERE / name).read_bytes()).hexdigest() == wanted, "Exact cross-manager fixture differs")
    spec = importlib.util.spec_from_file_location("stock_cross_pipe", HERE / "fixture.py")
    stock = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(stock)
    for name, wanted in stock.DEPENDENCIES.items():
        require(sha256((HERE / name).read_bytes()).hexdigest() == wanted, "Exact inherited fence dependency differs")
    fence = stock.load("paired_real_fence", HERE / "../real-fence/fixture.py")
    lease_code = stock.load("paired_cross_pipe_lease", HERE / "../fdstore_fixture.py")
    os.umask(0o077)
    subprocess.run(["/usr/bin/systemctl", "--system", "start", f"user@{account.pw_uid}.service"],
                   check=True, timeout=12)
    fence.spin(lambda: (Path(f"/run/user/{account.pw_uid}") / "bus").is_socket())
    user_owner = fence.spin(lambda: stock.user_bus_owner(account), seconds=9)
    print(json.dumps({"systemd": version, "runner_uid": account.pw_uid,
                      "paired": run_case(stock, fence, lease_code, account, user_owner, False),
                      "failed_second": run_case(stock, fence, lease_code, account, user_owner, True)}, indent=2))


if __name__ == "__main__":
    main()
