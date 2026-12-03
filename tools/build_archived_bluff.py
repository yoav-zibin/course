"""Build the archived Cheat duel and multiplayer card tables."""
import argparse
import json

from build_archived_abstract_games import PACKAGES

GAMES = {"cheat_duel": False, "cheat_bs": True}


def rebuild(package, multi, source):
    strings = package["declarative_ui"]["strings"]

    def type_for(width, height, color, **label):
        return {"shape": "rect", "width": width, "height": height, "color": color, **label}

    width, height = (620, 495) if multi else (620, 625)
    table_y, table_height = (101, 185) if multi else (156, 250)
    piece_types = {
        "chosen": type_for(80, 86, "#f5c77c"),
        "back": type_for(70, 76, "#586c80", font_size=28, text_color="#bed9d2"),
        "red": type_for(70, 76, "#fbead2", font_size=29, text_color="#a63e50"),
        "dark": type_for(70, 76, "#fbead2", font_size=29, text_color="#2c3e47"),
    }
    if multi:
        piece_types = {
            "chosen": type_for(76, 64, "#f5c77c"),
            "red": type_for(66, 54, "#fbead2", font_size=28, text_color="#a63e50"),
            "dark": type_for(66, 54, "#fbead2", font_size=28, text_color="#2c3e47"),
            "reveal_red": type_for(49, 40, "#fbead2", font_size=22, text_color="#a63e50"),
            "reveal_dark": type_for(49, 40, "#fbead2", font_size=22, text_color="#2c3e47"),
        }

    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#2c394a", "line_color": "#536471"},
            {"id": "bluff_table", "kind": "zone", "x": 12, "y": table_y, "width": 596, "height": table_height,
             "color": "#3b4d58", "line_color": "#626c76"},
        ],
        "piece_types": piece_types,
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        source_name = "archived_bluff_ui.js" if GAMES[kind] else "cheat_duel_ui.js"
        source = (PACKAGES / source_name).read_text(encoding="utf-8")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, GAMES[kind], source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
