"""Rebuild the portable presentation of Star or Duell."""
import argparse
import json

from build_archived_abstract_games import PACKAGES, piece
from build_star_presentation import rebuild_star

def rebuild_duell(package):
    strings = package["declarative_ui"]["strings"]
    width, height = 612, 655
    types = {
        "goal": {**piece("rect", 62, "#a7803b"), "height": 57, "border_color": "#ffdf8c"},
        "available": {**piece("rect", 54, "#56796e"), "height": 52, "border_color": "#98e6ce"},
        "chosen": {**piece("rect", 55, "#668c77"), "height": 52, "border_color": "#ffdf8c"},
        "landing": {**piece("counter", 34, "#98e6ce", "#163a35"), "font_size": 24},
        "bend_alt": {**piece("counter", 34, "#ffdf8c", "#493614"), "font_size": 24},
        "capture": {**piece("counter", 34, "#ffac92", "#502419"), "font_size": 24},
        "crown": {**piece("counter", 19, "#ffdf8c", "#493614"), "font_size": 15},
    }
    for seat, color in enumerate(("#a9d7f4", "#ffc1b4")):
        types[f"die_{seat}"] = {**piece("dice", 45, color, "#243139"), "border_color": "#344a55"}
        types[f"key_{seat}"] = {**piece("dice", 45, color, "#594324"), "border_color": "#ffdf8c"}
    reducer = (PACKAGES / "duell_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#192e2e", "line_color": "#192e2e"},
            {"id": "main", "kind": "grid", "rows": 8, "columns": 9, "x": 9, "y": 104,
             "width": 594, "height": 480, "color": "#294541", "alternate_color": "#3e5f56",
             "line_color": "#6d9282"},
        ],
        "piece_types": types,
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n{reducer}",
    }



GAMES = {"star": rebuild_star, "duell": rebuild_duell}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    for kind in args.games:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        GAMES[kind](package)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
