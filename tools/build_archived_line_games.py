"""Rebuild the portable boards for distinct legacy line-game variants."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

LAYOUTS = {
    "gomoku_15": ("gomoku", 15, 15, 37),
    "sos_6": ("sos", 6, 6, 82),
    "tic_tac_toe_4x5": ("tictactoe", 5, 4, 99),
    "kayles_13": ("kayles", 7, 2, 72),
    "qubic": ("layers", 4, 4, 63),
}
# Score Four keeps its gravity-specific presentation in its game package.
TEXT = {
    **STRINGS,
    "line_remove_one": ("Remove one pin", "Quitar un bolo", "Enlever une quille", "Einen Kegel entfernen", "Tirar um pino", "取走一个瓶", "एक पिन हटाएँ", "أزل قطعة واحدة"),
    "line_remove_pair": ("Remove this pin and the next", "Quitar este bolo y el siguiente", "Enlever cette quille et la suivante", "Diesen und den nächsten Kegel entfernen", "Tirar este pino e o seguinte", "取走这一个及下一个瓶", "यह पिन और अगला हटाएँ", "أزل هذه القطعة والتي تليها"),
    "line_level": ("Level {n}", "Nivel {n}", "Niveau {n}", "Ebene {n}", "Nível {n}", "第 {n} 层", "स्तर {n}", "المستوى {n}"),
    "line_level_position": ("Level {level}, square {n}", "Nivel {level}, casilla {n}", "Niveau {level}, case {n}", "Ebene {level}, Feld {n}", "Nível {level}, casa {n}", "第 {level} 层，第 {n} 格", "स्तर {level}, खाना {n}", "المستوى {level}، المربع {n}"),
}


def rebuild(kind, package, source):
    mode, columns, rows, unit = LAYOUTS[kind]
    top = 120 if mode == "sos" else 95
    offset = (595 - columns * unit) // 2
    height = top + unit * rows + 30
    settings = {"mode": mode, "columns": columns, "cell": unit, "top": top, "offset": offset}
    english = package["declarative_ui"]["strings"]
    used = {"board_turn", "board_wait", "board_draw", "board_wins", "board_finished",
            "board_select", "board_position"}
    if mode == "kayles":
        used.update({"line_remove_one", "line_remove_pair"})
    elif mode == "layers":
        used.update({"line_level", "line_level_position"})
        height = 694
        settings.update(rows=rows, layers=[{"x": 24 + (i % 2) * 295, "y": 105 + (i // 2) * 300}
                                           for i in range(4)],
                        lines=json.JSONDecoder().raw_decode(package["server_code"].split("const CFG=", 1)[1])[0]["lines"])
    for index, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: TEXT[key][index] for key in sorted(used)})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 595, "height": height, "camera_controls": mode == "gomoku"},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "height": height, "width": 595,
             "color": "#253038", "line_color": "#253038"},
            *({"id": f"level_{i}" if mode == "layers" else "play", "kind": "grid", **position,
               "width": columns * unit, "height": rows * unit, "rows": rows, "columns": columns,
               "color": "#906b4c", "alternate_color": "#a27e57", "line_color": "#564238"}
              for i, position in enumerate(settings.get("layers", [{"x": offset, "y": top}]))),
        ],
        "piece_types": {
            "first": piece("circle", unit * .76, "#e9c78c", "#28242d"),
            "second": piece("circle", unit * .76, "#70bfb7", "#18262f"),
            "pin": {**piece("circle", 38, "#e2c696"), "height": 54},
            "selected": {**piece("circle", 42, "#f5dc83"), "height": 58},
            "winner": piece("rect", unit - 5, "#f5d882"),
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(LAYOUTS))
    args = parser.parse_args()
    source = (PACKAGES / "archived_line_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in LAYOUTS:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
