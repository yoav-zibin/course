"""Rebuild the archived Paper Soccer, Green Hackenbush, and Brussels Sprouts boards."""
import argparse
import json
import math
import re

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = {"paper_soccer_first_to_three": "paper", "hackenbush_green": "hackenbush",
         "brussels_sprouts": "brussels"}
REGION = ("Region {n}", "Región {n}", "Région {n}", "Region {n}", "Região {n}",
          "区域 {n}", "क्षेत्र {n}", "المنطقة {n}")
ARM = ("Arm {n}", "Brazo {n}", "Branche {n}", "Arm {n}", "Braço {n}",
       "枝端 {n}", "भुजा {n}", "الذراع {n}")

HACKENBUSH_STRINGS = {
    "cut_hint": ("Choose a numbered branch.", "Elige una rama numerada.",
                 "Choisissez une branche numérotée.", "Wähle einen nummerierten Ast.",
                 "Escolha um galho numerado.", "选择一条有编号的枝条。", "कोई क्रमांकित शाखा चुनें।",
                 "اختر غصنًا مرقّمًا."),
    "branch_number": ("Branch {branch}", "Rama {branch}", "Branche {branch}", "Ast {branch}",
                      "Galho {branch}", "枝条 {branch}", "शाखा {branch}", "الغصن {branch}"),
    "last_removed": ("Removed this turn: {count}", "Ramas retiradas este turno: {count}",
                     "Branches retirées ce tour : {count}", "In diesem Zug entfernt: {count}",
                     "Removidos nesta jogada: {count}", "本回合移除：{count}",
                     "इस चाल में हटी शाखाएँ: {count}", "الأغصان المزالة في هذا الدور: {count}"),
    "finished": ("Game over", "Partida terminada", "Partie terminée", "Spiel beendet",
                 "Fim da partida", "游戏结束", "खेल समाप्त", "انتهت اللعبة"),
}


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
        source = (PACKAGES / "hackenbush_green_ui.js").read_text(encoding="utf-8")
        settings["points"] = [(x, y + 26) for x, y in (
            (38,323),(153,323),(38,218),(153,218),(95,148),(278,323),(278,253),
            (278,183),(230,215),(326,215),(240,145),(278,103),(316,145),(458,323),
            (458,243),(458,168),(395,205),(521,205),(458,82),(406,124),(510,124),
            (193,323),(193,261),(373,323),(373,271),(373,225),(316,260),
        )]
        # Keep adjacent buttons apart and move the house's diagonal buttons
        # away from the crossing, where either branch would claim the tap.
        settings["markers"] = [
            .70,.70,.54,.26,.66,.26,.26, .26,.74,.26,.74,.54,.54,.54,.50,
            .26,.66,.66,.70,.74,.38,.26,.74,.62, .26, .26,.74,.62,
        ]
        height = 400
        marker = {**piece("circle", 34, "#d2f5b6"), "font_size": 19,
                  "border_color": "#192c26", "action_outline": "ellipse"}
        types = {
            "root": piece("circle", 10, "#c39467"),
            "cuttable": marker,
            "standing": {**marker, "color": "#a7bfab"},
        }
    else:
        height = 642
        types = {"arm": piece("rect", 31, "#e6c58c")}
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if i == 0 else package["translations"][locale]["client_strings"]
        strings["board_draw"] = STRINGS["board_draw"][i]
        if mode == "brussels":
            strings.update(region=REGION[i], arm=ARM[i])
        if mode == "hackenbush":
            strings.update({key: values[i] for key, values in HACKENBUSH_STRINGS.items()})
    width = {"paper": 424, "hackenbush": 550, "brussels": 650}[mode]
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
