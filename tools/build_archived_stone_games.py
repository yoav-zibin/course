"""Rebuild stone-placement and marble layouts from checked-in packages."""
import argparse
import json

from build_archived_abstract_games import PACKAGES, piece
from build_y_presentation import rebuild_y

GAMES = ("gonnect", "boku", "twixt", "y")


def rebuild_boku(package):
    unit = 48
    width, height = 496, 582
    # Match the server's axial coordinates and row-major hole order.
    axial = [(q, r) for r in range(-5, 6) for q in range(-5, 5) if -4 <= -q - r <= 5]
    cells = [{"x": width / 2 + unit * (q + r / 2 + .5),
              "y": 351 + unit * .866 * r} for q, r in axial]
    lines = []
    for axis in (lambda q, r: r, lambda q, r: q, lambda q, r: q + r):
        groups = {}
        for index, (q, r) in enumerate(axial):
            groups.setdefault(axis(q, r), []).append(index)
        lines.extend(groups.values())

    def marble(size, fill, border, text_color="#fff1d3"):
        return {**piece("circle", size, fill, text_color), "border_color": border}

    strings = package["declarative_ui"]["strings"]
    source = (PACKAGES / "boku_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [{"id": "play", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
                    "color": "#4f362a", "line_color": "#4f362a"}],
        "piece_types": {
            "hole": marble(27, "#36251e", "#9e7555"),
            "legal_hole": marble(30, "#36251e", "#ebc490"),
            "first": marble(35, "#18191d", "#85828a"),
            "second": marble(35, "#fff3dd", "#bca58b"),
            "blocked": marble(30, "#6e3a36", "#ffaf9f"),
            "last": marble(10, "#f8be52", "#33261b"),
            "capture_ring": marble(42, "#00000000", "#ffae60"),
            "winning_ring": marble(42, "#00000000", "#b6ef9d"),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(dict(cells=cells, lines=lines))};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 180},
    }


def rebuild_gonnect(package):
    unit, columns = 40, 13
    width, height = 578, 718
    size, left, top = 546, 16, 155
    cells = [{"x": 33 + i % columns * unit, "y": 33 + i // columns * unit}
             for i in range(columns ** 2)]
    board = {"unit": unit, "columns": columns, "cells": cells, "left": left, "top": top}
    strings = package["declarative_ui"]["strings"]
    source = (PACKAGES / "gonnect_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "backdrop", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#282d33", "line_color": "#282d33"},
            {"id": "play", "kind": "free", "x": left, "y": top, "width": size, "height": size,
             "color": "#bd9566", "line_color": "#d7bd8f"},
        ],
        "piece_types": {
            "first": {**piece("circle", 33, "#24232b"), "border_color": "#17151b"},
            "second": {**piece("circle", 33, "#fff3dc"), "border_color": "#70573d"},
            "last": {**piece("circle", 12, "#ffd871"), "border_color": "#513b1c"},
            "winning": {**piece("circle", 27, "#00000000"), "border_color": "#d58016"},
            "legal": piece("circle", 9, "#4e3525"),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(board)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 180},
    }


def rebuild(kind, package, source):
    if kind == "boku":
        rebuild_boku(package)
        return
    if kind == "y":
        rebuild_y(package)
        return

    if kind == "gonnect":
        rebuild_gonnect(package)
        return

    unit, columns = 46, 12
    surface = "#4b564f"
    left, top = 22, 126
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
             "color": "#282d33", "line_color": "#333042"},
            {"id": "play", "kind": "free", "x": left, "y": top, "width": 557, "height": 557,
             "color": surface, "line_color": "#d7bd8f"},
        ],
        "piece_types": {
            "tile": piece("hex", unit, "#836c79", "#b18c8c"),
            "blocked": piece("hex", unit, "#493b50", "#e6aa9b"),
            "first": piece("circle", unit * .82, "#f6d796", "#50404a"),
            "second": piece("circle", unit * .82, "#c66c66", "#704952"),
            "hole": piece("circle", unit * .26, "#65736c", "#a0a691"),
            "last": piece("circle", unit * .25, "#cb934b"),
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
