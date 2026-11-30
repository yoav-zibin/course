"""Snapshot public, version-pinned game packages for the disposable browser audit."""
import json
import sys
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

ORIGIN = "https://buildplay.fun"


def get(path):
    with urlopen(ORIGIN + path, timeout=90) as response:
        return json.load(response)


def ref(game):
    return f'{game["id"]}@{game["version"]}'


def main():
    catalog = sorted(get("/games"), key=ref)
    refs = [ref(game) for game in catalog]
    if not refs or len(set(refs)) != len(refs):
        raise ValueError("Expected a nonempty catalog with unique versions")
    games = []
    for offset in range(0, len(refs), 12):
        batch = refs[offset:offset + 12]
        packages = get("/games/versions?" + urlencode({"refs": ",".join(batch)}))
        if [ref(game) for game in packages] != batch:
            raise ValueError(f"Incomplete catalog batch: {batch}")
        for game in packages:
            game.pop("client_code", None)  # /games/versions duplicates code here.
            games.append(game)
    Path(sys.argv[1]).write_text(json.dumps(games, separators=(",", ":")), encoding="utf-8")
    print(f"Snapshotted {len(games)} published games")


if __name__ == "__main__":
    main()
