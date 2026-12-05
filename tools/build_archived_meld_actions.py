"""Rebuild the authored Yaniv, Tonk and Phỏm reducers in their packages."""
import argparse
import json

from build_archived_abstract_games import PACKAGES

GAMES = ("yaniv", "tonk", "phom")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=GAMES)
    args = parser.parse_args()
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        ui = package["declarative_ui"]
        reducer = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
        ui["ui_code"] = f"const WORDS = {json.dumps(ui['strings'], ensure_ascii=False)};\n\n" + reducer
        if kind in ("tonk", "phom"):
            rules = "phom_server.js" if kind == "phom" else "tonk_rules.js"
            package["server_code"] = (PACKAGES / rules).read_text(encoding="utf-8")
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
