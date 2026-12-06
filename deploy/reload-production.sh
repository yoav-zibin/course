#!/usr/bin/env bash
set -euo pipefail
cd /opt/game-platform/game_platform
install -d /usr/local/lib/buildplay /etc/systemd/system/game-platform.service.d
install -Dm755 deploy/slot-manager.py /usr/local/lib/buildplay/slot-manager.py
cat > /etc/systemd/system/game-platform.service.d/90-handoff.conf <<'UNIT'
[Service]
RuntimeDirectory=buildplay-handoff
RuntimeDirectoryMode=0700
NotifyAccess=all
ExecStart=
ExecStart=/usr/bin/python3 /usr/local/lib/buildplay/slot-manager.py start
ExecReload=/usr/bin/python3 /usr/local/lib/buildplay/slot-manager.py reload $MAINPID
TimeoutStartSec=300
UNIT
install -d -m 700 /run/buildplay-handoff
systemctl daemon-reload
systemctl reload-or-restart game-platform.service
