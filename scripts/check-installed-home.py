"""Capture the installed app toolbar before and after returning to Games."""
from pathlib import Path
from runpy import run_path

NativeSmoke = run_path("frontends/portal/scripts/native-smoke.py")["NativeSmoke"]
device = NativeSmoke("fun.buildplay.debug", Path("evidence"), "adb")

def tap(label, *, dialog=False):
    device.tap_node(device.wait(label, clickable=True, scroll=dialog, dialog=dialog))

created = False
try:
    tap("Play as guest", dialog=True)
    device.tap_node(device.wait(("Display name", "Your name"), editable=True, scroll=True, dialog=True))
    device.command("shell", "input", "text", "ToolbarVerification")
    device.command("shell", "input", "keyevent", "KEYCODE_BACK")
    tap("Continue as guest", dialog=True)
    created = True
    device.wait(("Search games", "Find a game…"), timeout=55)
    tap("Menu")
    tap("Matches")
    device.wait("BuildPlay", clickable=True)
    if device.find(device.dump(), "Search games") is not None:
        raise RuntimeError("Games is still active before tapping the toolbar")
    device.capture("toolbar-before")
    tap("BuildPlay")
    device.wait(("Search games", "Find a game…"))
    device.capture("toolbar-after")
finally:
    if created:
        try:
            tap("Menu")
            tap("Account menu")
            tap("Request account deletion", dialog=True)
            tap("Confirm account deletion", dialog=True)
        except RuntimeError as error:
            print(f"Could not clean up the diagnostic guest: {error}")
