"""Rebuild the archived ice, pasture, and connection-game boards."""
import argparse
import json
import math

from build_archived_abstract_games import LOCALES, PACKAGES, piece

GAMES = {
    "hey_thats_my_fish": "fish",
    "battle_sheep": "sheep",
    # Havannah keeps its rules-specific presentation in its game package.
}
STYLES = {
    "fish": ("#153443", "#203e51", "#42687d", "#e3f4f6", "#a9dced", "#e8ffff"),
    "sheep": ("#233d32", "#345340", "#65866c", "#f7f0d5", "#cfe6bc", "#fff1c5"),
    "havannah": ("#34354d", "#434664", "#6a698e", "#f1ecff", "#cbc5ea", "#eee4ff"),
}
PLAYERS = ("#f5bc75", "#92d4e7", "#c8afea", "#f3a6b7")
CANCEL = ("Clear selection", "Borrar selección", "Effacer la sélection", "Auswahl aufheben",
          "Limpar seleção", "取消选择", "चयन हटाएँ", "امسح التحديد")


def geometry(mode):
    if mode == "fish":
        return [(q + r / 2, r)
                for r in range(8) for q in range(-(r % 2), 7)]
    if mode == "sheep":
        return [(c + (r % 2) / 2, r) for r in range(4) for c in range(8)]
    return [(q + r / 2, r) for r in range(-4, 5)
            for q in range(max(-4, -4-r), min(4, 4-r)+1)]


def rebuild(package, mode, reducer):
    x_step = {"fish": 52, "sheep": 64, "havannah": 55}[mode]
    y_step = round(x_step * math.sqrt(3) / 2)
    coords = geometry(mode)
    min_x = min(x for x, _ in coords)
    max_x = max(x for x, _ in coords)
    min_y = min(y for _, y in coords)
    max_y = max(y for _, y in coords)
    width = {"fish": 580, "sheep": 552, "havannah": 610}[mode]
    rows = max_y - min_y + 1
    padding = (width - (max_x-min_x)*x_step) / 2
    top = 122 if mode == "fish" else 139 if mode == "sheep" else 88
    board_padding = 32 if mode == "fish" else 38
    board_height = (rows - 1)*y_step + 2 * board_padding
    height = top + board_height + (66 if mode == "sheep" else 24 if mode == "fish" else 14)
    background, board, border, ink, subdued, accent = STYLES[mode]
    cells = [
        {"id": str(i), "x": padding + (x-min_x)*x_step, "y": board_padding+(y-min_y)*y_step,
         "color": (border if mode == "havannah" and
                   max(abs(x-y/2), abs(y), abs(x+y/2)) == 4 else board)}
        for i, (x, y) in enumerate(coords)
    ]
    if mode == "fish":
        types = {f"ice_{i}": piece("hex", 46, color, "#214256") for i, color in
                 enumerate(("#b6ddea", "#9fcadd", "#83bfd7"), 1)}
        types.update({f"penguin_{i}": piece("hex", 46, PLAYERS[i], "#192e3b") for i in range(2)})
        types["water"] = piece("hex", 48, "#182f41")
        for name in ("penguin_0", "penguin_1"):
            types[name]["font_size"] = 23
        types.update({name + "_last": {**token, "border_color": "#fff7c5"}
                      for name, token in types.items()})
    elif mode == "sheep":
        types = {
            f"flock_{i}": {**piece("circle", 51, color), "font_size": 21, "action_outline": "ellipse"}
            for i, color in enumerate(PLAYERS)
        }
        types["last_ring"] = {**piece("circle", 57, accent), "action_outline": "none"}
    else:
        token = "flock" if mode == "sheep" else "stone"
        types = {f"{token}_{i}": piece("circle", 43 if mode == "sheep" else 39, color)
                 for i, color in enumerate(PLAYERS)}
    english = package["declarative_ui"]["strings"]
    if mode == "fish":
        for i, locale in enumerate(LOCALES):
            strings = english if i == 0 else package["translations"][locale]["client_strings"]
            strings["cancel"] = CANCEL[i]
    settings = {"mode": mode, "height": height, "ink": ink, "subdued": subdued,
                "accent": accent, "players": PLAYERS, "hit": 40 if mode == "fish" else 44}
    if mode == "fish":
        reducer = (PACKAGES / "hey_thats_my_fish_ui.js").read_text(encoding="utf-8")
    elif mode == "sheep":
        settings = {"width": width, "height": height, "ink": ink, "accent": accent, "players": PLAYERS}
        reducer = (PACKAGES / "battle_sheep_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, **({"camera_controls": True} if mode == "sheep" else {})},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": width,
             "height": height, "color": background},
            {"id": "main", "kind": "hex", "x": 0, "y": top, "width": width,
             "height": board_height, "columns": 9, "rows": rows, "color": board,
             "line_color": border, "cells": cells},
        ],
        "piece_types": types, "strings": english,
        "ui_code": (f"const BOARD = {json.dumps(settings)};\n" if mode != "fish" else "")
                   + f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + reducer,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    reducer = (PACKAGES / "archived_hex_tactics_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(package, GAMES[kind], reducer)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
