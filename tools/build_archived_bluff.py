"""Build the archived Cheat duel and multiplayer card tables."""
import argparse
import json

from build_archived_abstract_games import PACKAGES

GAMES = {"cheat_duel": False, "cheat_bs": True}


def rebuild(package, multi, source):
    strings = package["declarative_ui"]["strings"]

    def type_for(width, height, color, **label):
        return {"shape": "rect", "width": width, "height": height, "color": color, **label}

    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 620, "height": 600},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 620, "height": 600,
             "color": "#2c394a", "line_color": "#536471"},
            {"id": "bluff_table", "kind": "zone", "x": 12, "y": 151, "width": 596, "height": 230,
             "color": "#3b4d58", "line_color": "#626c76"},
        ],
        "piece_types": {
            "chosen": type_for(72, 78, "#f5c77c"),
            "back": type_for(62, 69, "#586c80", font_size=28, text_color="#bed9d2"),
            "red": type_for(62, 69, "#fbead2", font_size=24, text_color="#a63e50"),
            "dark": type_for(62, 69, "#fbead2", font_size=24, text_color="#2c3e47"),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'multi': multi})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_bluff_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, GAMES[kind], source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
