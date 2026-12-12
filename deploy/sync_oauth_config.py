import json
import os
from pathlib import Path
import shutil
import sys
import tempfile

config_path = Path("/opt/game-platform/config.json")
payload = json.load(sys.stdin)
providers = {
    name: {key: payload[name][key] for key in ("client_id", "client_secret", "redirect_uri")}
    for name in ("github", "discord")
}

with config_path.open() as source:
    config = json.load(source)
    oauth = config.setdefault("auth", {}).setdefault("oauth", {})
    if all(oauth.get(name) == entry for name, entry in providers.items()):
        print("OAuth configuration already current")
        sys.exit(0)

    source.seek(0)
    with tempfile.NamedTemporaryFile(
        mode="w", dir=config_path.parent, prefix="config.json.bak-", delete=False
    ) as backup:
        shutil.copyfileobj(source, backup)

oauth.update(providers)
with tempfile.NamedTemporaryFile(
    mode="w", dir=config_path.parent, prefix="config.json.tmp-", delete=False
) as output:
    try:
        json.dump(config, output, indent=2)
        output.flush()
        # Keep the reload pending across interrupted or retried deployments.
        config_path.with_name("oauth-reload.pending").touch(mode=0o600)
        os.replace(output.name, config_path)
    finally:
        Path(output.name).unlink(missing_ok=True)
print("OAUTH_CONFIG_SYNCED")
