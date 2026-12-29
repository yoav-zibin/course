"""Stage one scratch copy of the hosted-only progressing comparison."""

from hashlib import sha256
import os
from pathlib import Path
import shutil
import sys


BASE = {
    "base-control.py": "9268142d9c8b19065b1f380bc90bc670385b5cec2579fa2ebe8268d70bd66169",
    "collect.py": "12dd15ad793c64d2971bf22bb2f604f5fb47ee2e5b04f21786117ec0e8947724",
    "control.py": "6b0dbd1e890b30ca9f7cb335720914ae3c4e26d388a3985625cbb4103fa3bcb6",
    "evidence.py": "26ab895479c0f67d9a8bec32be867d568f6d8a256ca35449d464b7275f03e24d",
    "fixture.py": "f142810987e5c176454c9800ec6d9693c0f44b5b641bf48dbb016f48684effcc",
    "hosted-run.sh": "b9f1b9a68f297fb64d2d00231df027fff400d6a7f15e71b867fc1280d86c3bff",
    "ownership.py": "037dd3d88ccf30288d17064daba8ee99073ce2cfe1a816192886f1c03736d2fe",
    "progression.mjs": "2eb33d0e7b7a8316b3b338470f47f008c699a178e643fcc86c51090beccf73a2",
    "sample.py": "4e60c02ac8d52675671ff6fcbaa0f55186d7885a16a00b125202a39f11b409e2",
    "verify-web.py": "3ba74cc3d2c820d4945128644b6fbc020ce1473a894794ea57da75cc453c1c71",
    "web-pins.json": "3a7a695339b369bef83cfa9deebbad5001da759bcbe03cf78070087797bf02b0",
}


def replace_exact(source, old, new, *, count=1):
    if source.count(old) != count:
        raise ValueError(f"Diagnostic source anchor changed: {old.splitlines()[0]}")
    return source.replace(old, new)


def hosted_runner(source):
    source = replace_exact(source, "aligned-hidden-v1", "dispatcher-pair-v1")
    source = replace_exact(source, "    stationary|progression) seconds=2580 ;;", "    progression) seconds=2580 ;;")
    source = replace_exact(source, 'node_bin=$2\n', 'node_bin=$2\npreload=$3\n')
    source = replace_exact(source, 'exec "$node_bin" audit/blind-play-host.mjs',
                           'exec "$node_bin" --require "$preload" audit/blind-play-host.mjs')
    source = replace_exact(source, '    /usr/bin/bash "$target/held.sh" "$target" "$node_bin"',
                           '''    --setenv=GITHUB_ACTIONS=true --setenv=RUNNER_ENVIRONMENT=github-hosted \\
    --setenv="RUNNER_TEMP=$RUNNER_TEMP" \\
    --setenv="BLIND_MEMORY_DISPATCHER_ARM=$BLIND_MEMORY_DISPATCHER_ARM" \\
    --setenv="BLIND_MEMORY_NODE_SAMPLE=$target/node-memory.jsonl" \\
    /usr/bin/bash "$target/held.sh" "$target" "$node_bin" "$src/dispatcher-preload.cjs"''')
    return replace_exact(source, '>"$3/request.fifo" <"$3/response.fifo"',
                         '3>"$3/request.fifo" <"$3/response.fifo"')


def actor_generator(source):
    return replace_exact(source, '    generated.write_text(source)', '''
    # The former inherited stdout descriptor could remain open while the
    # actor awaited the host's reply to EOF. Both comparison arms use a
    # dedicated, auto-closing FIFO descriptor and await its actual closure.
    source = replace_exact(source, "import {once} from 'node:events';",
                           "import {once} from 'node:events';\\n"
                           "import {createWriteStream} from 'node:fs';")
    writer = "const requests = createWriteStream(null, {fd: 3, autoClose: true});"
    source = replace_exact(source, "  const scope = path.dirname(output);",
                           "  " + writer + "\\n"
                           "  let requestClosed;\\n"
                           "  function closeRequests() {\\n"
                           "    if (!requestClosed) {\\n"
                           "      requestClosed = once(requests, 'close');\\n"
                           "      requests.end();\\n"
                           "    }\\n"
                           "    return requestClosed;\\n"
                           "  }\\n"
                           "  const scope = path.dirname(output);")
    source = replace_exact(source, "process.stdout.write(activeCommand", "requests.write(activeCommand")
    source = replace_exact(source, "once(process.stdout, 'drain'", "once(requests, 'drain'")
    if source.count("process.stdout.end();") != 4:
        raise ValueError("Expected four archived actor close paths")
    source = source.replace("process.stdout.end();", "await closeRequests();")
    generated.write_text(source)''')


def sampler(source):
    return replace_exact(source, '                row.update(marker=marker, marker_sha256=digest)', '''
                with (directory / "node-memory.jsonl").open() as telemetry:
                    leader = json.loads(telemetry.readline())
                host = leader["pid"]
                if (leader["phase"] != "start" or process_birth(host) != leader["birth"]
                        or cgroup_of(host) != group or row["process_count_and_rss_kib"]["node"][0] != 1):
                    raise ValueError("Node telemetry is not from the sole owned host")
                row.update(marker=marker, marker_sha256=digest,
                           node_pid=host, node_birth=leader["birth"])''')


def main():
    runner = Path(os.environ["RUNNER_TEMP"]).resolve(strict=True)
    target = Path(sys.argv[1]).resolve()
    arm = os.environ["BLIND_MEMORY_DISPATCHER_ARM"]
    if (target != runner / "diagnostic-source" or arm not in {"stock", "bounded"}
            or os.environ.get("GITHUB_ACTIONS") != "true"
            or os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted"
            or os.environ.get("GITHUB_REF") != "refs/heads/codex/paired-review-systemd-255"):
        raise ValueError("Expected an isolated hosted comparison")

    here = Path(__file__).resolve().parent
    base = here.parent / "blind-memory"
    target.mkdir()
    for member, expected in BASE.items():
        original = base / member
        if original.is_symlink() or sha256(original.read_bytes()).hexdigest() != expected:
            raise ValueError(f"Archived diagnostic source differs: {member}")
        shutil.copyfile(original, target / member)
    transforms = {
        "hosted-run.sh": hosted_runner,
        "control.py": actor_generator,
        "fixture.py": lambda source: replace_exact(source, "aligned-hidden-v1", "dispatcher-pair-v1"),
        "sample.py": sampler,
        "collect.py": lambda source: replace_exact(source, '"verified.json", "web-authority.json",',
                                                  '"verified.json", "web-authority.json", "node-memory.jsonl",'),
    }
    for member, transform in transforms.items():
        path = target / member
        path.write_text(transform(path.read_text()))
    shutil.copyfile(here / "dispatcher-preload.cjs", target / "dispatcher-preload.cjs")


if __name__ == "__main__":
    main()
