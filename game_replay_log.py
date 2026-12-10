"""Lossless game failure evidence in the protected structured error log."""

import base64
import gzip
import hashlib
import json
import logging
import os
import sys
import uuid
from dataclasses import asdict

from game_platform import observability


# Bound the serialized line below the Ops Agent's line buffer and Cloud
# Logging's entry limit, even for a large game package or match state.
CHUNK_SIZE = 12_000
EVENT = "game_function_replay"


def log_replay(game, function, match, evidence):
    """Write replay chunks and return the reference for the error summary."""
    replay_id = uuid.uuid4().hex
    report = {
        **evidence,
        "game_id": game.id,
        "game_version": game.version,
        "game_name": game.name,
        "match_id": match.id if match is not None else None,
        "function": function,
        "server_code": game.server_code,
        "game_schemas": game.game_schemas,
        "game_description": game.description,
        "game_rules": asdict(game.rules),
        "textual_rules": (game.import_package or {}).get("rules_text"),
        "unit_tests": (game.import_package or {}).get("unit_tests"),
        "server_code_sha256": hashlib.sha256((game.server_code or "").encode()).hexdigest(),
    }
    payload = json.dumps(report, separators=(",", ":"), allow_nan=False).encode("ascii")
    encoded = base64.b64encode(gzip.compress(payload, mtime=0)).decode("ascii")
    count = (len(encoded) + CHUNK_SIZE - 1) // CHUNK_SIZE
    reference = {
        "replay_id": replay_id,
        "replay_parts": count,
        "replay_sha256": hashlib.sha256(payload).hexdigest(),
    }
    for index in range(count):
        offset = index * CHUNK_SIZE
        observability.log_event(
            EVENT, "Private game function replay evidence", level=logging.ERROR,
            file_only=True, **reference, replay_part=index,
            replay_data=encoded[offset:offset + CHUNK_SIZE],
        )
    return reference


def decode_replay(entries, replay_id):
    """Reassemble one replay from Cloud Logging entries or JSON log rows."""
    parts = {}
    metadata = None
    for entry in entries:
        row = entry.get("jsonPayload", entry)
        if row.get("event") != EVENT or row.get("replay_id") != replay_id:
            continue
        info = row["replay_parts"], row["replay_sha256"]
        if metadata is not None and metadata != info:
            raise ValueError("conflicting game replay metadata")
        metadata = info
        index = row["replay_part"]
        data = row["replay_data"]
        if index in parts and parts[index] != data:
            raise ValueError("conflicting game replay part")
        parts[index] = data
    if metadata is None or len(parts) != metadata[0] or any(
        not isinstance(i, int) or not 0 <= i < metadata[0] for i in parts
    ):
        raise ValueError("missing game replay parts")
    payload = gzip.decompress(base64.b64decode(
        "".join(parts[i] for i in range(metadata[0])), validate=True,
    ))
    if hashlib.sha256(payload).hexdigest() != metadata[1]:
        raise ValueError("game replay checksum mismatch")
    return json.loads(payload)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: python -m game_platform.game_replay_log REPLAY_ID NEW_PRIVATE_FILE")
    report = decode_replay(json.load(sys.stdin), sys.argv[1])
    with open(sys.argv[2], "x", encoding="utf-8",
              opener=lambda path, flags: os.open(path, flags, 0o600)) as output:
        json.dump(report, output, indent=2)
        output.write("\n")
