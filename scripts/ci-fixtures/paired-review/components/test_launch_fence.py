"""Hosted-ready fake manager evidence. No real manager calls or workers."""

from dataclasses import replace
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from launch_fence import (
    HOST_SLICE, OPERATOR_SLICE, Claim, Drain, FinalSnapshot, Job, Origin, Refused,
    Removed, Scope, Slot, Witness, finished, reserve,
)


class SyntheticFenceTests(unittest.TestCase):
    def setUp(self):
        self.slot = Slot("a" * 24, 1)
        self.origin = Origin("boot-a", "system-manager-a", "user-manager-a")
        self.claim = Claim(self.slot, self.origin)
        self.job = Job(self.slot.host, "/org/freedesktop/systemd1/job/31", 31)
        self.host = Scope(self.slot.host, "a" * 32, f"{HOST_SLICE}/{self.slot.host}", 4, 200)
        self.operator = Scope(self.slot.operator, "b" * 32, f"{OPERATOR_SLICE}/{self.slot.operator}", 4, 201)
        self.witness = Witness(self.origin, self.job, Removed(self.job, "done"), self.host, self.operator, 2, 3, 4)
        self.snapshot = FinalSnapshot(self.origin, Drain(self.host, True, False), Drain(self.operator, True, False),
                                      frozenset(), frozenset(), 5)

    def test_exact_accepted_and_completed_job_allows_release_after_kernel_drain(self):
        self.assertTrue(finished(self.claim, self.witness, self.snapshot))

    def test_ambiguous_send_with_empty_inventory_cannot_release(self):
        self.assertFalse(finished(self.claim, None, self.snapshot))

    def test_finished_signal_may_arrive_first_but_drain_must_be_sampled_after_both(self):
        early_signal = replace(self.witness, accepted_seq=3, removed_seq=2)
        self.assertTrue(finished(self.claim, early_signal, self.snapshot))
        for sequence in (2, 3, 4):
            with self.subTest(sequence=sequence):
                self.assertFalse(finished(self.claim, early_signal, replace(self.snapshot, sequence=sequence)))

    def test_pending_job_and_live_descendants_keep_both_lanes_held(self):
        for changed in (
            replace(self.snapshot, system_jobs=frozenset({self.slot.host})),
            replace(self.snapshot, user_jobs=frozenset({self.slot.operator})),
            replace(self.snapshot, host=replace(self.snapshot.host, populated=True)),
            replace(self.snapshot, operator=replace(self.snapshot.operator, populated=True)),
            replace(self.snapshot, operator=replace(self.snapshot.operator, manager_inactive=False)),
        ):
            with self.subTest(changed=changed):
                self.assertFalse(finished(self.claim, self.witness, changed))

    def test_job_path_result_and_unit_must_all_match(self):
        for changed in (
            replace(self.witness, removed=Removed(self.job, "canceled")),
            replace(self.witness, removed=Removed(replace(self.job, number=32), "done")),
            replace(self.witness, job=replace(self.job, object_path="/org/freedesktop/systemd1/job/32")),
            replace(self.witness, job=replace(self.job, unit=Slot(self.slot.token, 2).host)),
        ):
            with self.subTest(changed=changed):
                self.assertFalse(finished(self.claim, changed, self.snapshot))

    def test_same_name_reuse_or_changed_manager_epoch_cannot_reconcile(self):
        for changed in (
            replace(self.snapshot, origin=replace(self.origin, system_manager="system-manager-b")),
            replace(self.snapshot, origin=replace(self.origin, user_manager="user-manager-b")),
            replace(self.snapshot, host=Drain(replace(self.host, invocation="c" * 32), True, False)),
            replace(self.snapshot, host=Drain(replace(self.host, ino=202), True, False)),
        ):
            with self.subTest(changed=changed):
                self.assertFalse(finished(self.claim, self.witness, changed))

    def test_reservation_burns_each_output_even_if_attempt_never_sent(self):
        with TemporaryDirectory() as temporary:
            parent = Path(temporary).resolve()
            reserve(parent, self.claim)
            claim_file = parent / self.slot.root / "claim.json"
            retained = claim_file.read_bytes()
            self.assertEqual(json.loads(retained)["slot"], {"token": self.slot.token, "number": 1})
            with self.assertRaises(FileExistsError):
                reserve(parent, self.claim)
            self.assertEqual(claim_file.read_bytes(), retained)
            second = replace(self.claim, slot=Slot(self.slot.token, 2))
            reserve(parent, second)
            third = parent / Slot("b" * 24, 1).root
            third.mkdir()
            with self.assertRaises(FileExistsError):
                reserve(parent, replace(self.claim, slot=Slot("b" * 24, 1)))

    def test_invalid_slots_cannot_address_arbitrary_unit_or_output(self):
        for token, number in (("../other", 1), ("a" * 24, 3), ("a" * 24, True)):
            with self.subTest(token=token, number=number), self.assertRaises(Refused):
                Slot(token, number)


if __name__ == "__main__":
    unittest.main()
