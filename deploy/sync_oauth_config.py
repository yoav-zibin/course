import json, os, shutil, sys, time

payload_path = sys.argv[1]
with open(payload_path) as f:
    payload = json.load(f)
os.unlink(payload_path)

config_path = "/opt/game-platform/config.json"
with open(config_path) as f:
    config = json.load(f)

auth = config.setdefault("auth", {})
oauth = auth.setdefault("oauth", {})
for name in ("github", "discord"):
    entry = payload[name]
    oauth[name] = {
        "client_id": entry["client_id"],
        "client_secret": entry["client_secret"],
        "redirect_uri": entry["redirect_uri"],
    }

stamp = time.strftime("%Y%m%d%H%M%S", time.gmtime())
shutil.copy2(config_path, config_path + ".bak-" + stamp)

tmp_path = config_path + ".tmp"
with open(tmp_path, "w") as f:
    json.dump(config, f, indent=2)
os.replace(tmp_path, config_path)
print("OAUTH_CONFIG_SYNCED")
