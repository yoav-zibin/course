"""Rebuild stone-placement and marble layouts from checked-in packages."""
import argparse
import json

from build_archived_abstract_games import PACKAGES, piece

GAMES = ("gonnect", "boku", "twixt", "y")


def rebuild(kind, package, source):
    boku = kind == "boku"
    gonnect = kind == "gonnect"
    unit, columns = {"boku": (48, 10), "gonnect": (42, 13), "twixt": (46, 12), "y": (84, 6)}[kind]
    surface = {"boku": "#745359", "gonnect": "#b79063", "twixt": "#4b564f", "y": "#69565c"}[kind]
    left, top = 22, 126
    if boku:
        # Canonical hole order is row-major over the archived axial coordinates.
        cells = [{"x": 270 + unit * (q + r / 2), "y": 260 + unit * .86 * r}
                 for r in range(-5, 6) for q in range(-5, 5) if -4 <= -q-r <= 5]
    elif kind == "y":
        cells = [{"x": 278.5 + unit * (i - row / 2), "y": 79 + unit * .84 * row}
                 for row in range(6) for i in range(row + 1)]
    else:
        padding = (557 - columns * unit) / 2
        cells = [{"x": padding + (i % columns + .5) * unit, "y": padding + (i // columns + .5) * unit}
                 for i in range(columns ** 2)]
    board = {"kind": kind, "unit": unit, "columns": columns, "cells": cells, "left": left, "top": top}
    strings = package["declarative_ui"]["strings"]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 601, "height": 704, "camera_controls": True},
        "boards": [
            {"id": "backdrop", "kind": "free", "x": 0, "y": 0, "width": 601, "height": 704,
             "color": "#333042" if boku else "#282d33", "line_color": "#333042"},
            {"id": "play", "kind": "free", "x": left, "y": top, "width": 557, "height": 557,
             "color": surface, "line_color": "#d7bd8f"},
        ],
        "piece_types": {
            "tile": piece("hex", unit, "#836c79", "#b18c8c"),
            "blocked": piece("hex", unit, "#493b50", "#e6aa9b"),
            "first": piece("circle", unit * .82, "#35333e" if gonnect else "#f6d796", "#50404a"),
            "second": piece("circle", unit * .82, "#faf0d7" if gonnect else "#c66c66", "#704952"),
            "hole": piece("circle", unit * .26, "#65736c", "#a0a691"),
            "last": piece("circle", unit * .25, "#bd8d4e" if boku else "#cb934b"),
            "remove": piece("circle", unit * .90, "#00000000", "#ffe5a3"),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(board)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 180},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=GAMES, choices=GAMES)
    args = parser.parse_args()
    source = (PACKAGES / "archived_stone_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
