"""Keep the previous Portal's immutable entry scripts available for open tabs."""

import json
import os
from pathlib import Path
import re
import sys

ENTRY_PREFIX = "/static/app/"
HASHED_SCRIPT = re.compile(r"_expo/static/js/web/[a-zA-Z0-9_.-]+-[a-f0-9]{16,64}\.js")


def retain_entry_scripts(active_app: Path, next_app: Path) -> None:
    manifest = active_app / "entry.json"
    if not manifest.is_file():
        return

    # Use only the original entry manifest. Files retained from older deployments
    # are not listed there, so they cannot accumulate across later rollouts.
    for url in json.loads(manifest.read_text())["scripts"]:
        relative = url.removeprefix(ENTRY_PREFIX)
        if not url.startswith(ENTRY_PREFIX) or not HASHED_SCRIPT.fullmatch(relative):
            continue
        source = active_app / relative
        if source.is_symlink() or not source.is_file():
            continue
        target = next_app / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        try:
            os.link(source, target, follow_symlinks=False)
        except FileExistsError:
            # An unchanged entry script already ships in the new artifact.
            pass


if __name__ == "__main__":
    retain_entry_scripts(Path(sys.argv[1]), Path(sys.argv[2]))
