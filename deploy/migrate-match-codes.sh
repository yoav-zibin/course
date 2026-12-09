#!/usr/bin/env bash
set -euo pipefail
cd /opt/game-platform
if [[ -e /etc/systemd/system/game-platform-invite-codes.timer ]]; then
  systemctl disable --now game-platform-invite-codes.timer
  systemctl stop game-platform-invite-codes.service
  rm -f /etc/systemd/system/game-platform-invite-codes.{timer,service}
  systemctl daemon-reload
fi
if [[ ! -e release-state/permanent-match-codes-v1 ]]; then
  .venv/bin/python - <<'PY'
from pathlib import Path
from game_platform.account_deletion_worker import maintenance_request
from game_platform.config import load_config

config = load_config(Path("config.json"))
maintenance_request(config)
cursor = None
checked = 0
while True:
    result = maintenance_request(config, "match-codes", **({"cursor": cursor} if cursor else {}))
    checked += result["checked"]
    cursor = result["next_cursor"]
    if not cursor:
        break
print(f"Verified permanent codes for {checked} cloud matches.")
Path("release-state/permanent-match-codes-v1").write_text(str(checked) + "\n")
PY
fi
