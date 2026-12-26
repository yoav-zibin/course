"""Hosted Linux synthetic tests. No manager, root access, or runtime services."""

from dataclasses import replace
import fcntl
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from lease import ANCHOR, LOCKS, Inode, Manager, Refused, acquire, open_lock, parse_store


class FakeManager:
    def __init__(self, *, stale=False, mutate=None, change_anchor=False, fail_second=False):
        self.stale = stale
        self.mutate = mutate
        self.change_anchor = change_anchor
        self.fail_second = fail_second
        self.descriptors = {}
        self.events = []

    def preflight(self, pid):
        self.events.append("preflight")
        if self.stale or pid != os.getpid():
            raise Refused("stale lease")

    def verify_anchor(self):
        self.events.append("anchor")
        return "changed" if self.change_anchor and self.events.count("anchor") > 1 else "same"

    def offer(self, name, fd):
        self.events.append(name)
        if self.fail_second and self.descriptors:
            raise Refused("second notification failed")
        self.descriptors[name] = os.dup(fd)

    def barrier(self):
        self.events.append("barrier")

    def stored(self):
        self.events.append("readback")
        values = {name: Inode.from_stat(os.fstat(fd)) for name, fd in self.descriptors.items()}
        return self.mutate(values) if self.mutate else values

    def release(self):
        for fd in self.descriptors.values():
            os.close(fd)
        self.descriptors.clear()


class SyntheticLeaseTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        for _, filename in LOCKS:
            (self.directory / filename).touch(mode=0o600)
        self.fd = os.open(self.directory, os.O_DIRECTORY | os.O_CLOEXEC)
        self.addCleanup(os.close, self.fd)

    def make_manager(self, **options):
        manager = FakeManager(**options)
        self.addCleanup(manager.release)
        return manager

    def can_lock(self, filename):
        descriptor, _ = open_lock(self.fd, filename, os.getuid())
        try:
            try:
                fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                return False
            return True
        finally:
            os.close(descriptor)

    def test_acknowledged_files_outlive_guardian_references(self):
        manager = self.make_manager()
        original = acquire(self.fd, manager, os.getuid())
        self.assertEqual(manager.events, [
            "preflight", "anchor", "lease-qa", "lease-common", "barrier", "readback", "anchor"
        ])
        for descriptor in original.values():
            os.close(descriptor)
        # The fake manager owns duplicate open file descriptions. Each contender
        # opens a new description of the original inode before attempting a lock.
        self.assertFalse(self.can_lock("qa.lock"))
        self.assertFalse(self.can_lock("common.lock"))
        manager.release()
        self.assertTrue(self.can_lock("qa.lock"))
        self.assertTrue(self.can_lock("common.lock"))

    def test_second_lock_is_busy_before_any_notification(self):
        manager = self.make_manager()
        external, _ = open_lock(self.fd, "common.lock", os.getuid())
        self.addCleanup(os.close, external)
        fcntl.flock(external, fcntl.LOCK_EX | fcntl.LOCK_NB)
        with self.assertRaises(BlockingIOError):
            acquire(self.fd, manager, os.getuid())
        self.assertEqual(manager.events, ["preflight", "anchor"])
        self.assertTrue(self.can_lock("qa.lock"))

    def test_failed_second_notification_keeps_only_acknowledged_inode(self):
        manager = self.make_manager(fail_second=True)
        with self.assertRaisesRegex(Refused, "second notification"):
            acquire(self.fd, manager, os.getuid())
        self.assertFalse(self.can_lock("qa.lock"))
        self.assertTrue(self.can_lock("common.lock"))
        self.assertNotIn("barrier", manager.events)

    def test_same_names_with_wrong_inode_refuse_acknowledgement(self):
        def wrong_inode(values):
            original = values["lease-qa"]
            return values | {"lease-qa": replace(original, number=original.number + 1)}
        manager = self.make_manager(mutate=wrong_inode)
        with self.assertRaisesRegex(Refused, "exact names and inodes"):
            acquire(self.fd, manager, os.getuid())

    def test_partial_manager_report_refuses_acknowledgement(self):
        manager = self.make_manager(mutate=lambda values: {"lease-qa": values["lease-qa"]})
        with self.assertRaisesRegex(Refused, "exact names and inodes"):
            acquire(self.fd, manager, os.getuid())

    def test_new_anchor_invocation_refuses_acknowledgement(self):
        manager = self.make_manager(change_anchor=True)
        with self.assertRaisesRegex(Refused, "Anchor invocation changed"):
            acquire(self.fd, manager, os.getuid())

    def test_stale_lease_and_aliased_lock_refuse_before_offer(self):
        stale = self.make_manager(stale=True)
        with self.assertRaisesRegex(Refused, "stale lease"):
            acquire(self.fd, stale, os.getuid())
        self.assertEqual(stale.events, ["preflight"])
        (self.directory / "common.lock").unlink()
        (self.directory / "common.lock").symlink_to("qa.lock")
        manager = self.make_manager()
        with self.assertRaises(OSError):
            acquire(self.fd, manager, os.getuid())
        self.assertEqual(manager.events, ["preflight", "anchor"])
        self.assertTrue(self.can_lock("qa.lock"))


class ManagerEvidenceTests(unittest.TestCase):
    def test_descriptor_table_rejects_duplicate_and_inexact_rows(self):
        head = "FDNAME TYPE DEVNO INODE RDEVNO PATH FLAGS\n"
        qa = "lease-qa reg 0:88 100 - /run/synthetic/qa.lock rw\n"
        common = "lease-common reg 0:88 101 - /run/synthetic/common.lock rw\n"
        self.assertEqual(parse_store(head + qa + common), {
            "lease-qa": Inode(0, 88, 100), "lease-common": Inode(0, 88, 101)
        })
        for bad in (head + qa + qa, head + qa.replace("0:88", "0"), "wrong\n" + qa):
            with self.subTest(sample=bad), self.assertRaises(Refused):
                parse_store(bad)

    def test_anchor_requires_active_stable_exact_reference(self):
        class ReadOnlyManager(Manager):
            def __init__(self, values):
                self.values = values

            def properties(self, unit, names):
                if unit != ANCHOR:
                    raise AssertionError("unexpected manager identity")
                return self.values

        expected = {"ActiveState": "active", "SubState": "exited", "UnitFileState": "static",
                    "After": "paired-review-lease-proof.service basic.target", "InvocationID": "a" * 32}
        self.assertEqual(ReadOnlyManager(expected).verify_anchor(), "a" * 32)
        for change in ({"After": "paired-review-lease-proof.service.other"},
                       {"ActiveState": "inactive"}, {"SubState": "running"},
                       {"InvocationID": "0" * 32}):
            with self.subTest(change=change), self.assertRaises(Refused):
                ReadOnlyManager(expected | change).verify_anchor()


if __name__ == "__main__":
    unittest.main()
