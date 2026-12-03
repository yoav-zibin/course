"""Rebuild the paper pitch, branch picture, and Sprouts games."""
import argparse
import json
import math
import re

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = {"paper_soccer_first_to_three": "paper", "hackenbush_green": "hackenbush",
         "sprouts": "sprouts", "brussels_sprouts": "brussels"}
REGION = ("Region {n}", "Región {n}", "Région {n}", "Region {n}", "Região {n}",
          "区域 {n}", "क्षेत्र {n}", "المنطقة {n}")
ARM = ("Arm {n}", "Brazo {n}", "Branche {n}", "Arm {n}", "Braço {n}",
       "枝端 {n}", "भुजा {n}", "الذراع {n}")


def paper_edges():
    """Order used by the archived rules for the pitch bitmap."""
    walls = set()

    def wall(x, y, a, b):
        walls.add(tuple(sorted(((y+1)*9+x, (b+1)*9+a))))

    for y in range(10):
        for x in (0, 8):
            wall(x, y, x, y+1)
    for y in (0, 10):
        for x in (0, 1, 2, 5, 6, 7):
            wall(x, y, x+1, y)
    for y in (-1, 10):
        for x in (3, 5):
            wall(x, y, x, y+1)
    for y in (-1, 11):
        for x in (3, 4):
            wall(x, y, x+1, y)

    def inside(x, y):
        return 0 <= x <= 8 and 0 <= y <= 10 or 3 <= x <= 5 and -1 <= y <= 11

    edges = []
    for a in range(117):
        x, y = a % 9, a // 9 - 1
        if not inside(x, y):
            continue
        for dx, dy in ((1, 0), (-1, 1), (0, 1), (1, 1)):
            b = (y+dy+1)*9+x+dx
            if inside(x+dx, y+dy) and inside(x+dx/2, y+dy/2) and (a, b) not in walls:
                edges.append((a, b))
    assert len(edges) == 316
    return sorted(edges)


def rebuild(package, mode, source):
    settings = {"mode": mode}
    if mode == "paper":
        settings["edges"] = paper_edges()
        source = (PACKAGES / "paper_soccer_first_to_three_ui.js").read_text(encoding="utf-8")
        height = 708
        types = {
            "dot": piece("circle", 5, "#8fab9e"),
            "ball": {**piece("circle", 25, "#fff4ce"), "border_color": "#182d29"},
        }
        for i, color in enumerate(("#ffcf86", "#9cddff")):
            for orientation, length in (("straight", 42), ("diagonal", math.hypot(42, 42))):
                types[f"{orientation}_{i}"] = {**piece("rect", 4, color), "width": length}
    elif mode == "hackenbush":
        settings["edges"] = json.loads(re.search(r"const EDGES = (\[.*?\]);", package["server_code"], re.S)[1])
        settings["points"] = [(x, y + 102) for x, y in (
            (60,360),(160,360),(60,260),(160,260),(110,195),(300,360),(300,290),
            (300,220),(252,252),(348,252),(262,182),(300,140),(338,182),(480,360),
            (480,280),(480,205),(422,240),(538,240),(480,128),(442,162),(518,162),
            (215,360),(215,298),(395,360),(395,308),(395,262),(366,282),
        )]
        height = 532
        types = {"root": piece("circle", 10, "#c39467")}
    elif mode == "sprouts":
        settings["points"] = [(326+x*56, 354+y*56) for y in range(-4, 5) for x in range(-4, 5)
                              if x*x+y*y <= 16]
        height = 616
        types = {"sprout": piece("circle", 37, "#b7dec0"), "dead": piece("circle", 27, "#788886")}
    else:
        height = 642
        types = {"arm": piece("rect", 31, "#e6c58c")}
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if i == 0 else package["translations"][locale]["client_strings"]
        strings["board_draw"] = STRINGS["board_draw"][i]
        if mode == "brussels":
            strings.update(region=REGION[i], arm=ARM[i])
    width = 424 if mode == "paper" else 650
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0,
                    "width": width, "height": height, "color": "#254641" if mode == "paper" else "#263a37",
                    "line_color": "#526f63"}],
        "piece_types": types, "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_drawn_games_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(package, GAMES[kind], source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
