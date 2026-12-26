"""Hosted, Linux-only generic fake tests. No browser, game or endpoint traffic."""

from dataclasses import replace
import os
from pathlib import Path
import select
import signal
from tempfile import TemporaryDirectory
import unittest

from paired_review import Admission, Inventory, Lane, Plan, Receipt, Refused, reconcile, supervise


class Crash(BaseException):
    pass


class FakeRuntime:
    def __init__(self, *, delay=0.25, lifespan=1.5):
        self.delay = delay
        self.lifespan = lifespan
        self.clock = 0.0
        self.started = []
        self.start_times = {}
        self.events = []
        self.foreign = False
        self.foreign_after_start = False
        self.fail_slot = None
        self.cross_receipts = False
        self.equal_receipt_hash = False
        self.reviewer_gaps = False
        self.crash = False
        self.cgroup_drain = 0.25
        self.fences = set()

    def monotonic(self):
        return self.clock

    def wait(self, seconds):
        if self.crash:
            raise Crash()
        self.clock += seconds

    def start(self, owned):
        self.started.append(owned)
        self.start_times[owned.lane.run_id] = self.clock
        self.events.append(("start", self.clock, owned.lane.run_id))
        if len(self.started) == self.fail_slot:
            raise OSError("unknown launch result")

    def elapsed(self, owned):
        return self.clock - self.start_times.get(owned.lane.run_id, self.clock)

    def inventory(self):
        operators = {owned.operator for owned in self.started if self.elapsed(owned) < 0.75}
        hosts = {(owned.host, owned.cgroup) for owned in self.started
                 if self.delay <= self.elapsed(owned) < self.lifespan}
        browser = {group + "/chromium" for _, group in hosts}
        draining = {owned.cgroup for owned in self.started
                    if self.lifespan <= self.elapsed(owned) < self.lifespan + self.cgroup_drain}
        if self.foreign or (self.foreign_after_start and self.started and self.clock < 1):
            browser.add("/foreign/chromium")
        return Inventory(frozenset(operators), tuple(sorted(hosts)), frozenset(browser), frozenset(draining))

    def launch_closed(self, owned):
        return owned.lane.run_id in self.fences or self.elapsed(owned) >= max(self.delay, 0.75)

    def receipt(self, owned):
        lane = owned.lane
        slot = self.started.index(owned)
        other = self.started[1 - slot].lane if self.cross_receipts else lane
        self.events.append(("receipt", self.clock, lane.run_id))
        return Receipt(other.run_id, other.catalog, other.portal, other.mode,
                       frozenset({1}) if lane.mode == "computer" else frozenset({1, 2}),
                       4, "baseline", True, True, ("gap",) if self.reviewer_gaps else (),
                       "f" * 64 if self.equal_receipt_hash else str(slot + 1) * 64)


class PairedReviewTest(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory(prefix="paired-review-hosted-fake-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        qa, common, marker = (self.root / name for name in ("qa", "common", "paired.json"))
        qa.touch()
        common.touch()
        self.admission = Admission(qa, common, marker)
        self.plan = Plan("a" * 24, (
            Lane("first-computer", self.root / "first-computer", "computer", "a" * 64, "c" * 64, "d" * 64),
            Lane("second-same", self.root / "second-same", "pass_and_play", "b" * 64, "c" * 64, "e" * 64),
        ))
        self.journal = self.root / "paired.jsonl"

    def run_fake(self, runtime, **limits):
        return supervise(self.plan, self.admission, runtime, self.journal, **limits)

    def test_two_exact_scopes_overlap_and_release_after_cgroup_drain(self):
        runtime = FakeRuntime()
        result = self.run_fake(runtime)
        self.assertEqual(result.state, "complete")
        self.assertEqual(result.attempted, ("first-computer", "second-same"))
        self.assertEqual(result.verified, result.attempted)
        self.assertEqual(runtime.started, [self.plan.owned(1), self.plan.owned(2)])
        self.assertEqual(runtime.events[:2], [("start", 0, "first-computer"), ("start", 0.25, "second-same")])
        self.assertGreaterEqual(runtime.events[-1][1], 2)
        self.assertTrue(runtime.inventory().clear())
        self.assertFalse(self.admission.marker.exists())
        with self.admission.qa_admission():
            pass
        with self.assertRaises(FileExistsError):
            self.run_fake(runtime)

    def test_refuses_foreign_browser_and_foreign_holder(self):
        runtime = FakeRuntime()
        runtime.foreign = True
        with self.assertRaises(Refused):
            self.run_fake(runtime)
        self.assertFalse(self.journal.exists())
        with self.admission.qa_admission():
            with self.assertRaises(Refused):
                self.run_fake(FakeRuntime())
        self.assertFalse(runtime.started)

    def test_second_start_refuses_foreign_activity_and_drains_first(self):
        runtime = FakeRuntime()
        runtime.foreign_after_start = True
        result = self.run_fake(runtime)
        self.assertEqual(result.state, "incomplete")
        self.assertEqual(runtime.started, [self.plan.owned(1)])
        self.assertTrue(runtime.inventory().clear())

    def test_ambiguous_first_launch_keeps_guard_through_actual_close(self):
        runtime = FakeRuntime(delay=1.25, lifespan=1.5)
        runtime.fail_slot = 1
        result = self.run_fake(runtime)
        self.assertEqual(result.state, "incomplete")
        self.assertEqual(runtime.started, [self.plan.owned(1)])
        self.assertGreaterEqual(runtime.clock, 1.75)
        self.assertFalse(self.admission.marker.exists())

    def test_very_late_first_never_admits_second_after_deadline(self):
        runtime = FakeRuntime(delay=5, lifespan=7)
        result = self.run_fake(runtime, timeout=2)
        self.assertEqual(result.state, "held")
        self.assertEqual(runtime.started, [self.plan.owned(1)])
        with self.assertRaises(Refused):
            with self.admission.qa_admission():
                pass
        self.assertFalse(reconcile(self.plan, self.admission, runtime, self.journal))
        runtime.clock = 8
        self.assertTrue(reconcile(self.plan, self.admission, runtime, self.journal))

    def test_timeout_holds_admission_through_live_host_and_cgroup(self):
        runtime = FakeRuntime(lifespan=6)
        result = self.run_fake(runtime, timeout=2)
        self.assertEqual(result.state, "held")
        self.assertEqual(len(runtime.started), 2)
        with self.assertRaises(Refused):
            with self.admission.qa_admission():
                pass
        self.assertEqual(runtime.start_times[self.plan.owned(2).lane.run_id], 0.25)
        # The second host has exited, but its cgroup drains until 0.25 + 6 + 0.25.
        runtime.clock = 6.375
        self.assertEqual(runtime.inventory().occupied_cgroups, frozenset({self.plan.owned(2).cgroup}))
        self.assertFalse(reconcile(self.plan, self.admission, runtime, self.journal))
        self.assertTrue(self.admission.marker.exists())
        runtime.clock = 6.5
        self.assertTrue(reconcile(self.plan, self.admission, runtime, self.journal))
        self.assertFalse(self.admission.marker.exists())

    def test_fatal_guardian_or_watcher_does_not_create_a_qa_window(self):
        # Real Linux locks and signal exit; independent system hosts are fakes.
        # The parent never launches anything. It only observes the child journal.
        read_end, write_end = os.pipe()
        pid = os.fork()
        if pid == 0:
            os.close(read_end)

            class HoldingFake(FakeRuntime):
                def wait(_, seconds):
                    os.write(write_end, b"ready")
                    signal.pause()

            try:
                self.run_fake(HoldingFake())
            finally:
                os._exit(1)
        os.close(write_end)
        try:
            readable, _, _ = select.select([read_end], [], [], 5)
            self.assertTrue(readable)
            self.assertEqual(os.read(read_end, 5), b"ready")
            self.assertIn('"event": "attempt"', self.journal.read_text())
            os.close(read_end)
            read_end = None
            with self.assertRaises(Refused):
                with self.admission.qa_admission():
                    pass
        finally:
            os.kill(pid, signal.SIGKILL)
            os.waitpid(pid, 0)
            if read_end is not None:
                os.close(read_end)
        host = FakeRuntime(lifespan=4)
        host.start(self.plan.owned(1))
        host.clock = 1
        self.assertTrue(host.inventory().hosts)
        with self.assertRaises(Refused):
            with self.admission.qa_admission():
                pass
        self.assertFalse(reconcile(self.plan, self.admission, host, self.journal))
        host.clock = 5
        self.assertTrue(reconcile(self.plan, self.admission, host, self.journal))
        with self.admission.qa_admission():
            pass

    def test_crossed_or_duplicate_receipts_are_incomplete(self):
        for option in ("cross_receipts", "equal_receipt_hash", "reviewer_gaps"):
            with self.subTest(option=option):
                runtime = FakeRuntime()
                setattr(runtime, option, True)
                result = supervise(self.plan, self.admission, runtime, self.root / f"{option}.log")
                self.assertEqual(result.state, "incomplete")
                self.assertLess(len(result.verified), 2)
                self.assertFalse(self.admission.marker.exists())

    def test_candidate_duplicate_or_existing_output_refusal(self):
        first, second = self.plan.lanes
        for lanes in ((replace(first, phase="candidate"), second), (first, replace(second, run_root=first.run_root)),
                      (first, replace(second, mode="computer"))):
            with self.subTest(lanes=lanes):
                with self.assertRaises(Refused):
                    supervise(replace(self.plan, lanes=lanes), self.admission, FakeRuntime(), self.journal)
        first.run_root.mkdir()
        with self.assertRaises(Refused):
            self.run_fake(FakeRuntime())

    def test_torn_marker_or_wrong_journal_cannot_release(self):
        runtime = FakeRuntime()
        runtime.crash = True
        with self.assertRaises(Crash):
            self.run_fake(runtime)
        other = self.root / "wrong.jsonl"
        other.write_bytes(self.journal.read_bytes())
        with self.assertRaises(Refused):
            reconcile(self.plan, self.admission, runtime, other)
        self.admission.marker.write_text("{", encoding="utf-8")
        with self.assertRaises(Refused):
            with self.admission.qa_admission():
                pass
        with self.assertRaises(ValueError):
            reconcile(self.plan, self.admission, runtime, self.journal)
        self.assertTrue(self.admission.marker.exists())


if __name__ == "__main__":
    unittest.main()
