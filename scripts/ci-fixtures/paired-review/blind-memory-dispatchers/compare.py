"""Compare one complete pair without drawing a conclusion from partial arms."""

import json
import math
from pathlib import Path
import sys


HOST_BUNDLE = "829521b67ed7be90c7d6d6098ff39f2241562d47e4ad7ccab13710924a56001d"
NODE_METRICS = ("rss", "heapUsed", "heapTotal", "external", "arrayBuffers")
CGROUP_METRICS = ("current_bytes", "anon_bytes", "file_bytes")


def load(path):
    return json.loads(path.read_bytes())


def load_rows(path):
    with path.open() as source:
        return [json.loads(line) for line in source]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def describe(rows, metrics):
    return {name: {"start": rows[0][name], "end": rows[-1][name],
                   "growth": rows[-1][name] - rows[0][name],
                   "peak_sample": max(row[name] for row in rows)} for name in metrics}


def verified_arm(directory, arm):
    require(load(directory / "cgroup-after.json")["state"] in {"absent", "empty"}, "Owned cgroup did not drain")
    for status in ("driver-exit", "actor-wait.txt"):
        require((directory / status).read_text().strip() == "0", "Missing normal host or actor exit")
    completion = dict(line.split("=", 1) for line in (directory / "completion.txt").read_text().splitlines())
    require(completion["ActiveState"] == "inactive" and completion["Result"] == "success", "Unit did not finish normally")

    verified = load(directory / "verified.json")
    require((verified["arm"], verified["measured_archived_jpegs"], verified["measured_accepted_native"],
             verified["accepted_native"], verified["natural_outcome"], verified["typed_ready_no_cell_targets"])
            == ("progression", 2342, 719, 720, "draw", 719), "Missing complete matched-dose review")
    for pair in verified["pixel_review_pairs"]:
        require(pair["handoff"]["image"] != pair["actingFrame"]["image"], "Unbound private handoff evidence")

    memory = load_rows(directory / "memory.jsonl")
    require(memory[0]["phase"] == "before" and memory[-1]["phase"] == "driver_closed", "Incomplete outside sampling")
    positions = {row["phase"]: index for index, row in enumerate(memory)
                 if row["phase"] in {"measure-start", "measure-stop"}}
    require(list(positions) == ["measure-start", "measure-stop"], "Missing ordered measurement boundaries")
    measured = memory[positions["measure-start"]:positions["measure-stop"] + 1]
    require(not any(row["events"].get(name, 0) for row in memory for name in ("oom", "oom_kill")),
            "An arm recorded OOM and cannot support a completed comparison")
    start, end = measured[0], measured[-1]
    require(start["monotonic_seconds"] < end["monotonic_seconds"], "Invalid elapsed interval")

    node = load_rows(directory / "node-memory.jsonl")
    host = (start["node_pid"], start["node_birth"])
    expected_limit = 256 if arm == "bounded" else None
    require(node[0]["phase"] == "start" and node[-1]["phase"] == "exit"
            and host == (end["node_pid"], end["node_birth"]), "Incomplete or changed Node host identity")
    require(all((row["arm"], row["limit"], row["bundleHash"], row["pid"], row["birth"])
                == (arm, expected_limit, HOST_BUNDLE, *host) for row in node), "Wrong dispatcher arm or host")
    require(all(math.isfinite(row["monotonic_seconds"]) for row in node)
            and all(a["monotonic_seconds"] < b["monotonic_seconds"] for a, b in zip(node, node[1:])),
            "Invalid Node sample timestamps")
    node_start = [row for row in node if row["monotonic_seconds"] <= start["monotonic_seconds"]][-1]
    node_end = [row for row in node if row["monotonic_seconds"] >= end["monotonic_seconds"]][0]
    start_offset = start["monotonic_seconds"] - node_start["monotonic_seconds"]
    end_offset = node_end["monotonic_seconds"] - end["monotonic_seconds"]
    require(max(start_offset, end_offset) <= 15, "Node samples do not bracket the measurement closely")
    node_measured = [row for row in node if node_start["monotonic_seconds"] <= row["monotonic_seconds"]
                     <= node_end["monotonic_seconds"]]
    require(len(node_measured) > 2, "Partial Node measurement")

    setup, = (row for row in load_rows(directory / "stock-receipts.jsonl") if row["kind"] == "setup")
    report = {
        "dispatcher_bound": expected_limit,
        "elapsed_seconds": end["monotonic_seconds"] - start["monotonic_seconds"],
        "cgroup": describe(measured, CGROUP_METRICS),
        "cumulative_cgroup_peak_at_measure_stop": end["peak_bytes"],
        "node": describe(node_measured, NODE_METRICS),
        "node_boundary_offsets_seconds": {"start": start_offset, "end": end_offset},
    }
    return setup, load(directory / "web-authority.json"), report


def main():
    root = Path(sys.argv[1])
    left, left_web, stock = verified_arm(root / "memory-dispatcher-stock", "stock")
    right, right_web, bounded = verified_arm(root / "memory-dispatcher-bounded", "bounded")
    require(left == right and left_web == right_web, "The two arms used different setup or Portal evidence")
    print(json.dumps({"stock": stock, "bounded": bounded, "measured_captures_per_arm": 2342,
                      "measured_native_moves_per_arm": 719, "final_native_moves_per_arm": 720,
                      "final_outcome_per_arm": "draw", "independent_pixel_review_required": True,
                      "scope": "one matched-dose pair on two hosted workers"}, indent=2))


if __name__ == "__main__":
    main()
