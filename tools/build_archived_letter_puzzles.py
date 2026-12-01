"""Rebuild the portable letter and bingo boards for archived games."""
import argparse
import json

from build_archived_abstract_games import PACKAGES, piece

GAMES = ("hangman", "lingo")


def rebuild(kind, package, source):
    hangman = kind == "hangman"
    strings = package["declarative_ui"]["strings"]
    height = 482 if hangman else 637
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 600, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 600, "height": height,
             "color": "#28374b", "line_color": "#28374b"},
            {"id": "mat", "kind": "zone", "x": 12, "y": 108, "width": 576, "height": 122 if hangman else 434,
             "color": "#435269", "line_color": "#796e77"},
        ],
        "piece_types": {
            "blank": piece("rect", 51, "#647087", "#ead6b5"),
            "right": piece("rect", 51, "#f3d498", "#343c50"),
            "key": piece("rect", 45, "#ecd9b3", "#343c50"),
            "used_key": piece("rect", 45, "#78869c", "#ecd9b3"),
            "pip": piece("circle", 20, "#748399", "#f6dbb2"),
            "miss": piece("circle", 20, "#d28377", "#f6dbb2"),
            "letter_guess": piece("rect", 43, "#99a7b7", "#333d55"),
            "exact_guess": piece("rect", 43, "#da907f", "#f9e1bd"),
            "near_guess": piece("circle", 43, "#efd29a", "#404252"),
            "number": {**piece("rect", 30, "#d4d5c1"), "font_size": 15},
            "number_hit": {**piece("circle", 30, "#a1d4b6", "#233b41"), "font_size": 15},
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'mode': kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_letter_puzzle_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        path = PACKAGES / (kind + ".json")
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
