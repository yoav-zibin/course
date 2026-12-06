"""Let public requests wait briefly while the production listener changes hands."""

import os
from pathlib import Path
import shutil
import subprocess
import tempfile

path = Path("/etc/caddy/Caddyfile")
original = path.read_text()
directive = "    reverse_proxy 127.0.0.1:8000"
replacement = directive + " {\n        lb_try_duration 15s\n    }"

if replacement not in original:
    # Touch only the known single-upstream directive. Preserve site-specific
    # TLS, CORS, ownership and permissions from the VM's configuration.
    if original.splitlines().count(directive) != 1:
        print("Leaving custom Caddy routing in place")
    else:
        with tempfile.TemporaryDirectory(dir=path.parent) as directory:
            candidate = Path(directory) / "Caddyfile"
            shutil.copy2(path, candidate)
            candidate.write_text(original.replace(directive + "\n", replacement + "\n"))
            subprocess.run(["caddy", "validate", "--adapter", "caddyfile", "--config", candidate], check=True)
            backup = Path(directory) / "original"
            os.link(path, backup)
            os.chown(candidate, path.stat().st_uid, path.stat().st_gid)
            os.replace(candidate, path)
            try:
                subprocess.run(["systemctl", "reload", "caddy"], check=True)
            except subprocess.CalledProcessError:
                os.replace(backup, path)
                raise
