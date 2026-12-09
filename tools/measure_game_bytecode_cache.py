"""Load the current public BuildPlay catalog into an isolated bytecode cache."""

import gzip
import json
import os
from itertools import batched
from sys import getsizeof, maxsize
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from game_platform import quickjs_bytecode
from game_platform.game_logic import GameLogic, GameLogicError


CATALOG_URL = "https://buildplay.fun"


def read_catalog(path):
    request = Request(CATALOG_URL + path, headers={"Accept-Encoding": "gzip"})
    with urlopen(request, timeout=90) as response:
        if response.headers.get("Content-Encoding") == "gzip":
            with gzip.GzipFile(fileobj=response) as body:
                return json.load(body)
        return json.load(response)


def catalog_rules():
    current = read_catalog("/games")
    refs = {f"{game['id']}@{game['version']}" for game in current}
    if not refs:
        raise RuntimeError("The published game catalog is empty.")
    for batch in batched(sorted(refs), 24):
        detail = read_catalog("/games/versions?" + urlencode({"refs": ",".join(batch)}))
        received = {f"{game['id']}@{game['version']}" for game in detail}
        if received != set(batch):
            raise RuntimeError(f"Catalog versions missing from the response: {sorted(set(batch) - received)}")
        for game in detail:
            yield game["id"], game["version"], game["server_code"], game.get("game_schemas")


def load_rules(rules):
    failures = []
    for game_id, version, source, schemas in rules:
        try:
            GameLogic(
                source, game_schemas=schemas, game_id=game_id, game_version=version,
            ).load()
        except GameLogicError as error:
            kind = (error.bug_report or {}).get("kind", type(error).__name__)
            failures.append(f"{game_id}@{version} ({kind})")
    return failures


def main():
    rules = list(catalog_rules())
    runnable = [game for game in rules if game[2]]
    # Measure the full footprint even if it exceeds the configured limits.
    byte_limit = quickjs_bytecode._MAX_CACHE_BYTES
    entry_limit = quickjs_bytecode._MAX_CACHE_ENTRIES
    quickjs_bytecode._MAX_CACHE_BYTES = maxsize
    quickjs_bytecode._MAX_CACHE_ENTRIES = maxsize

    failures = load_rules(runnable)
    entries = dict(quickjs_bytecode._cache)
    for game_id, version, source, _ in runnable:
        if source not in entries:
            failures.append(f"{game_id}@{version} (no cached bytecode)")

    if not failures:
        failures.extend(load_rules(runnable))
        if len(entries) != len(quickjs_bytecode._cache) or any(
            quickjs_bytecode._cache.get(source) is not bytecode
            for source, bytecode in entries.items()
        ):
            failures.append("Warm loading changed the cache contents.")

    accounted = quickjs_bytecode._cache_bytes
    structure = getsizeof(quickjs_bytecode._cache)
    summary = {
        "published_games": len(rules),
        "games_with_server_code": len(runnable),
        "distinct_game_sources": len({game[2] for game in runnable}),
        "cache_entries_including_shared_scripts": len(entries),
        "serialized_bytecode_bytes": sum(map(len, entries.values())),
        "cache_accounted_bytes": accounted,
        "cache_structure_bytes": structure,
        "cache_total_bytes": accounted + structure,
        "configured_byte_limit": byte_limit,
        "configured_entry_limit": entry_limit,
        "fits_configured_limits": accounted <= byte_limit and len(entries) <= entry_limit,
        "failures": failures,
    }
    result = json.dumps(summary, indent=2)
    print(result)
    if summary_path := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary_path, "a") as report:
            report.write(f"# Published game bytecode cache\n\n```json\n{result}\n```\n")
    if failures or not runnable:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
