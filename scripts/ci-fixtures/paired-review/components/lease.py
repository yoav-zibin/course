"""Synthetic lock lease validation. No system manager or dispatch calls."""

from dataclasses import dataclass
import fcntl
import os
import re
import stat


LEASE = "paired-review-lease-proof.service"


ANCHOR = "paired-review-lease-proof-anchor.service"


LOCKS = (("lease-qa", "qa.lock"), ("lease-common", "common.lock"))


class Refused(RuntimeError):
    pass


def require(condition, message):
    if not condition:
        raise Refused(message)


@dataclass(frozen=True)
class Inode:
    major: int
    minor: int
    number: int

    @classmethod
    def from_stat(cls, info):
        return cls(os.major(info.st_dev), os.minor(info.st_dev), info.st_ino)


def parse_store(report):
    rows = [line.split() for line in report.strip().splitlines()]
    require(rows and rows[0] == ["FDNAME", "TYPE", "DEVNO", "INODE", "RDEVNO", "PATH", "FLAGS"],
            "Unrecognized PID 1 descriptor table")
    entries = {}
    for row in rows[1:]:
        require(len(row) == 7, "Incomplete PID 1 descriptor row")
        name, _, device, number, _, _, _ = row
        require(name not in entries and re.fullmatch(r"[0-9]+:[0-9]+", device) and number.isdecimal(),
                "Duplicate or malformed PID 1 descriptor identity")
        major, minor = map(int, device.split(":"))
        entries[name] = Inode(major, minor, int(number))
    return entries


class Manager:
    def properties(self, unit, names):
        raise NotImplementedError

    def verify_anchor(self):
        anchor = self.properties(ANCHOR, ("ActiveState", "SubState", "UnitFileState", "After", "InvocationID"))
        require(anchor["ActiveState"] == "active" and anchor["SubState"] == "exited"
                and anchor["UnitFileState"] == "static" and LEASE in anchor["After"].split()
                and re.fullmatch(r"[0-9a-f]{32}", anchor["InvocationID"])
                and anchor["InvocationID"] != "0" * 32, "Independent managed anchor is unproved")
        return anchor["InvocationID"]


def open_lock(directory_fd, filename, owner):
    fd = os.open(filename, os.O_RDWR | os.O_NOFOLLOW | os.O_CLOEXEC | os.O_NONBLOCK, dir_fd=directory_fd)
    try:
        info = os.fstat(fd)
        require(stat.S_ISREG(info.st_mode) and info.st_uid == owner and info.st_nlink == 1
                and info.st_mode & 0o077 == 0, "Unexpected synthetic lock type, owner, or mode")
        return fd, Inode.from_stat(info)
    except BaseException:
        os.close(fd)
        raise


def challenge(directory_fd, expected, owner):
    observed = {}
    for name, filename in LOCKS:
        fd, identity = open_lock(directory_fd, filename, owner)
        try:
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                observed[name] = identity
        finally:
            os.close(fd)
    require(observed == expected, "Fresh exclusive challenge did not find both original lock inodes held")


def acquire(directory_fd, manager, owner):
    """Return the original descriptors only after exact PID 1 ownership is proved."""
    manager.preflight(os.getpid())
    anchor = manager.verify_anchor()
    fds = {}
    identities = {}
    try:
        for name, filename in LOCKS:
            fd, identity = open_lock(directory_fd, filename, owner)
            fds[name] = fd
            require(identity not in identities.values(), "Both locks resolve to one inode")
            identities[name] = identity
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        for name, fd in fds.items():
            manager.offer(name, fd)
        manager.barrier()
        require(manager.stored() == identities, "PID 1 descriptors do not match exact names and inodes")
        challenge(directory_fd, identities, owner)
        require(manager.verify_anchor() == anchor, "Anchor invocation changed during descriptor acknowledgement")
        return fds
    except BaseException:
        for fd in fds.values():
            os.close(fd)
        raise
