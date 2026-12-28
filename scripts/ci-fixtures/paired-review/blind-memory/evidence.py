"""Verify the external actor handoffs and accepted cursor against the raw host tape."""
import hashlib
import json
import sys
from pathlib import Path

MOVES = [1, 2, 3, 5, 4, 6, 8, 7, 9] * 80


def delivered(row):
    # The exact archived host omits the field for ordinary delivered frames.
    # Only a real JSON boolean true is equivalent to the omission.
    return "delivered" not in row or row["delivered"] is True


def main():
    scope = Path(sys.argv[1])
    arm, expected_catalog, expected_portal_entry = sys.argv[2:]
    expected_moves = {"stationary": 0, "progression": 719}[arm]
    if scope.name != f"blind-memory-{arm}":
        raise ValueError("Artifact directory mismatches externally requested arm")
    site = scope / "evidence" / "pass_and_play"
    proof = json.loads((site.parent / "progression.json").read_bytes())
    typed = []
    views = {}
    gestures = {}
    terminals = []
    settled = []
    setup = []
    with (site / "events.jsonl").open() as events:
        for order, line in enumerate(events):
            row = json.loads(line)
            kind = row["kind"]
            if kind == "setup":
                setup.append(row)
            if kind in ("match_update", "match_finished"):
                if row["match"] != proof["match"] or row["mode"] != "pass_and_play" or row["seats"] != 2:
                    raise ValueError("Native receipt from another match")
                if not typed or row["moves"] != typed[-1][1]["moves"]:
                    typed.append((order, row))
                if kind == "match_finished":
                    terminals.append((order, row))
            elif kind == "gesture":
                gestures[row["sequence"]] = (order, row)
            elif kind == "observation":
                ordinal = len(views) + 1
                name = f"frame-{ordinal:05d}.jpg"
                if row["ordinal"] != ordinal or row["image"] != name or row["seat"] != 1:
                    raise ValueError("Incorrect local view identity")
                image = (site / name).read_bytes()
                if not image.startswith(b"\xff\xd8") or hashlib.sha256(image).hexdigest() != row["digest"]:
                    raise ValueError("Unbound JPEG")
                views[ordinal] = (order, row)
            elif kind == "finished_board":
                settled.append((order, row))
    if [row["moves"] for _, row in typed] != list(range(len(MOVES) + 1)):
        raise ValueError("Incomplete native cursor")
    if len(typed) != len(MOVES) + 1 or len(proof["proofs"]) != len(MOVES):
        raise ValueError("Incomplete accepted move or privacy proof")
    if len(setup) != 1:
        raise ValueError("Expected one archived setup")
    actual = setup[0]
    if ((actual["catalog_sha256"], actual["portal_assets_sha256"]) != (expected_catalog, expected_portal_entry)
            or (actual["game"], actual["version"], actual["mode"], actual["players"]) !=
               ("blind-memory-progress-tictactoe", 1, "pass_and_play", 2)
            or (actual["width"], actual["height"], actual["mobile"]) != (390, 844, True)):
        raise ValueError("Wrong synthetic catalog, Portal, or physical profile")
    start_raw = (site.parent / "measure-start.json").read_bytes()
    stop_raw = (site.parent / "measure-stop.json").read_bytes()
    initial = json.loads(start_raw)
    final = json.loads(stop_raw)
    if (proof["arm"] != arm or initial["arm"] != arm or final["arm"] != arm or initial["match"] != proof["match"]
            or final["match"] != proof["match"] or initial["moves"] != 0 or final["moves"] != expected_moves
            or final["dose"] != 2342 or final["ordinal"] - initial["ordinal"] != 2342):
        raise ValueError("Measurement bounds or capture dose changed")
    first_at = views[initial["ordinal"]][0]
    last_at = views[final["ordinal"]][0]
    if (not typed[0][0] < first_at <= last_at < typed[expected_moves + 1][0]
            or typed[expected_moves][0] >= last_at):
        raise ValueError("Measurement did not bookend the intended native cursor")
    if any(not delivered(views[index][1])
           for index in range(initial["ordinal"], final["ordinal"] + 1)):
        raise ValueError("Measured JPEGs differed from delivered capture dose")
    with (scope / "memory.jsonl").open() as samples:
        measurement = [row for line in samples if (row := json.loads(line))["phase"] in ("measure-start", "measure-stop")]
    if ([row["phase"] for row in measurement] != ["measure-start", "measure-stop"]
            or measurement[0]["monotonic_seconds"] >= measurement[1]["monotonic_seconds"]
            or measurement[0]["marker"] != initial or measurement[1]["marker"] != final
            or measurement[0]["marker_sha256"] != hashlib.sha256(start_raw).hexdigest()
            or measurement[1]["marker_sha256"] != hashlib.sha256(stop_raw).hexdigest()):
        raise ValueError("Outside sampler did not retain exact measurement samples")
    previous = 0
    for move, (entry, cell) in enumerate(zip(proof["proofs"], MOVES, strict=True), start=1):
        label = f"Cell {cell}"
        if (entry["move"], entry["cell"]) != (move, label):
            raise ValueError("Unexpected visible move")
        shown, action = views[entry["actingFrame"]]
        if not (previous < shown and delivered(action)
                and action["metadata_synchronized"]):
            raise ValueError("Incorrect acting view or synchronization")
        controls = [control for control in action["controls"]
                    if control["label"] == label and not control.get("disabled")]
        tapped, gesture = gestures[action["sequence"] + 1]
        received, receipt = typed[move]
        if (len(controls) != 1 or gesture["input"]["action"] != "tap"
                or any(gesture["input"][axis] != controls[0][axis] for axis in ("x", "y"))
                or gesture["seat"] != 1 or receipt["seat"] != 1
                or receipt["sequence"] != gesture["sequence"] or not shown < tapped < received):
            raise ValueError("Move receipt is not linked to the visible tap")
        if move > 1 or entry["handoff"] is not None:
            hidden_at, hidden = views[entry["handoff"]]
            labels = [control["label"] for control in hidden["controls"]]
            ready = [control for control in hidden["controls"]
                     if control["label"] in {"I'm ready", "I’m ready"} and not control.get("disabled")]
            ready_at, ready_tap = gestures[hidden["sequence"] + 1]
            if (not previous < hidden_at < shown or not delivered(hidden)
                    or not hidden["metadata_synchronized"]
                    or len(ready) != 1 or not hidden_at < ready_at < shown
                    or ready_tap["input"]["action"] != "tap" or ready_tap["seat"] != 1
                    or any(ready_tap["input"][axis] != ready[0][axis] for axis in ("x", "y"))
                    or any(label.startswith("Cell ") for label in labels)):
                raise ValueError("Private Ready view was not proved")
        previous = received
    if len(terminals) != 1 or len(settled) != 1 or len(list(site.glob("frame-*.jpg"))) != len(views):
        raise ValueError("Missing sole terminal, synchronized board, or raw image")
    (end_at, end), (board_at, board) = terminals[0], settled[0]
    frame_at, frame = views[board["ordinal"]]
    if (end["moves"] != len(MOVES) or end["status"] != "over" or end["outcome"] != "draw"
            or end["match"] != board["match"] or end_at != previous
            or not end_at <= frame_at < board_at or not delivered(frame) or not frame["metadata_synchronized"]
            or frame["seat"] != board["seat"] or frame["sequence"] != board["sequence"]
            or frame["image"] != board["image"]):
        raise ValueError("Natural outcome or final image not bound to the one match")
    pixel_review_pairs = []
    for move in (2, 360, 720):
        checkpoint = proof["proofs"][move - 1]
        pair = {"move": move}
        for field in ("handoff", "actingFrame"):
            _, row = views[checkpoint[field]]
            pair[field] = {key: row[key] for key in ("image", "ordinal", "digest")}
        pixel_review_pairs.append(pair)
    print(json.dumps({"arm": arm, "measured_accepted_native": expected_moves,
                      "measured_archived_jpegs": 2342,
                      "accepted_native": len(MOVES), "typed_ready_no_cell_targets": len(MOVES) - 1,
                      "archived_frames": len(views), "natural_outcome": "draw",
                      "pixel_attestation": "requires_independent_review",
                      "pixel_review_pairs": pixel_review_pairs}))


if __name__ == "__main__":
    main()
