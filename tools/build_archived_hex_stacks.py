"""Rebuild the portable stack, insertion, and marble boards."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = {"tzaar": "tzaar", "dvonn": "dvonn", "gipf": "gipf", "zertz": "zertz"}
TEXT = {
    "board_draw": STRINGS["board_draw"],
    "push_direction": ("Push in direction {arrow}", "Empujar en dirección {arrow}",
                       "Pousser dans la direction {arrow}", "In Richtung {arrow} schieben",
                       "Empurrar na direção {arrow}", "向 {arrow} 推入", "{arrow} दिशा में धकेलें", "ادفع في اتجاه {arrow}"),
    "select_stack": ("Select stack {n}", "Seleccionar pila {n}", "Sélectionner la pile {n}",
                     "Stapel {n} auswählen", "Selecionar pilha {n}", "选择棋叠 {n}", "ढेर {n} चुनें", "اختر الكومة {n}"),
    "clear_selection": ("Clear selection", "Borrar selección", "Effacer la sélection", "Auswahl aufheben",
                        "Limpar seleção", "取消选择", "चयन हटाएँ", "امسح التحديد"),
}


def rebuild_gipf(package, coordinates, neighbors, source):
    width, height, top = 532, 650, 128
    colors = ["#f6d186", "#9fe2f0"]
    points = [{"x": width / 2 + 54 * (q + r / 2), "y": 23 + (4 + r) * 48}
              for q, r in coordinates]
    cells = [
        {"id": str(i), **point, "color": "#426b60" if max(abs(q), abs(r), abs(q + r)) == 4 else "#2e5149"}
        for i, ((q, r), point) in enumerate(zip(coordinates, points, strict=True))
    ]
    types = {
        f"{kind}_{seat}": piece("circle", size, color, "#21322f")
        for seat, color in enumerate(colors)
        for kind, size in (("stone", 35), ("gipf", 42))
    }
    types.update({
        "last_entry": {**piece("circle", 45, "#00000000"), "border_color": "#c4a474"},
        "selected_entry": {**piece("circle", 46, "#00000000"), "border_color": "#f5dc93"},
    })
    words = package["declarative_ui"]["strings"]
    settings = {"top": top, "points": points, "neighbors": neighbors, "colors": colors}
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "motion": {"move_ms": 0, "turn_pause_ms": 0, "scene_transitions": False},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#182e29", "line_color": "#182e29"},
            {"id": "main", "kind": "hex", "x": 0, "y": top, "width": width, "height": 428,
             "columns": 10, "rows": 9, "color": "#223f38", "line_color": "#638a7b", "cells": cells},
        ],
        "piece_types": types, "strings": words,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(words, ensure_ascii=False)};\n\n" + source,
    }


def rebuild(package, mode, source):
    if mode == "tzaar":
        presentation = package["declarative_ui"]
        board = next(board for board in presentation["boards"] if board["id"] == "main")
        words = json.dumps(presentation["strings"], ensure_ascii=False, separators=(",", ":"))
        points = json.dumps([[cell["x"], cell["y"]] for cell in board["cells"]], separators=(",", ":"))
        presentation["ui_code"] = f"const WORDS = {words};\nconst POINTS = {points};\n\n{source}"
        return

    if mode == "zertz":
        presentation = package["declarative_ui"]
        words = json.dumps(presentation["strings"], ensure_ascii=False)
        presentation["ui_code"] = f"const WORDS = {words};\n\n{source}"
        return

    radius = 4 if mode == "gipf" else 3
    coordinates = [(q, r) for r in range(-radius, radius+1) for q in range(-radius, radius+1)
                   if abs(q+r) <= radius]
    positions = {(q, r): i for i, (q, r) in enumerate(coordinates)}
    points = [{"x": 309 + 58*(q+r/2), "y": 42 + (radius+r)*50} for q, r in coordinates]
    neighbors = [[positions.get((q+dq,r+dr),-1) for dq,dr in ((1,0),(-1,0),(0,1),(0,-1),(1,-1),(-1,1))]
                 for q,r in coordinates]
    if mode == "gipf":
        rebuild_gipf(package, coordinates, neighbors, source)
        return

    cells = [
        {"id": str(i), **point, "color": "#486861" if mode == "gipf" and
         max(abs(q),abs(r),abs(q+r)) == radius else "#31534f"}
        for i, ((q,r),point) in enumerate(zip(coordinates,points,strict=True))
    ]
    height = 120+2*radius*50+84+8
    settings = {"mode":mode, "height":height, "points":points, "neighbors":neighbors}
    types = {
        "stone_0": piece("circle", 42, "#edca8c", "#283b34"),
        "stone_1": piece("circle", 42, "#a2d4de", "#283b34"),
        "stone_2": piece("circle", 42, "#d67672", "#fff0e6"),
        "anchor": piece("circle", 13, "#e98b87", "#fff0e6"),
        "arrow": piece("circle", 24, "#f6dc8b", "#304943"),
        "ring": {**piece("circle", 48, "#4f7670"), "border_color":"#8ab7a6"},
        "hole": piece("hex", 49, "#203b39"),
        "marble_1": {**piece("circle", 35, "#fbf1cc"), "border_color":"#a9875f"},
        "marble_2": {**piece("circle", 35, "#a6bcc1"), "border_color":"#405d64"},
        "marble_3": {**piece("circle", 35, "#354552"), "border_color":"#688f9a"},
    }
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if i == 0 else package["translations"][locale]["client_strings"]
        strings.update({key: labels[i] for key, labels in TEXT.items()})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 618, "height": height},
        "boards": [
            {"id":"background","kind":"free","x":0,"y":0,"width":618,"height":height,
             "color":"#223c3a","line_color":"#3b5c57"},
            {"id":"main","kind":"hex","x":0,"y":115,"width":618,"height":2*radius*50+84,
             "columns":10,"rows":2*radius+1,"color":"#294641","line_color":"#5f8579","cells":cells},
        ],
        "piece_types": types, "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        source_path = PACKAGES / (f"{kind}_ui.js" if kind in {"gipf", "tzaar", "zertz"} else "archived_hex_stacks_ui.js")
        source = source_path.read_text(encoding="utf-8")
        rebuild(package, GAMES[kind], source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
