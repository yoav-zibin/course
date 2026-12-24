"""Run one blind Portal host in the existing VM browser-audit slice."""
import argparse
import json
import os
from pathlib import Path
import pwd
import re
import secrets
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent.parent
DEPOT = Path("/opt/buildplay-game-audit")
WEB = Path("/opt/game-platform/game_platform/static/app")
PYTHON = Path("/opt/game-platform/.venv")
CATALOG_LIMIT = 2_000_000
DEFAULT_TASK_LIMIT = 192
AUDIT_SLICE = "buildplay-audits.slice"
WIDE_SLICE = "buildplay-wideaudits.slice"
WIDE_UNIT = "buildplay-blind-play-wide"
WIDE_PARENT_TASK_LIMIT = 352
SYSTEM_UNIT_ROOT = Path("/etc/systemd/system")
CGROUP_ROOT = Path("/sys/fs/cgroup")
RUNTIME_FILES = (
    "deploy/retain_portal_entry_scripts.py",
    "schemas/declarative-ui.schema.json",
    "static/avatars/manifest.json",
    "static/avatars/shop/catalog.json",
    "static/backgrounds/catalog.json",
    "static/shared/device-storage.js",
    "frontends/portal/assets/shop-collections.json",
    "locales/en.json",
)


def browser_task_limit(setup, catalog):
    """Reserve extra Chromium threads only for a complete larger online roster."""
    if not isinstance(setup, dict) or setup.get("mode") != "multiplayer":
        return DEFAULT_TASK_LIMIT
    players = setup.get("players")
    if type(players) is not int or not 7 <= players <= 10:
        return DEFAULT_TASK_LIMIT
    width, height, mobile = setup.get("width", 390), setup.get("height", 844), setup.get("mobile", True)
    if (type(width) is not int or not 300 <= width <= 1920 or type(height) is not int
            or not 300 <= height <= 1200 or type(mobile) is not bool):
        return DEFAULT_TASK_LIMIT
    seats = setup.get("allowed_seats")
    if (not isinstance(seats, list) or any(type(seat) is not int for seat in seats)
            or seats != list(range(1, players + 1))):
        return DEFAULT_TASK_LIMIT
    if not isinstance(catalog, list) or len(catalog) != 1 or not isinstance(catalog[0], dict):
        return DEFAULT_TASK_LIMIT
    [game] = catalog
    game_id, version = game.get("id"), game.get("version")
    if (not isinstance(game_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,96}", game_id)
            or type(version) is not int or not 1 <= version < 2**53):
        return DEFAULT_TASK_LIMIT
    counts = game.get("allowed_player_counts")
    modes = game.get("supported_match_kinds")
    if (game.get("renderer_type") != "declarative" or not isinstance(counts, list)
            or any(type(count) is not int for count in counts) or players not in counts
            or (modes is not None and (not isinstance(modes, list) or "multiplayer" not in modes))):
        return DEFAULT_TASK_LIMIT
    return DEFAULT_TASK_LIMIT + 32 * (players - 6)


def slice_properties(name, keys):
    result = subprocess.check_output(
        ["/usr/bin/systemctl", "show", name, *(f"--property={key}" for key in keys)],
        text=True,
    )
    return dict(line.split("=", 1) for line in result.splitlines() if "=" in line)


def require_wide_slice(task_limit):
    policy = {
        "FragmentPath": str(SYSTEM_UNIT_ROOT / WIDE_SLICE),
        "DropInPaths": "",
        "TasksMax": str(WIDE_PARENT_TASK_LIMIT),
        "MemoryMax": str(1536 * 1024**2),
        "MemorySwapMax": "0",
        "CPUQuotaPerSecUSec": "500ms",
        "CPUWeight": "10",
        "IOWeight": "10",
    }
    try:
        settings = slice_properties(WIDE_SLICE, policy)
        parent = slice_properties("buildplay.slice", ("TasksMax",))
        if settings != policy or (parent["TasksMax"] != "infinity" and int(parent["TasksMax"]) < task_limit):
            raise ValueError
        # If these cgroups are already materialized, check kernel ceilings as well.
        for cgroup in (CGROUP_ROOT / "buildplay.slice", CGROUP_ROOT / "buildplay.slice" / WIDE_SLICE):
            limit_file = cgroup / "pids.max"
            if limit_file.is_file():
                ceiling = limit_file.read_text().strip()
                if ceiling != "max" and int(ceiling) < task_limit:
                    raise ValueError
    except (OSError, subprocess.CalledProcessError, KeyError, ValueError) as exc:
        raise ValueError("The managed wide audit slice is unavailable or its resource policy differs.") from exc


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("setup", type=Path)
    parser.add_argument("evidence", type=Path)
    parser.add_argument("--portal-app", type=Path, default=WEB)
    args = parser.parse_args()
    os.umask(0o077)
    setup = json.loads(args.setup.read_text(encoding="utf-8"))
    catalog = (args.setup.resolve().parent / setup["catalog"]).resolve(strict=True)
    with catalog.open("rb") as source:
        catalog_bytes = source.read(CATALOG_LIMIT + 1)
    if len(catalog_bytes) > CATALOG_LIMIT:
        parser.error("The catalog exceeds the browser host size limit")
    try:
        catalog_data = json.loads(catalog_bytes)
    except (UnicodeDecodeError, ValueError):
        parser.error("The catalog is not valid JSON")
    task_limit = browser_task_limit(setup, catalog_data)
    audit_slice = AUDIT_SLICE
    if task_limit > DEFAULT_TASK_LIMIT:
        try:
            require_wide_slice(task_limit)
        except ValueError as exc:
            parser.error(str(exc))
        active_hosts = subprocess.check_output(
            ["/usr/bin/systemctl", "list-units", "buildplay-blind-play-*.service",
             "--state=active,activating,deactivating", "--plain", "--no-legend", "--no-pager"],
            text=True,
        )
        if active_hosts.strip():
            parser.error("An existing blind browser host must exit before the wide browser launches")
        audit_slice = WIDE_SLICE
    evidence = args.evidence.absolute()
    if evidence.exists() or not evidence.parent.is_dir() or os.getuid() == 0:
        parser.error("Run as the operator with a new evidence directory and an existing parent")
    required = [name for name in RUNTIME_FILES if not (ROOT / name).is_file()]
    if required:
        parser.error("The checkout is missing Portal runtime files: " + ", ".join(required))
    # Create the ignored target under the checkout owner before systemd lays
    # out nested bind mounts. Do not let the service manager create it as root.
    (ROOT / "static/app").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="blind-play-launch-") as temp:
        work = Path(temp)
        incoming = work / "input"
        outgoing = work / "output"
        incoming.mkdir()
        outgoing.mkdir()
        settings = {**setup, "catalog": "catalog.json"}
        (incoming / "setup.json").write_text(json.dumps(settings), encoding="utf-8")
        (incoming / "catalog.json").write_bytes(catalog_bytes)
        unit = WIDE_UNIT if audit_slice == WIDE_SLICE else "buildplay-blind-play-" + secrets.token_hex(12)
        # Only the isolated checkout, public renderer assets, synthetic
        # catalog and a fresh output directory are mounted for the host.
        mounts = [
            (ROOT, "/run/blind/repo"),
            (args.portal_app.resolve(strict=True), "/run/blind/repo/static/app"),
            (PYTHON.resolve(strict=True), "/run/blind/venv"),
            ((DEPOT / "current/game_platform/node_modules").resolve(strict=True), "/run/blind/node"),
            ((DEPOT / "browsers").resolve(strict=True), "/run/blind/browsers"),
            (incoming, "/run/blind/input"),
        ]
        if any(any(char.isspace() or char in ':\\' for char in str(source)) for source, _ in mounts):
            parser.error("The VM host requires launch paths without systemd mount separators")
        operator = pwd.getpwuid(os.getuid()).pw_name
        command = [
            "/usr/bin/sudo", "-n", "/usr/bin/systemd-run", "--quiet", "--wait", "--pipe", "--collect",
            f"--unit={unit}", f"--slice={audit_slice}",
            f"--uid={operator}", "--working-directory=/run/blind/repo",
            "--property=Type=exec", "--property=PrivateNetwork=yes", "--property=PrivateIPC=yes",
            "--property=PrivateDevices=yes", "--property=ProtectSystem=strict", "--property=ProtectHome=yes",
            "--property=ProtectKernelTunables=yes", "--property=ProtectKernelModules=yes",
            "--property=ProtectControlGroups=yes", "--property=NoNewPrivileges=yes",
            "--property=TemporaryFileSystem=/opt/game-platform:ro /tmp:size=512M,mode=1777 /dev/shm:size=64M,mode=1777",
            "--property=InaccessiblePaths=-/run/credentials -/run/user -/run/systemd/private "
            "-/run/dbus/system_bus_socket -/run/docker.sock /etc/game-platform",
            "--property=RuntimeMaxSec=10800", "--property=MemoryMax=1536M", "--property=MemorySwapMax=0",
            f"--property=TasksMax={task_limit}", "--property=Nice=15", "--property=IOSchedulingClass=idle",
            f"--property=BindPaths={outgoing}:/run/blind/output",
            "--property=BindReadOnlyPaths=" + " ".join(f"{source}:{target}" for source, target in mounts),
            "--setenv=HOME=/tmp", "--setenv=E2E_PYTHON=/run/blind/venv/bin/python",
            "--setenv=NODE_PATH=/run/blind/node", "--setenv=NODE_OPTIONS=",
            "--setenv=PLAYWRIGHT_BROWSERS_PATH=/run/blind/browsers",
            "/usr/bin/node", "/run/blind/repo/audit/blind-play-host.mjs",
            "/run/blind/input/setup.json", "/run/blind/output/receipt",
        ]
        try:
            result = subprocess.run(command, check=False)
        finally:
            receipt = outgoing / "receipt"
            if receipt.is_dir():
                shutil.copytree(receipt, evidence)
        return result.returncode


if __name__ == "__main__":
    raise SystemExit(main())
