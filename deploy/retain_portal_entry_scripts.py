"""Keep the previous Portal's immutable entry scripts available for open tabs."""

import json
import os
from pathlib import Path
import re
import sys

ENTRY_PREFIX = "/static/app/"
HASHED_SCRIPT = re.compile(r"_expo/static/js/web/[a-zA-Z0-9_.-]+-[a-f0-9]{16,64}\.js")


def entry_scripts(manifest: Path) -> list[str]:
    if not manifest.is_file():
        return []
    return [
        url for url in json.loads(manifest.read_text())["scripts"]
        if url.startswith(ENTRY_PREFIX) and HASHED_SCRIPT.fullmatch(url.removeprefix(ENTRY_PREFIX))
    ]


def retain_entry_scripts(active_app: Path, next_app: Path) -> None:
    current = entry_scripts(next_app / "entry.json")
    previous = entry_scripts(active_app / "entry.json")
    if set(previous) == set(current):
        # Backend-only deployments can produce the same web build. Keep its
        # previous distinct generation across those deployments too.
        previous = entry_scripts(active_app / "previous-entry.json")

    retained = []
    for url in previous:
        if url in current:
            continue
        relative = url.removeprefix(ENTRY_PREFIX)
        source = active_app / relative
        if source.is_symlink() or not source.is_file():
            continue
        target = next_app / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        try:
            os.link(source, target, follow_symlinks=False)
        except FileExistsError:
            pass
        retained.append(url)
    (next_app / "previous-entry.json").write_text(json.dumps({"scripts": retained}))


if __name__ == "__main__":
    retain_entry_scripts(Path(sys.argv[1]), Path(sys.argv[2]))
