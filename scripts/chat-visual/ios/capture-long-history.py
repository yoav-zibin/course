"""Take the matched iPhone's long-history screenshot on the simulator host."""

import pathlib
import plistlib
import subprocess
import sys
import time


def runner_temp(simulator: str, bundle_id: str) -> pathlib.Path:
    while True:
        result = subprocess.run(
            ["xcrun", "simctl", "get_app_container", simulator, bundle_id, "data"],
            capture_output=True,
            text=True,
        )
        if result.returncode == 0 and result.stdout.strip():
            return pathlib.Path(result.stdout.strip()) / "tmp"
        time.sleep(2)


def capture(simulator: str, folder: pathlib.Path) -> None:
    while not (folder / "chat-long-history.ready").is_file():
        time.sleep(0.2)

    # Publish only a complete frame. XCTest keeps the verified UI visible
    # until the PNG arrives or the capture fails.
    pending = folder / "chat-long-history-pending.png"
    try:
        subprocess.run(
            ["xcrun", "simctl", "io", simulator, "screenshot", str(pending)],
            check=True,
            timeout=90,
        )
        pending.replace(folder / "chat-long-history.png")
    except (OSError, subprocess.SubprocessError):
        failure = folder / "chat-long-history-error.tmp"
        failure.write_text("CoreSimulator failed to capture 08-long")
        failure.replace(folder / "chat-long-history.error")
    finally:
        pending.unlink(missing_ok=True)


if __name__ == "__main__":
    simulator, runner_info = sys.argv[1:]
    with open(runner_info, "rb") as info:
        bundle_id = plistlib.load(info)["CFBundleIdentifier"]
    capture(simulator, runner_temp(simulator, bundle_id))
