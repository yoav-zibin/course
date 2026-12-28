"""Export only allowlisted synthetic evidence after a hosted arm."""
import hashlib
import json
from pathlib import Path
import re
import shutil
import sys

ROOT_RECEIPTS = {
    "actor-wait.txt", "actor-cleanup.json", "actor-owner.json",
    "cgroup-after.json", "completion.txt", "driver-exit", "memory.jsonl",
    "observer-identity.json", "owned-after.json", "owned-before-cleanup.json", "unit-owner.json",
    "verified.json", "web-authority.json",
}
ACTOR_RECEIPTS = {"progression.json", "measure-start.json", "measure-stop.json"}
FRAME = re.compile(r"frame-[0-9]{5}\.jpg|startup\.jpg")
RETAINED_ROWS = {"setup", "match_update", "match_finished", "observation", "finished_board"}


def copy_receipts(source, destination, names):
    for name in sorted(names):
        member = source / name
        if member.is_file() and not member.is_symlink():
            shutil.copyfile(member, destination / name)


def main():
    scope, output = map(Path, sys.argv[1:])
    output.mkdir()
    copy_receipts(scope, output, ROOT_RECEIPTS)
    evidence = scope / "evidence"
    copy_receipts(evidence, output, ACTOR_RECEIPTS)
    raw_site = evidence / "pass_and_play"
    if not raw_site.is_dir() or raw_site.is_symlink():
        return
    frames = output / "frames"
    frames.mkdir()
    for member in sorted(raw_site.iterdir()):
        if FRAME.fullmatch(member.name) and member.is_file() and not member.is_symlink():
            shutil.copyfile(member, frames / member.name)
    tape = raw_site / "events.jsonl"
    if not tape.is_file() or tape.is_symlink():
        return
    count = 0
    hashing = hashlib.sha256()
    with tape.open("rb") as source, (output / "stock-receipts.jsonl").open("xb") as receipts:
        for raw in source:
            hashing.update(raw)
            try:
                row = json.loads(raw)
            except (UnicodeError, ValueError):
                # OOM/kill can leave an incomplete line. Never export its bytes.
                continue
            count += 1
            if row["kind"] in RETAINED_ROWS:
                receipts.write(raw)
            elif row["kind"] == "gesture":
                # Preserve proof of ordinal and ownership without raw commands.
                record = {"kind": "gesture_digest", "sequence": row["sequence"], "seat": row["seat"],
                          "stock_line_sha256": hashlib.sha256(raw).hexdigest()}
                receipts.write(json.dumps(record).encode() + b"\n")
    (output / "stock-tape-sha256.json").write_text(json.dumps(
        {"raw_tape_sha256": hashing.hexdigest(), "complete_typed_rows": count}))


if __name__ == "__main__":
    main()
