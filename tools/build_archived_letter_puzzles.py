"""Rebuild the portable letter and bingo boards for archived games."""
import argparse
import json

from build_archived_abstract_games import PACKAGES, piece

GAMES = ("hangman", "lingo")


def rebuild_hangman(package):
    strings = package["declarative_ui"]["strings"]
    source = (PACKAGES / "hangman_ui.js").read_text(encoding="utf-8")

    def key(color, text_color):
        return dict(shape="rect", width=44, height=40, color=color, text_color=text_color, font_size=20)

    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 356, "height": 369},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 356, "height": 369,
             "color": "#223149", "line_color": "#223149"},
            {"id": "mat", "kind": "zone", "x": 7, "y": 129, "width": 342, "height": 61,
             "color": "#2d3f57", "line_color": "#5d7089"},
        ],
        "piece_types": {
            "blank": {**piece("rect", 30, "#475c77", "#fff3dd"), "font_size": 17},
            "revealed": {**piece("rect", 30, "#f3d498", "#252e40"), "font_size": 20},
            "key": key("#f3d498", "#252e40"),
            "inactive_key": key("#42566f", "#edeced"),
            "hit_key": key("#265744", "#d9f6e7"),
            "miss_key": key("#703a3c", "#ffe4de"),
            "pip": piece("circle", 12, "#65778f", "#fff3dd"),
            "miss": piece("circle", 12, "#f49b8c", "#252e40"),
            "turn_marker": piece("circle", 7, "#f7d58a", "#252e40"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False, sort_keys=True)};\n\n" + source,
    }


def rebuild(kind, package, source):
    if kind == "hangman":
        rebuild_hangman(package)
        return
    strings = package["declarative_ui"]["strings"]
    height = 637
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 600, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 600, "height": height,
             "color": "#28374b", "line_color": "#28374b"},
            {"id": "mat", "kind": "zone", "x": 12, "y": 108, "width": 576, "height": 434,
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
