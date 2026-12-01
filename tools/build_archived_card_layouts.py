"""Render the archived Golf, Cabo and Schwimmen card layouts."""
import argparse
import json

from build_archived_abstract_games import PACKAGES

GAMES = {"golf_face_up_columns": "golf", "cabo": "cabo", "schwimmen": "schwimmen"}


def box(width, height, color, **text):
    return {"shape": "rect", "width": width, "height": height, "color": color, **text}


def rebuild(package, kind, source):
    strings = package["declarative_ui"]["strings"]
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 630, "height": 613},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 630, "height": 613,
             "color": "#243c3d", "line_color": "#4e6965"},
            {"id": "felt", "kind": "zone", "x": 12, "y": 195, "width": 606, "height": 359,
             "color": "#35544e", "line_color": "#5f7c6d"},
        ],
        "piece_types": {
            "available": box(78, 88, "#8bcbbd"),
            "selected": box(78, 88, "#ffd082"),
            "back": box(66, 78, "#546e77", font_size=31, text_color="#b8d4c9"),
            "dark": box(66, 78, "#fff0d9", font_size=25, text_color="#283a45"),
            "red": box(66, 78, "#fff0d9", font_size=25, text_color="#a83c50"),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'kind': kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    reducer = (PACKAGES / "archived_card_layouts_ui.js").read_text(encoding="utf-8")
    for game in args.games:
        if game not in GAMES:
            parser.error(f"Unknown game: {game}")
        path = PACKAGES / f"{game}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, GAMES[game], reducer)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
