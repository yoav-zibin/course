#!/usr/bin/env python3
"""Install the daily Cloud Logging repair timer for the signed-in Codex user."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import uuid


UNIT = "buildplay-server-error-review"
REVIEW = Path(__file__).resolve().with_name("server-error-review.py")


def unit_arg(value):
    return json.dumps(str(value).replace("%", "%%").replace("$", "$$"), ensure_ascii=False)


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", required=True)
    parser.add_argument("--thread-id", required=True, type=uuid.UUID)
    parser.add_argument("--state-dir", type=Path,
                        default=Path.home() / ".local/share/buildplay-game-server-bugs")
    args = parser.parse_args()
    state = args.state_dir.resolve()
    state.mkdir(mode=0o700, parents=True, exist_ok=True)
    state.chmod(0o700)
    working_directory = str(REVIEW.parents[2]).replace("%", "%%")
    directory = Path.home() / ".config/systemd/user"
    directory.mkdir(parents=True, exist_ok=True)
    service = directory / f"{UNIT}.service"
    timer = directory / f"{UNIT}.timer"
    command = " ".join(unit_arg(value) for value in (
        REVIEW, "--state-dir", state, "--project", args.project, "--thread-id", args.thread_id,
    ))
    service.write_text(
        "[Unit]\nDescription=Review production BuildPlay server errors\n"
        "Wants=network-online.target codex-remote-control.service\n"
        "After=network-online.target codex-remote-control.service\n\n"
        f"[Service]\nType=oneshot\nWorkingDirectory={working_directory}\n"
        f"ExecStart=/usr/bin/python3 {command}\nTimeoutStartSec=180\nUMask=0077\n"
    )
    timer.write_text(
        "[Unit]\nDescription=Review production BuildPlay server errors daily at 07:00 UTC\n\n"
        "[Timer]\nOnCalendar=*-*-* 07:00:00 UTC\nPersistent=true\n"
        f"Unit={service.name}\n\n[Install]\nWantedBy=timers.target\n"
    )
    subprocess.run(["systemd-analyze", "--user", "verify", str(service), str(timer)], check=True)
    subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
    subprocess.run(["systemctl", "--user", "enable", "--now", timer.name], check=True)
    subprocess.run(["systemctl", "--user", "list-timers", timer.name, "--no-pager"], check=True)


if __name__ == "__main__":
    main()
