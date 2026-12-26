"""One disposable hosted system/user manager pipe and lease proof."""

import ctypes
from hashlib import sha256
import importlib.util
import json
import os
from pathlib import Path
import pwd
import re
import secrets
import shutil
import signal
import subprocess
import sys


HERE = Path(__file__).resolve().parent
DEPENDENCIES = {
    "../fdstore_fixture.py": "8d5534a42dc1040f035f5754aa80c72d26b08fbaaa2a38407da9bef51279cae2",
    "../real-fence/fixture.py": "e1d08d0a2a3e351f29e8009ec77d68913d9ef07fb0f6b1b85e9a48ea4f909dd2",
    "../real-fence/dbus_job.py": "9394f31ef3517cb1613c70aa286263ceb9ca3a556ef544337f5121f56dde2614",
}


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def manager_start(bus, unit, argv, descriptors, uid=None, expected_owner=None):
    manager = bus.Manager([unit])
    if expected_owner is not None and manager.owner != expected_owner:
        manager.close()
        raise RuntimeError("User manager stream changed after readiness admission")
    props = {"Type": ("s", "exec"), "Restart": ("s", "no"), "KillMode": ("s", "control-group"),
             "CollectMode": ("s", "inactive-or-failed"), "RuntimeMaxUSec": ("t", 45_000_000)}
    if uid is not None:
        props.update({"User": ("s", str(uid)), "PrivateNetwork": ("b", True),
                      "ProtectHome": ("s", "yes"), "ProtectControlGroups": ("b", True),
                      "NoNewPrivileges": ("b", True)})
    else:
        props["Slice"] = ("s", "app.slice")
    with manager.message(bus.SYSTEM, "StartTransientUnit") as message:
        bus.basic(message, "s", unit)
        bus.basic(message, "s", "fail")
        with bus.container(message, "a", "(sv)"):
            for name, (kind, value) in props.items():
                with bus.container(message, "r", "sv"):
                    bus.basic(message, "s", name)
                    with bus.container(message, "v", kind):
                        bus.basic(message, kind, value)
            require(len(descriptors) == 2, "Expected exact stdin and stdout")
            for name, fd in zip(("StandardInputFileDescriptor", "StandardOutputFileDescriptor"), descriptors, strict=True):
                with bus.container(message, "r", "sv"):
                    bus.basic(message, "s", name)
                    with bus.container(message, "v", "h"):
                        bus.checked(bus.append_basic(message, b"h", ctypes.byref(ctypes.c_int(fd))),
                                    "Append Unix descriptor")
            with bus.container(message, "r", "sv"):
                bus.basic(message, "s", "ExecStart")
                with bus.container(message, "v", "a(sasb)"):
                    with bus.container(message, "a", "(sasb)"):
                        with bus.container(message, "r", "sasb"):
                            bus.basic(message, "s", argv[0])
                            with bus.container(message, "a", "s"):
                                for arg in argv:
                                    bus.basic(message, "s", arg)
                            bus.basic(message, "b", False)
        with bus.container(message, "a", "(sa(sv))"):
            pass
        path = manager.reply(message, lambda reply: bus.get(reply, "o"), "StartTransientUnit", owner=manager.owner)
    match = bus.JOB.fullmatch(path)
    require(match is not None, "Missing accepted job path")
    accepted = {"number": int(match[1]), "path": path, "unit": unit, "manager": manager.owner}
    return manager, accepted


def completed(fence, manager, accepted):
    expected = (accepted["number"], accepted["path"], accepted["unit"], "done")
    def matching():
        manager.pump()
        return expected if expected in manager.completed else None
    fence.spin(matching)
    require(manager.owner_name() == accepted["manager"], "Manager epoch changed")
    return list(expected)


def endpoint_command(root, role):
    # -I excludes user site and startup hooks; -B prevents writes of bytecode.
    return ("/usr/bin/python3", "-IB", str(root / "endpoint.py"), role)


def user_env(account):
    runtime = f"/run/user/{account.pw_uid}"
    return {"PATH": "/usr/bin:/bin", "LC_ALL": "C", "XDG_RUNTIME_DIR": runtime,
            "DBUS_SESSION_BUS_ADDRESS": f"unix:path={runtime}/bus"}


def user_bus_owner(account):
    # The socket and the user manager are separate readiness events.
    env = user_env(account)
    command = ["/usr/bin/busctl", "--address=" + env["DBUS_SESSION_BUS_ADDRESS"],
               "--auto-start=no", "--timeout=1s", "call", "org.freedesktop.DBus",
               "/org/freedesktop/DBus", "org.freedesktop.DBus"]

    def query(method):
        result = subprocess.run([*command, method, "s", "org.freedesktop.systemd1"],
                                capture_output=True, text=True, env=env, timeout=2,
                                user=account.pw_uid, group=account.pw_gid, extra_groups=[])
        require(result.returncode == 0, f"User session bus readiness query failed at {method}")
        return result.stdout.strip()

    registered = query("NameHasOwner")
    require(registered in {"b true", "b false"}, "Malformed user manager readiness response")
    if registered == "b false":
        return None
    owner = re.fullmatch(r's "(:[0-9]+\.[0-9]+)"', query("GetNameOwner"))
    require(owner is not None, "User manager readiness has no exact owner")
    return owner[1]


def become_user(account):
    os.setgroups([])
    os.setgid(account.pw_gid)
    os.setuid(account.pw_uid)
    os.environ.clear()
    os.environ.update(user_env(account))


def user_manager(bus):
    # In a dedicated unprivileged process only. Keep the exact subscribed collector.
    bus.open_system = bus.bind("sd_bus_open_user", ctypes.c_int, ctypes.POINTER(bus.PTR))


def dispatch(bus, fence, root, account, names, pipes, user_owner):
    request_r, request_w, reply_r, reply_w = pipes
    host, accepted = manager_start(bus, names["host"], endpoint_command(root, "host"),
                                   (request_r, reply_w), account.pw_uid)
    for fd in (request_r, reply_w):
        os.close(fd)
    host_end = completed(fence, host, accepted)
    host.close()
    fence.note(root / "host-job.json", {"accepted": accepted, "job_removed": host_end})

    user_child = os.fork()
    if user_child == 0:
        try:
            become_user(account)
            user_manager(bus)
            manager, accepted = manager_start(bus, names["operator"], endpoint_command(root, "operator"),
                                              (reply_r, request_w), expected_owner=user_owner)
            for fd in (reply_r, request_w):
                os.close(fd)
            operator_end = completed(fence, manager, accepted)
            manager.close()
            fence.note(root / "evidence/operator-job.json", {"accepted": accepted, "job_removed": operator_end})
            os._exit(0)
        except BaseException as exc:
            print(f"User-manager dispatch failed: {exc}", file=sys.stderr, flush=True)
            os._exit(1)
    for fd in (reply_r, request_w):
        os.close(fd)
    _, status = os.waitpid(user_child, 0)
    require(status == 0, "User-manager collector did not complete")
    fence.note(root / "dispatch-complete.json", {"pid": os.getpid()})
    while True:
        signal.pause()


def status(account, role, *args):
    env = {"PATH": "/usr/bin:/bin", "LC_ALL": "C", "SYSTEMD_COLORS": "0"}
    user = role == "operator"
    options = {"user": account.pw_uid, "group": account.pw_gid, "extra_groups": []} if user else {}
    if user:
        env.update(user_env(account))
    result = subprocess.run(["/usr/bin/systemctl", "--user" if user else "--system", "--no-pager", *args],
                            capture_output=True, text=True, env=env, timeout=5, **options)
    require(result.returncode == 0 or (args[0] == "show" and "LoadState=not-found" in result.stdout.splitlines()),
            "Exact manager did not answer queried status")
    return result.stdout


def properties(account, role, unit):
    raw = status(account, role, "show", "--property=LoadState,ActiveState,MainPID,InvocationID,ControlGroup,Transient", unit)
    return dict(line.split("=", 1) for line in raw.splitlines() if "=" in line)


def capture(fence, account, role, unit, observed):
    state = properties(account, role, unit)
    uid = account.pw_uid
    parent = f"user.slice/user-{uid}.slice/user@{uid}.service/app.slice" if role == "operator" else "system.slice"
    name = f"/{parent}/{unit}"
    group = fence.CGROUP / name.removeprefix("/")
    pid = observed["pid"]
    invocation = state["InvocationID"]
    require(state["ActiveState"] == "active" and state["Transient"] == "yes" and state["ControlGroup"] == name
            and observed["uid"] == uid and state["MainPID"] == str(pid)
            and len(invocation) == 32 and invocation != "0" * 32, "Exact live transient invocation differs")
    require(Path(f"/proc/{pid}/cgroup").read_text().strip() == f"0::{name}"
            and Path(f"/proc/{pid}").stat().st_uid == uid, "Kernel process identity differs")
    fd = os.open(group, os.O_DIRECTORY | os.O_CLOEXEC | os.O_NOFOLLOW)
    info = os.fstat(fd)
    return fence.Bound(unit, invocation, group, fd, info.st_dev, info.st_ino, pid, 0)


def drained(fence, account, role, unit, bound):
    state = properties(account, role, unit)
    jobs = status(account, role, "list-jobs", "--plain", "--no-legend")
    if state.get("ActiveState") not in {"inactive", "failed"} or any(unit in line.split()[1:2] for line in jobs.splitlines()):
        return None
    if state.get("LoadState") != "not-found":
        require(state.get("InvocationID") in {bound.invocation, "0" * 32}, "Transient invocation reused")
    # Exact production-style cgroup inode drain/unlink from retained standalone proof.
    reader = object.__new__(fence.Fixture)
    return reader.empty(bound)



def verify_epochs(bus, account, receipts):
    root_manager = bus.Manager([receipts["host"]["accepted"]["unit"]])
    try:
        require(root_manager.owner_name() == receipts["host"]["accepted"]["manager"], "PID1 sender changed")
    finally:
        root_manager.close()
    receive, send = os.pipe2(os.O_CLOEXEC)
    child = os.fork()
    if child == 0:
        try:
            os.close(receive)
            become_user(account)
            user_manager(bus)
            caller = bus.Manager([receipts["operator"]["accepted"]["unit"]])
            try:
                os.write(send, caller.owner_name().encode())
            finally:
                caller.close()
            os._exit(0)
        except BaseException:
            os._exit(1)
    os.close(send)
    try:
        seen = os.read(receive, 65).decode()
        _, result = os.waitpid(child, 0)
        require(result == 0 and seen == receipts["operator"]["accepted"]["manager"], "User manager sender changed")
    finally:
        os.close(receive)

def observe(driver, unit, anchor, label, expected):
    driver.observe(label, "full", unit, expected, anchor=anchor)
    last = driver.evidence[-1]
    require(last["anchor_active"] and last["store_count"] == (2 if expected == "blocked" else 0),
            "Independent anchor/store proof differs")


def main():
    require(os.geteuid() == 0 and len(sys.argv) == 1 and os.environ.get("GITHUB_ACTIONS") == "true"
            and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
            and Path("/proc/1/comm").read_text().strip() == "systemd", "Disposable hosted PID 1 only")
    account = pwd.getpwuid(int(os.environ["SUDO_UID"]))
    require(account.pw_uid > 0, "Expected ordinary hosted UID")
    version = subprocess.check_output(["/usr/bin/systemctl", "--version"], text=True, timeout=5).splitlines()[0]
    require(int(version.split()[1]) == 255, "Expected hosted systemd 255")
    for name, wanted in DEPENDENCIES.items():
        require(sha256((HERE / name).read_bytes()).hexdigest() == wanted, "Exact inherited dependency differs")
    fence = load("cross_pipe_real_fence", HERE / "../real-fence/fixture.py")
    lease_code = load("cross_pipe_lease", HERE / "../fdstore_fixture.py")
    os.umask(0o077)
    def expired(_number, _frame):
        raise TimeoutError("Hosted cross-manager proof deadline")
    signal.signal(signal.SIGALRM, expired)
    signal.alarm(95)
    # On the disposable VM, materialize the runner's standard user manager
    # if login did not do so. Never stop or replace an existing manager.
    subprocess.run(["/usr/bin/systemctl", "--system", "start", f"user@{account.pw_uid}.service"],
                   check=True, timeout=12)
    fence.spin(lambda: (Path(f"/run/user/{account.pw_uid}") / "bus").is_socket())
    try:
        user_owner = fence.spin(lambda: user_bus_owner(account), seconds=9)
    except RuntimeError as exc:
        raise RuntimeError("User manager D-Bus readiness admission failed before synthetic dispatch") from exc
    root = Path("/run") / ("pair-pipe-ci-" + secrets.token_hex(8))
    root.mkdir(mode=0o755)
    # umask is deliberately private. Make only the synthetic source directory traversable.
    os.chmod(root, 0o755)
    output = root / "evidence"
    output.mkdir()
    os.chown(output, account.pw_uid, account.pw_gid)
    for name in ("endpoint.py", "stock_framing.py"):
        shutil.copyfile(HERE / name, root / name)
        os.chmod(root / name, 0o444)
    lease_root = Path("/run") / ("pair-lease-fixture-" + secrets.token_hex(8))
    lease_root.mkdir()
    lease_script = lease_root / "fixture.py"
    shutil.copyfile(HERE / "../fdstore_fixture.py", lease_script)
    driver = lease_code.Driver(lease_root, lease_script)
    driver.prepare()
    lease, anchor = driver.lease("full")
    require(driver.acknowledged("full", lease), "Both original locks not acknowledged")
    observe(driver, lease, anchor, "acknowledged", "blocked")
    names = {role: f"{root.name}-{role}.service" for role in ("host", "operator")}
    for role, unit in names.items():
        require(properties(account, role, unit).get("LoadState") == "not-found", "Synthetic unit name is not new")
    pipes = (*os.pipe2(os.O_CLOEXEC), *os.pipe2(os.O_CLOEXEC))
    request, reply = ([os.fstat(pipes[index]).st_dev, os.fstat(pipes[index]).st_ino] for index in (0, 2))
    require(request != reply, "Synthetic pipe inodes are shared")
    dispatcher = os.fork()
    if dispatcher == 0:
        try:
            dispatch(fence.dbus, fence, root, account, names, pipes, user_owner)
        except BaseException as exc:
            print(f"Dispatcher failed: {exc}", file=sys.stderr, flush=True)
            os._exit(1)
    for fd in pipes:
        os.close(fd)

    def ready(name):
        return (root / name).is_file() and (root / name).stat().st_size
    def dispatch_ready():
        exited = os.waitid(os.P_PID, dispatcher, os.WEXITED | os.WNOHANG | os.WNOWAIT)
        require(exited is None, "Synthetic dispatcher exited before both job and endpoint receipts")
        return all(ready(name) for name in (
            "dispatch-complete.json", "host-job.json", "evidence/operator-job.json",
            "evidence/operator-open.json", "evidence/host-open.json"))

    fence.spin(dispatch_ready)
    bound, proofs = {}, {}
    for role, expected, job in (("host", {"stdin": request, "stdout": reply}, "host-job.json"),
                                 ("operator", {"stdin": reply, "stdout": request}, "evidence/operator-job.json")):
        observed = json.loads((output / (role + "-open.json")).read_text())
        proofs[role] = json.loads((root / job).read_text())
        receipt = proofs[role]["accepted"]
        require(receipt["unit"] == names[role] and proofs[role]["job_removed"] ==
                [receipt["number"], receipt["path"], receipt["unit"], "done"] and observed["io"] == expected,
                "Accepted exact unit or isolated pipe endpoints differ")
        bound[role] = capture(fence, account, role, names[role], observed)
        proofs[role]["binding"] = {"unit": names[role], "invocation": bound[role].invocation,
                                   "cgroup": str(bound[role].group.relative_to(fence.CGROUP)),
                                   "inode": bound[role].inode, "device": bound[role].device, "pid": bound[role].main_pid}
    verify_epochs(fence.dbus, account, proofs)
    os.kill(dispatcher, signal.SIGKILL)
    _, death = os.waitpid(dispatcher, 0)
    require(os.WIFSIGNALED(death) and os.WTERMSIG(death) == signal.SIGKILL, "Dispatcher loss not observed")
    driver.kill_lease(lease, anchor)
    observe(driver, lease, anchor, "dispatcher-and-guardian-dead", "blocked")
    reader = object.__new__(fence.Fixture)
    require(all(reader.populated(item.fd) for item in bound.values()), "Owned role died before post-loss check")
    (root / "release").touch(exist_ok=False)
    fence.spin(lambda: ready("evidence/operator-reply.json") and ready("evidence/host-eof.json"), seconds=14)
    require(json.loads((output / "operator-reply.json").read_text()) == {"reply": True}
            and json.loads((output / "host-eof.json").read_text()) == {"eof": True}, "Protocol reply/EOF missing")
    drains = {role: fence.spin(lambda: drained(fence, account, role, names[role], entry)) for role, entry in bound.items()}
    observe(driver, lease, anchor, "both-managers-drained-before-explicit-cleanup", "blocked")
    verify_epochs(fence.dbus, account, proofs)
    driver.host_groups[names["host"]] = "/" + str(bound["host"].group.relative_to(fence.CGROUP))
    driver.cleanup_store(lease, names["host"])
    observe(driver, lease, anchor, "explicit-cleanup-released-both", "acquired")
    driver.cleanup()
    for entry in bound.values():
        os.close(entry.fd)
    shutil.rmtree(root)
    shutil.rmtree(lease_root)
    signal.alarm(0)
    print(json.dumps({"systemd": version, "runner_uid": account.pw_uid, "streams": {"request": request, "reply": reply},
                      "dispatcher_sigkill": True, "guardian_sigkill": True, "browser_pipe_reply": True,
                      "worker_eof": True, "drains": drains, "roles": proofs, "locks": driver.evidence}, indent=2))


if __name__ == "__main__":
    main()
