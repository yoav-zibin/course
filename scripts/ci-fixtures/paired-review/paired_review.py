"""Task-local paired baseline lifecycle core for hosted fakes and later adapters.

No production adapter is installed. The intended admission interlock must be
wired into every independent browser admission before this can drive a host.
"""

from contextlib import contextmanager
from dataclasses import asdict, dataclass
import fcntl
import json
import os
from pathlib import Path
import re
import stat
from typing import Protocol


class Refused(RuntimeError):
    """Admission cannot prove exclusive ownership of its scope."""


@dataclass(frozen=True)
class Lane:
    run_id: str
    run_root: Path
    mode: str
    catalog: str
    portal: str
    packet_seal: str
    phase: str = "baseline"
    players: int = 2
    viewport: tuple[int, int] = (390, 844)
    review_seconds: int = 900


@dataclass(frozen=True)
class Plan:
    token: str
    lanes: tuple[Lane, Lane]

    def validate(self, *, unused: bool) -> None:
        if (not re.fullmatch(r"[0-9a-f]{24}", self.token)
                or len(self.lanes) != 2
                or {lane.mode for lane in self.lanes} != {"computer", "pass_and_play"}):
            raise Refused("Expected one exact computer and one same-device baseline")
        first, second = self.lanes
        if first.run_id == second.run_id or any(
            a.run_root.is_relative_to(b.run_root) for a, b in ((first, second), (second, first))
        ):
            raise Refused("Paired outputs overlap")
        for lane in self.lanes:
            root = lane.run_root
            if (not re.fullmatch(r"[a-z0-9][a-z0-9-]*", lane.run_id)
                    or root.name != lane.run_id or not root.is_absolute()
                    or root.parent.resolve() != root.parent
                    or (not root.parent.is_dir() and not root.parent.parent.is_dir())
                    or root.is_symlink() or (unused and root.exists())
                    or lane.phase != "baseline" or lane.players != 2
                    or lane.viewport != (390, 844) or lane.review_seconds != 900
                    or not all(re.fullmatch(r"[0-9a-f]{64}", sha) for sha in (
                        lane.catalog, lane.portal, lane.packet_seal
                    ))):
                raise Refused(f"Unusable baseline lane: {lane.run_id}")

    def owned(self, slot: int) -> "Owned":
        stem = f"{self.token}-{slot}"
        host = f"pair-fixture-host-{stem}.service"
        return Owned(
            lane=self.lanes[slot - 1],
            operator=f"pair-fixture-operator-{stem}.service",
            host=host,
            cgroup=f"/fixture.slice/{host}",
        )

    def record(self) -> dict:
        return {
            "token": self.token,
            "lanes": [asdict(lane) | {
                "run_root": str(lane.run_root), "viewport": list(lane.viewport)
            } for lane in self.lanes],
        }


@dataclass(frozen=True)
class Owned:
    lane: Lane
    operator: str
    host: str
    cgroup: str


@dataclass(frozen=True)
class Inventory:
    operators: frozenset[str] = frozenset()
    hosts: tuple[tuple[str, str], ...] = ()
    browser_cgroups: frozenset[str] = frozenset()
    occupied_cgroups: frozenset[str] = frozenset()
    competing: frozenset[str] = frozenset()

    def clear(self) -> bool:
        return not any((self.operators, self.hosts, self.browser_cgroups,
                        self.occupied_cgroups, self.competing))

    def foreign(self, attempted: list[Owned]) -> bool:
        owned_ops = {entry.operator for entry in attempted}
        owned_hosts = {(entry.host, entry.cgroup) for entry in attempted}
        owned_groups = {entry.cgroup for entry in attempted}
        return bool(
            self.competing or self.operators - owned_ops or set(self.hosts) - owned_hosts
            or len(self.hosts) != len(set(self.hosts))
            or any(not any(group == owned or group.startswith(owned + "/") for owned in owned_groups)
                   for group in self.browser_cgroups | self.occupied_cgroups)
        )


@dataclass(frozen=True)
class Receipt:
    run_id: str
    catalog: str
    portal: str
    mode: str
    actors: frozenset[int]
    accepted_moves: int
    phase: str
    natural: bool
    synchronized_terminal: bool
    gaps: tuple[str, ...]
    evidence_sha256: str

    def matches(self, lane: Lane) -> bool:
        return (
            self.run_id == lane.run_id and (self.catalog, self.portal, self.mode, self.phase)
            == (lane.catalog, lane.portal, lane.mode, "baseline")
            and self.actors == (frozenset({1}) if lane.mode == "computer" else frozenset({1, 2}))
            and type(self.accepted_moves) is int and self.accepted_moves > 0
            and self.natural is True and self.synchronized_terminal is True and self.gaps == ()
            and bool(re.fullmatch(r"[0-9a-f]{64}", self.evidence_sha256))
        )


class Runtime(Protocol):
    def inventory(self) -> Inventory: ...
    def start(self, owned: Owned) -> None: ...
    def launch_closed(self, owned: Owned) -> bool:
        """Prove the operator and launch handshake can no longer start its host."""
        ...
    def receipt(self, owned: Owned) -> Receipt | None: ...
    def monotonic(self) -> float: ...
    def wait(self, seconds: float) -> None: ...


@dataclass(frozen=True)
class Result:
    state: str
    attempted: tuple[str, ...]
    verified: tuple[str, ...]


@dataclass(frozen=True)
class Admission:
    qa_lock: Path
    common_lock: Path
    marker: Path

    @contextmanager
    def locks(self, *, qa_only: bool = False):
        fds = []
        try:
            for path in (self.qa_lock,) if qa_only else (self.qa_lock, self.common_lock):
                fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
                fds.append(fd)
                if not stat.S_ISREG(os.fstat(fd).st_mode):
                    raise Refused("An admission lock is not a regular file")
                try:
                    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                except BlockingIOError as error:
                    raise Refused("An independent browser or common guard holds its lock") from error
            yield
        finally:
            for fd in reversed(fds):
                os.close(fd)

    @contextmanager
    def qa_admission(self):
        """Synthetic adapter contract for an independent QA browser launcher."""
        with self.locks(qa_only=True):
            self.require_no_marker()
            yield

    def require_no_marker(self):
        # A torn or symlink marker is a reservation as well. Recovery validates
        # the exact complete seal before removing it.
        if os.path.lexists(self.marker):
            raise Refused("An unresolved paired reservation remains")

    def reserve(self, plan: Plan, journal: Path):
        with self.marker.open("x", encoding="utf-8") as output:
            json.dump(binding(plan, journal), output, sort_keys=True)
            output.write("\n")
            output.flush()
            os.fsync(output.fileno())
        sync_directory(self.marker.parent)

    def release(self):
        self.marker.unlink()
        sync_directory(self.marker.parent)


def sync_directory(path: Path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY | os.O_CLOEXEC)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def journal_write(log, event: str, **fields):
    log.write(json.dumps({"event": event, **fields}, sort_keys=True) + "\n")
    log.flush()
    os.fsync(log.fileno())


def binding(plan: Plan, journal: Path) -> dict:
    identity = journal.stat()
    return plan.record() | {"journal": str(journal), "journal_dev": identity.st_dev,
                            "journal_ino": identity.st_ino}


def seen_in(status: Inventory, attempted: list[Owned]) -> set[str]:
    return {entry.host for entry in attempted if (entry.host, entry.cgroup) in status.hosts}


def supervise(plan: Plan, admission: Admission, runtime: Runtime, journal: Path, *,
              timeout: float = 1200, poll: float = 0.25) -> Result:
    """Own resource locks, record before dispatch, and require real scope closure."""
    if not 0 < poll <= timeout:
        raise ValueError("Invalid monitor timing")
    journal = journal.absolute()
    if journal.parent.resolve(strict=True) != journal.parent:
        raise Refused("Journal path is not immutable")
    with admission.locks():
        admission.require_no_marker()
        plan.validate(unused=True)
        if not runtime.inventory().clear():
            raise Refused("Actual scopes are not idle")
        with journal.open("x", encoding="utf-8") as log:
            journal_write(log, "reservation", token=plan.token)
            sync_directory(journal.parent)
            admission.reserve(plan, journal)
            deadline = runtime.monotonic() + timeout
            attempted: list[Owned] = []
            seen_hosts: set[str] = set()
            failure = False
            for slot in (1, 2):
                status = runtime.inventory()
                if runtime.monotonic() >= deadline or status.foreign(attempted):
                    failure = True
                    break
                seen_hosts.update(seen_in(status, attempted))
                owned = plan.owned(slot)
                journal_write(log, "attempt", slot=slot, run_id=owned.lane.run_id,
                              operator=owned.operator, host=owned.host)
                attempted.append(owned)
                try:
                    runtime.start(owned)
                except (RuntimeError, OSError, ValueError) as error:
                    journal_write(log, "ambiguous_start", slot=slot, kind=type(error).__name__)
                    failure = True
                    break
                if slot == 1:
                    while True:
                        status = runtime.inventory()
                        seen_hosts.update(seen_in(status, attempted))
                        if status.foreign(attempted) or runtime.monotonic() >= deadline:
                            failure = True
                            break
                        if owned.host in seen_hosts:
                            break
                        if runtime.launch_closed(owned):
                            failure = True
                            break
                        runtime.wait(poll)
                    if failure:
                        break

            while True:
                status = runtime.inventory()
                seen_hosts.update(seen_in(status, attempted))
                failure |= status.foreign(attempted)
                if all(runtime.launch_closed(owned) for owned in attempted) and status.clear():
                    # A positive launch fence comes before a fresh inventory:
                    # checking the dashboard first can miss a late host.
                    if runtime.inventory().clear():
                        break
                if runtime.monotonic() >= deadline:
                    journal_write(log, "held", reason="actual closure or launch fence unproved")
                    return Result("held", tuple(item.lane.run_id for item in attempted), ())
                runtime.wait(poll)

            verified = []
            hashes = set()
            for owned in attempted:
                receipt = runtime.receipt(owned)
                if (owned.host in seen_hosts and receipt is not None and receipt.matches(owned.lane)
                        and receipt.evidence_sha256 not in hashes):
                    verified.append(owned.lane.run_id)
                    hashes.add(receipt.evidence_sha256)
            state = "complete" if not failure and len(verified) == 2 else "incomplete"
            journal_write(log, "closed", state=state, verified=verified)
            admission.release()
            return Result(state, tuple(item.lane.run_id for item in attempted), tuple(verified))


def reconcile(plan: Plan, admission: Admission, runtime: Runtime, journal: Path) -> bool:
    """Release only an exact drained reservation. Never dispatch during recovery."""
    journal = journal.absolute()
    with admission.locks():
        plan.validate(unused=False)
        if admission.marker.is_symlink() or journal.resolve(strict=True) != journal:
            raise Refused("Linked recovery evidence")
        if json.loads(admission.marker.read_bytes()) != binding(plan, journal):
            raise Refused("Reservation identity differs")
        rows = [json.loads(line) for line in journal.read_bytes().splitlines()]
        if not rows or rows[0] != {"event": "reservation", "token": plan.token}:
            raise Refused("Journal identity differs")
        attempted = [row for row in rows if row.get("event") == "attempt"]
        if len(attempted) > 2:
            raise Refused("Unexpected launch count")
        for slot, row in enumerate(attempted, 1):
            owned = plan.owned(slot)
            if row != {"event": "attempt", "slot": slot, "run_id": owned.lane.run_id,
                       "operator": owned.operator, "host": owned.host}:
                raise Refused("Journal launch binding differs")
            if not runtime.launch_closed(owned):
                return False
        if not runtime.inventory().clear():
            return False
        with journal.open("a", encoding="utf-8") as log:
            journal_write(log, "reconciled", outcome="actual closure verified")
        admission.release()
        return True
