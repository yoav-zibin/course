"""Use the sealed transport generator, then switch just the synthetic workload."""
import hashlib
import sys
from pathlib import Path
from runpy import run_path

BASE_CONTROL_SHA = "9268142d9c8b19065b1f380bc90bc670385b5cec2579fa2ebe8268d70bd66169"


def replace_exact(source, old, new):
    if source.count(old) != 1:
        raise ValueError("Exact stationary source anchor changed")
    return source.replace(old, new)


def main():
    folder = Path(__file__).resolve().parent
    base = folder / "base-control.py"
    if hashlib.sha256(base.read_bytes()).hexdigest() != BASE_CONTROL_SHA:
        raise ValueError("Independent transport generator mismatch")
    audit = Path(sys.argv[1]).resolve(strict=True)
    generated = audit / "blind-memory-control.mjs"
    if generated.exists():
        raise ValueError("A fresh diagnostic hosted checkout is required")
    run_path(str(base), run_name="__main__")
    source = generated.read_text()
    source = replace_exact(source, "import {perform} from './blind-play-host.mjs';",
                           "import {perform} from './blind-play-host.mjs';\n"
                           "import {playProgression} from './blind-memory-progression.mjs';")
    # The progression reducer is deliberately long. The old seven-move
    # walkthrough is retained in the catalog but never entered by this tool.
    source = replace_exact(source, "    if (mode === 'pass_and_play') {\n      stage = 'walkthrough';",
                           "    if (mode === 'pass_and_play' && !progression) {\n      stage = 'walkthrough';")
    source = replace_exact(source, "const [catalog, output] = process.argv.slice(2);",
                           "const [catalog, output] = process.argv.slice(2);\nconst progression = true;")
    source = replace_exact(source,
                           "    if (mode === 'pass_and_play') assert(events.some(event => event.kind === 'walkthrough_finished'));",
                           "    assert(!events.some(event => event.kind === 'walkthrough_finished'));")
    begin = "    stage = 'settled stationary capture control';"
    end = "    assert(finished, `No finished board for ${mode}`);"
    if source.count(begin) != 1 or source.count(end) != 1:
        raise ValueError("Stationary experiment boundaries changed")
    start = source.index(begin)
    stop = source.index(end, start) + len(end)
    source = (source[:start] + "    stage = 'long synthetic progress';\n"
              "    await playProgression({observe, tap, output, evidence});" + source[stop:])
    with (audit / "blind-memory-progression.mjs").open("xb") as target:
        target.write((folder / "progression.mjs").read_bytes())
    generated.write_text(source)


if __name__ == "__main__":
    main()
