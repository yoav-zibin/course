"""Derive the same compatibility key for a TestFlight build and OTA update."""

import hashlib
import json
import os
from pathlib import Path
import subprocess


repo = Path(__file__).resolve().parents[3]
portal = b"frontends/portal/"
bundle_only = (portal + b"src/", portal + b"e2e/", portal + b"tests/")
ignored = {portal + b"README.md", portal + b"index.ts"}

# Hash committed inputs so generated native projects, signing material, and
# per-run Apple build numbers cannot make the same revision incompatible.
tree = subprocess.check_output(
    ["git", "ls-tree", "-rz", "HEAD", "--", "frontends/portal", ".github/workflows/portal-apps.yml"],
    cwd=repo,
)
settings = {
    key: os.environ.get(key, "")
    for key in (
        "IOS_PORTAL_BUNDLE_ID",
        "IOS_GOOGLE_CLIENT_ID",
        "BUILDPLAY_IOS_PUSH_ENABLED",
        "EXPO_PUBLIC_API_URL",
        "EXPO_PUBLIC_EAS_PROJECT_ID",
    )
}
digest = hashlib.sha256(json.dumps(settings, sort_keys=True).encode())
for entry in tree.split(b"\0"):
    if entry:
        path = entry.split(b"\t", 1)[1]
        if path not in ignored and not path.startswith(bundle_only):
            digest.update(entry + b"\0")
print(f"buildplay-ios-{digest.hexdigest()}")
