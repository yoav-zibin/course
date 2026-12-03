"""Rebuild the portable comparison and meld tables."""
import argparse
import json

from build_archived_abstract_games import PACKAGES

# Chinchón has its own presentation in its authored game package.
GAMES = ("yaniv", "tonk", "phom")


def card_type(width, height, color, **text):
    return {"shape": "rect", "width": width, "height": height, "color": color, **text}


def rebuild(package, kind, source):
    strings = package["declarative_ui"]["strings"]
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 624, "height": 582},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 624, "height": 582,
             "color": "#233c42", "line_color": "#46615d"},
            {"id": "melds", "kind": "zone", "x": 12, "y": 139, "width": 600, "height": 166,
             "color": "#344f51", "line_color": "#587375"},
        ],
        "piece_types": {
            "available": card_type(76, 84, "#95c8bb"),
            "selected": card_type(76, 84, "#efca83"),
            "back": card_type(68, 75, "#587074", font_size=28, text_color="#bad7cc"),
            "dark": card_type(68, 75, "#fbeed7", font_size=26, text_color="#2b3b45"),
            "red": card_type(68, 75, "#fbeed7", font_size=26, text_color="#a63d51"),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'kind': kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=GAMES)
    args = parser.parse_args()
    source = (PACKAGES / "archived_meld_actions_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if kind in ("tonk", "phom"):
            ui = package["declarative_ui"]
            reducer = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
            ui["ui_code"] = f"const WORDS = {json.dumps(ui['strings'], ensure_ascii=False)};\n\n" + reducer
            rules = "phom_server.js" if kind == "phom" else "tonk_rules.js"
            package["server_code"] = (PACKAGES / rules).read_text(encoding="utf-8")
        else:
            package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
