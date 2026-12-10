"""Assemble the portable scene for the archived flip and reaction games."""
import argparse
import json

from build_archived_abstract_games import PACKAGES

GAMES = {"war_open_battle": "war", "egyptian_rat_screw": "ers", "spoons": "spoons"}


def piece(shape, width, height, color, **text):
    return {"shape": shape, "width": width, "height": height, "color": color, **text}


def rebuild(package, kind, source):
    strings = package["declarative_ui"]["strings"]
    package["declarative_ui"] = {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 630, "height": 496},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 630, "height": 496,
             "color": "#273446", "line_color": "#48627a"},
            {"id": "table", "kind": "zone", "x": 12, "y": 172, "width": 606, "height": 268,
             "color": "#344a5d", "line_color": "#567187"},
        ],
        "piece_types": {
            "back": piece("rect", 81, 98, "#496881", font_size=39, text_color="#cde1d9"),
            "red": piece("rect", 81, 98, "#f5e8d2", font_size=32, text_color="#a33b50"),
            "dark": piece("rect", 81, 98, "#f5e8d2", font_size=32, text_color="#24384a"),
            "spoon_bowl": piece("circle", 29, 29, "#ebcf94"),
            "spoon_handle": piece("rect", 7, 53, "#ebcf94"),
            "spoon_taken_bowl": piece("circle", 29, 29, "#617889"),
            "spoon_taken_handle": piece("rect", 7, 53, "#617889"),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'kind':kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    reducer = (PACKAGES / "archived_reaction_cards_ui.js").read_text(encoding="utf-8")
    for game in args.games:
        if game not in GAMES:
            parser.error(f"Unknown game: {game}")
        path = PACKAGES / f"{game}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(package, GAMES[game], reducer)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
