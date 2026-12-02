"""Snapshot public, version-pinned game packages for the disposable browser audit."""
import json
import argparse
from pathlib import Path
from urllib.parse import quote, urlencode
from urllib.request import urlopen

ORIGIN = "https://buildplay.fun"


def get(path):
    with urlopen(ORIGIN + path, timeout=90) as response:
        return json.load(response)


def ref(game):
    return f'{game["id"]}@{game["version"]}'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--game', default='')
    args = parser.parse_args()
    catalog = sorted([get('/games/' + quote(args.game, safe=''))] if args.game else get("/games"), key=ref)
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
    args.output.write_text(json.dumps(games, separators=(",", ":")), encoding="utf-8")
    print(f"Snapshotted {len(games)} published games")


if __name__ == "__main__":
    main()
