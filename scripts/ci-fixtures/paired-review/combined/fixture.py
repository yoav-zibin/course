"""Compose two sealed real systemd proof drivers on a disposable hosted VM."""

from hashlib import sha256
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import subprocess
import sys


HERE = Path(__file__).resolve().parent
DEPS = {
    "../fdstore_fixture.py": "8d5534a42dc1040f035f5754aa80c72d26b08fbaaa2a38407da9bef51279cae2",
    "../real-fence/fixture.py": "e1d08d0a2a3e351f29e8009ec77d68913d9ef07fb0f6b1b85e9a48ea4f909dd2",
    "../real-fence/dbus_job.py": "9394f31ef3517cb1613c70aa286263ceb9ca3a556ef544337f5121f56dde2614",
    "../real-fence/worker.py": "c2df40461cd48e15108f20f4d8e1e20b58230206678d194b64892ab3f1760f1c",
}
NAMES = ["lease-common", "lease-qa"]


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def checked_dependencies():
    files = {}
    for relative, digest in DEPS.items():
        path = HERE / relative
        source = path.resolve(strict=True)
        require(not path.is_symlink() and source.is_relative_to(HERE.parent)
                and sha256(source.read_bytes()).hexdigest() == digest, "Sealed synthetic dependency differs")
        files[relative] = source
    return files


def run_source(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def synthetic_root(prefix):
    root = Path("/run") / (prefix + secrets.token_hex(8))
    root.mkdir(mode=0o700)
    return root


def record(fixture, role, file):
    return json.loads(fixture.marker(role, file).read_text())


def receipt_and_group(fence, role, *, child=False):
    receipt = fence.launch(role)
    completed = fence.wait_job(role, receipt)
    bound = fence.capture(role, child=child)
    require(record(fence, role, "accepted.json") == receipt, "Durable job receipt differs")
    return receipt, completed, bound


def group(fence_code, bound):
    return "/" + str(bound.group.relative_to(fence_code.CGROUP))


def see_locks(leases, lease, anchor, anchor_id, stage, expected, *, cgroup=None):
    leases.observe(stage,"full",lease,expected,group=cgroup,anchor=anchor)
    report = leases.evidence[-1]
    want = (2, NAMES) if expected == "blocked" else (0, [])
    require((report["store_count"],report["store_names"]) == want and report["anchor_active"]
            and leases.show(anchor,"InvocationID") == anchor_id and lease in leases.show(anchor,"After").split(),
            "Independent anchor invocation or expected descriptor store changed")


def all_fenced(fence, proof):
    return all(fence.valid(role,receipt,job,fence.drained(role))
               for role, (receipt,job,_) in proof.items())


def positive(leases, lease, anchor, anchor_id, fence, fence_code):
    proof = {"operator":receipt_and_group(fence,"operator"),
             "host":receipt_and_group(fence,"host",child=True)}
    host = proof["host"][2]
    host_group = group(fence_code,host)
    leases.host_groups[host.unit] = host_group
    leases.kill_lease(lease,anchor)
    require(fence.populated(host.fd) and fence.populated(proof["operator"][2].fd)
            and not all_fenced(fence,proof), "Live synthetic worker or operator was incorrectly fenced")
    see_locks(leases,lease,anchor,anchor_id,"guardian-dead-both-scopes-live","blocked",cgroup=host_group)

    fence.marker("host","release-main").touch(exist_ok=False)
    fence_code.spin(lambda:fence.state(host.unit).get("MainPID")=="0")
    processes = {int(pid) for pid in fence.cgroup_data(host.fd,"cgroup.procs").split()}
    require(host.child_pid in processes and host.main_pid not in processes and fence.populated(host.fd)
            and not fence.valid("host",*proof["host"][:2],fence.drained("host"))
            and not all_fenced(fence,proof), "Surviving descendant did not keep the pair held")
    see_locks(leases,lease,anchor,anchor_id,"host-descendant-live","blocked",cgroup=host_group)

    fence.marker("host","release-child").touch(exist_ok=False)
    host_drain = fence_code.spin(lambda:fence.drained("host"))
    require(fence.valid("host",*proof["host"][:2],host_drain) and not all_fenced(fence,proof),
            "The operator must keep the pair held after its host drains")
    see_locks(leases,lease,anchor,anchor_id,"operator-live-after-host-drain","blocked")

    fence.marker("operator","release-main").touch(exist_ok=False)
    operator_drain = fence_code.spin(lambda:fence.drained("operator"))
    require(all_fenced(fence,proof), "Positive host and operator launch fences are incomplete")
    see_locks(leases,lease,anchor,anchor_id,"both-scopes-fenced-before-cleanup","blocked")
    require(all_fenced(fence,proof), "Positive fence changed before explicit release")
    leases.cleanup_store(lease,host.unit)
    see_locks(leases,lease,anchor,anchor_id,"exact-cleanup-released-both","acquired")
    return {"decision":"released","guardian_killed":True,
            "drains":{"host":host_drain,"operator":operator_drain},
            "scopes":{role:{"accepted":receipt,"job_removed":job,"binding":record(fence,role,"bound.json")}
                      for role,(receipt,job,_) in proof.items()}}


def delayed(leases, lease, anchor, anchor_id, fence, fence_code):
    operator = receipt_and_group(fence,"operator")
    fence.launch("gate",gate_worker=True)
    fence_code.spin(lambda:fence.marker("gate","main.pid").is_file())
    missing = fence.launch("late",asynchronous=True,gate=fence.units["gate"])
    unit = fence.units["late"]
    fence_code.spin(lambda:fence.pending(unit))
    require(missing is None and fence.state(unit).get("MainPID")=="0"
            and not fence.marker("late","main.pid").exists(), "No genuine pending-only late launch")
    leases.kill_lease(lease,anchor)
    require(fence.pending(unit) and fence.state(unit).get("MainPID")=="0",
            "Delayed job crossed its unopened dependency gate")
    see_locks(leases,lease,anchor,anchor_id,"guardian-dead-job-pending-no-worker","blocked")

    fence.marker("gate","release-main").touch(exist_ok=False)
    late = fence.capture("late",child=True)
    late_group = group(fence_code,late)
    see_locks(leases,lease,anchor,anchor_id,"late-worker-actually-running","blocked",cgroup=late_group)
    fence.marker("late","release-main").touch(exist_ok=False)
    fence.marker("late","release-child").touch(exist_ok=False)
    fence.marker("operator","release-main").touch(exist_ok=False)
    late_drain = fence_code.spin(lambda:fence.drained("late"))
    operator_drain = fence_code.spin(lambda:fence.drained("operator"))
    require(fence.valid("operator",*operator[:2],operator_drain) and
            not fence.valid("late",missing,None,late_drain) and not fence.marker("late","accepted.json").exists(),
            "Missing late acceptance was treated as an accepted launch")
    claim = fence.marker("late","claim.json")
    original = claim.read_bytes()
    try:
        fence.reserve("late")
    except FileExistsError:
        pass
    else:
        raise RuntimeError("A second use of the late output was accepted")
    require(claim.read_bytes() == original and set(fence.issued)=={"operator","gate","late"},
            "The late launch or its output reservation was replayed")
    see_locks(leases,lease,anchor,anchor_id,"late-and-operator-drained-still-held","blocked")
    return {"decision":"held","guardian_killed":True,"accepted_late_receipt":False,"duplicate_output_refused":True,
            "drains":{"late":late_drain,"operator":operator_drain},
            "operator":{"accepted":operator[0],"job_removed":operator[1],"binding":record(fence,"operator","bound.json")},
            "late_binding":record(fence,"late","bound.json"),"teardown":"leave synthetic lease to runner disposal"}


def session(files, lease_code, fence_code, scenario):
    lease_root = synthetic_root("pair-lease-fixture-")
    fence_root = synthetic_root("pair-fence-ci-")
    lease_script = lease_root/"fixture.py"
    shutil.copyfile(files["../fdstore_fixture.py"],lease_script)
    shutil.copyfile(files["../real-fence/worker.py"],fence_root/"worker.py")
    leases = lease_code.Driver(lease_root,lease_script)
    fence = fence_code.Fixture(fence_root)
    # A failed proof does not clear the lease. Disposable runner destruction
    # supplies the final boundary for missing or ambiguous cleanup evidence.
    leases.prepare()
    lease, anchor = leases.lease("full")
    anchor_id = leases.show(anchor,"InvocationID")
    require(leases.acknowledged("full",lease) and re.fullmatch(r"[0-9a-f]{32}",anchor_id)
            and anchor_id!="0"*32, "Lease was not positively acknowledged by the pinned manager")
    see_locks(leases,lease,anchor,anchor_id,"both-descriptors-acknowledged-before-start","blocked")
    result = scenario(leases,lease,anchor,anchor_id,fence,fence_code)
    fence.cleanup()
    if result["decision"]=="released":
        leases.cleanup()
        shutil.rmtree(lease_root)
        shutil.rmtree(fence_root)
    else:
        see_locks(leases,lease,anchor,anchor_id,"held-after-exact-worker-fixture-teardown","blocked")
    return {"case":scenario.__name__,"anchor_invocation":anchor_id,"result":result,"lock_samples":leases.evidence}


def alarm(_number,_frame):
    raise TimeoutError("Combined disposable hosted proof exceeded its limit")


def main():
    require(len(sys.argv)==1 and os.geteuid()==0 and os.environ.get("GITHUB_ACTIONS")=="true"
            and os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted"
            and Path("/proc/1/comm").read_text().strip()=="systemd"
            and Path("/sys/fs/cgroup/cgroup.controllers").is_file(),
            "Run only on an allocated disposable GitHub-hosted PID 1 runner")
    version = subprocess.check_output(["/usr/bin/systemctl","--version"],text=True,timeout=5).splitlines()[0]
    require(int(version.split()[1])>=255,"Require hosted systemd 255 or later")
    files = checked_dependencies()
    lease_code = run_source("sealed_lease_driver",files["../fdstore_fixture.py"])
    fence_code = run_source("sealed_real_fence_driver",files["../real-fence/fixture.py"])
    os.umask(0o077)
    signal.signal(signal.SIGALRM,alarm)
    signal.alarm(100)
    proof = [session(files,lease_code,fence_code,case) for case in (positive,delayed)]
    signal.alarm(0)
    print(json.dumps({"systemd":version,"observations":proof},indent=2))


if __name__=="__main__":
    main()
