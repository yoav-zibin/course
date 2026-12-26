"""Synthetic compile and pipe fixtures. The stock script is never executed."""

from dataclasses import replace
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from sandbox import (
    Inputs, ORDINARY_SLICE, PAIRED_SLICE, PAIR_OVERRIDES, PipeEnds, Refused, Runtime,
    TARGETS, compile_pair, stock_policy, verify_pipe_ends,
)


class SandboxTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()
        self.source = Path(__file__).with_name("sandbox-source.py.fixture").read_bytes()
        names = ("host", "renderer", "python", "node", "browsers", "runs")
        for name in names:
            (self.root / name).mkdir()
        self.runtime = Runtime(*(self.root / name for name in names[2:5]), 1001)
        self.token = "a" * 24
        self.lanes = tuple(
            Inputs(mode, self.root / "host", self.root / "renderer",
                   json.dumps({"mode": mode, "players": 2, "mobile": True, "width": 390,
                               "height": 844, "allowed_seats": [1], "catalog": "../catalog.json"}).encode(),
                   b'[{"id":"fixture"}]', self.root / "runs" / mode)
            for mode in ("computer", "pass_and_play")
        )

    def compile(self, lanes=None, runtime=None):
        return compile_pair(self.token, lanes or self.lanes, runtime or self.runtime, self.source)

    def test_ordinary_source_and_paired_only_differences(self):
        source = stock_policy(self.source)
        ordinary = dict(source.properties)
        self.assertIn(f"--slice={ORDINARY_SLICE}".encode(), self.source)
        self.assertEqual(ordinary["RuntimeMaxSec"], "10800")
        self.assertEqual(ordinary["PrivateNetwork"], "yes")
        self.assertEqual(ordinary["TasksMax"], "192")
        first, second = self.compile()
        self.assertEqual(first.policy.environment, source.environment)
        self.assertEqual(first.policy.executable, source.executable)
        self.assertEqual(dict(first.policy.properties), ordinary | PAIR_OVERRIDES)
        self.assertEqual(first.policy, second.policy)
        self.assertEqual(first.slice, PAIRED_SLICE)
        self.assertEqual(len({first.name, second.name, first.expected_cgroup, second.expected_cgroup}), 4)

    def test_stock_input_bytes_and_outputs_are_separate_and_unallocated(self):
        workers = self.compile()
        for lane, worker in zip(self.lanes, workers, strict=True):
            self.assertEqual(worker.catalog_bytes, lane.catalog_bytes)
            self.assertEqual(json.loads(worker.setup_bytes)["catalog"], "catalog.json")
            self.assertEqual(tuple(target for _, target in worker.readonly), TARGETS)
            self.assertEqual(worker.writable[0], lane.evidence / "paired-browser" / "output")
            self.assertFalse(lane.evidence.exists())

    def test_rejects_root_output_overlap_source_drift_and_mode_drift(self):
        with self.assertRaises(Refused):
            self.compile(runtime=replace(self.runtime, owner=0))
        with self.assertRaises(Refused):
            self.compile((self.lanes[0], replace(self.lanes[1], evidence=self.lanes[0].evidence)))
        with self.assertRaises(Refused):
            self.compile((replace(self.lanes[0], evidence=self.root / "host" / "output"), self.lanes[1]))
        with self.assertRaises(Refused):
            self.compile(self.lanes[::-1])
        with self.assertRaises(Refused):
            stock_policy(self.source + b"\n")

    def test_rejects_extra_control_fields_and_symlink_mount(self):
        setup = json.loads(self.lanes[0].setup_bytes)
        setup["systemd"] = {"PrivateNetwork": "no"}
        with self.assertRaises(Refused):
            self.compile((replace(self.lanes[0], setup_bytes=json.dumps(setup).encode()), self.lanes[1]))
        alias = self.root / "alias"
        alias.symlink_to(self.root / "renderer", target_is_directory=True)
        with self.assertRaises(Refused):
            self.compile((replace(self.lanes[0], renderer=alias), self.lanes[1]))

    def make_pipe_ends(self, worker):
        input_read, input_write = os.pipe()
        output_read, output_write = os.pipe()
        for fd in (input_read, input_write, output_read, output_write):
            self.addCleanup(os.close, fd)
        return PipeEnds(worker.pipe_role, input_read, output_write)

    def test_independent_fifo_directions_and_lane_ids(self):
        workers = self.compile()
        ends = tuple(self.make_pipe_ends(worker) for worker in workers)
        verify_pipe_ends(workers, ends)
        for invalid in (
                ends[::-1], (ends[0], replace(ends[1], host_stdin=ends[0].host_stdin)),
                (replace(ends[0], host_stdout=ends[0].host_stdin), ends[1])):
            with self.subTest(invalid=invalid), self.assertRaises(Refused):
                verify_pipe_ends(workers, invalid)

    def test_requires_one_catalog_object_and_exact_setup_catalog_path(self):
        first, second = self.lanes
        for bad_catalog in (b"[]", b"{}", b"[{}, {}]"):
            with self.subTest(bad_catalog=bad_catalog), self.assertRaises(Refused):
                self.compile((replace(first, catalog_bytes=bad_catalog), second))
        wrong_path = json.loads(first.setup_bytes) | {"catalog": "/fixture-private/catalog.json"}
        with self.assertRaises(Refused):
            self.compile((replace(first, setup_bytes=json.dumps(wrong_path).encode()), second))


if __name__ == "__main__":
    unittest.main()
