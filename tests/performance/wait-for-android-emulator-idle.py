"""Wait for Android's post-boot work to settle before measuring app startup."""

import argparse
import subprocess
import time


def cpu_ticks(adb):
    stats = subprocess.check_output([*adb, "shell", "cat", "/proc/stat"], text=True, timeout=10)
    cpu = stats.splitlines()[0].split()
    if cpu[0] != "cpu":
        raise RuntimeError("Android did not report aggregate CPU ticks")
    # Guest and guest_nice are already included in user and nice.
    ticks = list(map(int, cpu[1:9]))
    return sum(ticks), ticks[3]


def wait_for_idle(serial):
    adb = ["adb", "-s", serial]
    total, idle = cpu_ticks(adb)
    quiet_intervals = 0
    # Require six consecutive five-second samples with at least 90% CPU idle.
    # sys.boot_completed can be set while Android is still starting system apps.
    for _ in range(36):
        time.sleep(5)
        next_total, next_idle = cpu_ticks(adb)
        idle_fraction = (next_idle - idle) / (next_total - total)
        print(f"Android emulator CPU idle: {idle_fraction:.0%}", flush=True)
        quiet_intervals = quiet_intervals + 1 if idle_fraction >= 0.9 else 0
        if quiet_intervals == 6:
            return
        total, idle = next_total, next_idle
    raise RuntimeError("Android emulator CPU was not idle for 30 seconds within three minutes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--serial", required=True)
    wait_for_idle(parser.parse_args().serial)
