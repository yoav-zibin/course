"""Synthetic one-use launch reservation and positive PID 1 receipt validation."""

from dataclasses import asdict, dataclass
import json
import os
from pathlib import Path
import re


HOST_SLICE = "/paired-fixture.slice"
OPERATOR_SLICE = "/paired-fixture-operators.slice"
JOB_PATH = re.compile(r"/org/freedesktop/systemd1/job/([1-9][0-9]*)")
OID = re.compile(r"[0-9a-f]{32}")


class Refused(RuntimeError):
    pass


def need(condition, problem):
    if not condition:
        raise Refused(problem)


@dataclass(frozen=True)
class Slot:
    token: str
    number: int

    def __post_init__(self):
        need(bool(re.fullmatch(r"[0-9a-f]{24}", self.token)) and type(self.number) is int
             and self.number in (1, 2), "Unexpected synthetic pair identity")

    @property
    def root(self):
        return f"{self.token}-{self.number}"

    @property
    def host(self):
        return f"paired-fixture-host-{self.root}.service"

    @property
    def operator(self):
        return f"paired-fixture-operator-{self.root}.service"


@dataclass(frozen=True)
class Origin:
    # The real collector must bind both manager epochs on trusted bus connections.
    boot: str
    system_manager: str
    user_manager: str


@dataclass(frozen=True)
class Claim:
    slot: Slot
    origin: Origin


@dataclass(frozen=True)
class Job:
    unit: str
    object_path: str
    number: int


@dataclass(frozen=True)
class Removed:
    job: Job
    result: str


@dataclass(frozen=True)
class Scope:
    unit: str
    invocation: str
    group: str
    dev: int
    ino: int


@dataclass(frozen=True)
class Drain:
    scope: Scope
    manager_inactive: bool
    populated: bool


@dataclass(frozen=True)
class Witness:
    origin: Origin
    job: Job
    removed: Removed
    # These identities were bound while the scoped services were actually alive.
    host: Scope
    operator: Scope
    # Observation order comes from the same durable collector. JobRemoved can
    # arrive before the method reply, so both orders are allowed.
    accepted_seq: int
    removed_seq: int
    scoped_seq: int


@dataclass(frozen=True)
class FinalSnapshot:
    origin: Origin
    host: Drain
    operator: Drain
    system_jobs: frozenset[str]
    user_jobs: frozenset[str]
    sequence: int


def reserve(parent: Path, claim: Claim):
    """Atomically burn an output and record the only allowed launch intention."""
    need(parent.is_absolute() and parent.resolve(strict=True) == parent, "Reservation parent is not exact")
    base = os.open(parent, os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC)
    try:
        # Existing or partially created directories always refuse. A failed
        # write must not make this slot eligible to try StartTransientUnit again.
        os.mkdir(claim.slot.root, 0o700, dir_fd=base)
        os.fsync(base)
        slot_fd = os.open(claim.slot.root, os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC, dir_fd=base)
        try:
            fd = os.open("claim.json", os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW | os.O_CLOEXEC,
                         0o600, dir_fd=slot_fd)
            with os.fdopen(fd, "w", encoding="utf-8") as output:
                json.dump(asdict(claim), output, sort_keys=True)
                output.write("\n")
                output.flush()
                os.fsync(output.fileno())
            os.fsync(slot_fd)
        finally:
            os.close(slot_fd)
    finally:
        os.close(base)


def scope_matches(scope, expected_unit, expected_slice):
    return (scope.unit == expected_unit and bool(OID.fullmatch(scope.invocation))
            and scope.invocation != "0" * 32 and scope.group == f"{expected_slice}/{expected_unit}"
            and type(scope.dev) is int and scope.dev >= 0 and type(scope.ino) is int and scope.ino > 0)


def finished(claim: Claim, witness: Witness | None, snapshot: FinalSnapshot) -> bool:
    """True only for exact positive acceptance and an owned, fully drained launch."""
    if witness is None or witness.origin != claim.origin or snapshot.origin != claim.origin:
        return False
    if not all((claim.origin.boot, claim.origin.system_manager, claim.origin.user_manager)):
        return False
    sequence = (witness.accepted_seq, witness.removed_seq, witness.scoped_seq, snapshot.sequence)
    if (any(type(value) is not int or value < 1 for value in sequence)
            or len(set(sequence)) != len(sequence) or snapshot.sequence != max(sequence)):
        return False
    job = witness.job
    match = JOB_PATH.fullmatch(job.object_path)
    if (job.unit != claim.slot.host or not match or type(job.number) is not int or int(match[1]) != job.number
            or witness.removed != Removed(job, "done")):
        return False
    if (not scope_matches(witness.host, claim.slot.host, HOST_SLICE)
            or not scope_matches(witness.operator, claim.slot.operator, OPERATOR_SLICE)
            or witness.host.invocation == witness.operator.invocation
            or (witness.host.dev, witness.host.ino) == (witness.operator.dev, witness.operator.ino)):
        return False
    for drain, bound in ((snapshot.host, witness.host), (snapshot.operator, witness.operator)):
        if drain.scope != bound or drain.manager_inactive is not True or drain.populated is not False:
            return False
    return not ({claim.slot.host, claim.slot.operator} & (snapshot.system_jobs | snapshot.user_jobs))
