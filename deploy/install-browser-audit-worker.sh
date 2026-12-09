#!/usr/bin/env bash
set -Eeuo pipefail
umask 022

if [[ "$EUID" -ne 0 ]]; then
    echo 'Run this installer as root on the production VM.' >&2
    exit 1
fi
repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
test "$repo" = /opt/game-platform/game_platform
if [[ -e /etc/game-platform/browser-audits.disabled ]]; then
    if systemctl cat game-platform-browser-audit.service >/dev/null 2>&1; then
        systemctl disable --now game-platform-browser-audit.service
    fi
    systemctl stop 'game-platform-browser-audit-run-*.service'
    echo 'VM Playwright chaos audits are disabled by operator policy.'
    exit 0
fi
cd /opt/game-platform
python=/opt/game-platform/.venv/bin/python
depot=/opt/buildplay-game-audit
revision=$(git -C "$repo" rev-parse HEAD)
"$python" - "$repo/static/app/version.json" "$revision" <<'PY'
import json
import sys

with open(sys.argv[1]) as artifact:
    assert json.load(artifact)["commit"] == sys.argv[2], "Portal artifact differs from the checked out revision"
PY
"$python" -m game_platform.browser_audit_worker --config config.json --check-config
install -d -m 755 "$depot" "$depot/releases" "$depot/dependencies" "$depot/browsers"
tooling_hash=$(sha256sum "$repo/package-lock.json" | cut -d' ' -f1)
tooling="$depot/dependencies/$tooling_hash"
staging=$(mktemp -d "$depot/staging.XXXXXXXX")
trap 'rm -rf -- "$staging"' EXIT

if [[ ! -x "$tooling/node_modules/.bin/playwright" ]]; then
    mkdir "$staging/dependencies"
    cp "$repo/package.json" "$repo/package-lock.json" "$staging/dependencies/"
    (
        cd "$staging/dependencies"
        npm ci --ignore-scripts --no-audit --no-fund
    )
    mv -T "$staging/dependencies" "$tooling"
fi
if [[ ! -f "$tooling/chromium-installed" ]]; then
    PLAYWRIGHT_BROWSERS_PATH="$depot/browsers" \
        "$tooling/node_modules/.bin/playwright" install --with-deps chromium
    touch "$tooling/chromium-installed"
fi

release="$depot/releases/$revision"
if [[ ! -d "$release" ]]; then
    mkdir -p "$staging/release/game_platform"
    git -C "$repo" archive "$revision" | tar -x -C "$staging/release/game_platform"
    runtime="$staging/release/game_platform"
    rm -rf -- "$runtime/static/app"
    cp -aL "$repo/static/app" "$runtime/static/app"
    ln -s "$tooling/node_modules" "$runtime/node_modules"
    chmod -R a+rX "$staging/release"
    mv -T "$staging/release" "$release"
fi

systemd-analyze verify "$repo/deploy/buildplay-audits.slice" "$repo/deploy/game-platform-browser-audit.service"
install -m 644 "$repo/deploy/buildplay-audits.slice" "$repo/deploy/game-platform-browser-audit.service" /etc/systemd/system/
ln -s "$release" "$staging/current"
mv -Tf "$staging/current" "$depot/current"
systemctl daemon-reload
systemctl enable game-platform-browser-audit.service
systemctl restart game-platform-browser-audit.service
systemctl is-active --quiet game-platform-browser-audit.service

# Retain immutable trees until their isolated Chromium processes have exited.
if [[ -z "$(systemctl list-units --no-legend --plain --state=active 'game-platform-browser-audit-run-*.service')" ]]; then
    find "$depot/releases" -mindepth 1 -maxdepth 1 -type d ! -name "$revision" -mtime +1 -exec rm -rf -- {} +
fi
