"""Rebuild the portable boards for distinct legacy line-game variants."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

TEXT = {
    **STRINGS,
    "line_level": ("Level {n}", "Nivel {n}", "Niveau {n}", "Ebene {n}", "Nível {n}", "第 {n} 层", "स्तर {n}", "المستوى {n}"),
    "line_level_position": ("Level {level}, square {n}", "Nivel {level}, casilla {n}", "Niveau {level}, case {n}", "Ebene {level}, Feld {n}", "Nível {level}, casa {n}", "第 {level} 层，第 {n} 格", "स्तर {level}, खाना {n}", "المستوى {level}، المربع {n}"),
}


QUBIC_HINT = (
    "Tap an empty square on any level.",
    "Toca una casilla vacía en cualquier nivel.",
    "Touchez une case vide à n’importe quel niveau.",
    "Tippe auf ein freies Feld auf einer beliebigen Ebene.",
    "Toque numa casa vazia em qualquer nível.",
    "点按任一层的空格。",
    "किसी भी स्तर के खाली खाने पर टैप करें।",
    "اضغط على مربع فارغ في أي مستوى.",
)


def rebuild_qubic(package):
    unit = 63
    size = unit * 4
    width, height = 540, 669
    layers = [{"x": 12 + (i % 2) * 264, "y": 111 + (i // 2) * 291} for i in range(4)]
    rules = json.JSONDecoder().raw_decode(package["server_code"].split("const CFG=", 1)[1])[0]
    settings = {"cell": unit, "layers": layers, "lines": rules["lines"]}
    english = package["declarative_ui"]["strings"]

    for index, locale in enumerate(LOCALES):
        revision = package if locale == "en" else package["translations"][locale]
        strings = english if locale == "en" else revision["client_strings"]
        for key in ("board_turn", "board_wait", "board_draw", "board_wins", "board_finished",
                    "line_level", "line_level_position"):
            strings[key] = TEXT[key][index]
        strings["hint"] = QUBIC_HINT[index]
        revision["ui_instructions" if locale == "en" else "game_ui_rules"] = strings["hint"]

    source = (PACKAGES / "qubic_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": False},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "height": height, "width": width,
             "color": "#253038", "line_color": "#253038"},
            *({"id": f"level_{i}", "kind": "grid", **position,
               "width": size, "height": size, "rows": 4, "columns": 4,
               "color": "#3f5558", "alternate_color": "#485f62", "line_color": "#233437"}
              for i, position in enumerate(layers)),
        ],
        "piece_types": {
            "first": {**piece("circle", 45, "#e9c78c", "#28242d"), "font_size": 30},
            "second": {**piece("circle", 45, "#70bfb7", "#18262f"), "font_size": 30},
            "latest": piece("circle", 55, "#f7f3da"),
            "winner": piece("rect", 58, "#f5d882"),
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def rebuild_kayles(package):
    texts = json.loads((PACKAGES / "locales/kayles_13.json").read_text(encoding="utf-8"))
    english = package["declarative_ui"]["strings"]
    for locale in LOCALES:
        revision = package if locale == "en" else package["translations"][locale]
        strings = english if locale == "en" else revision["client_strings"]
        strings.update(texts[locale])
        revision["ui_instructions" if locale == "en" else "game_ui_rules"] = strings["hint"]

    width, height = 448, 241
    source = (PACKAGES / "kayles_13_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "motion": {"scene_transitions": True},
        "boards": [
            {"id": "play", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#253638", "line_color": "#253638"}
        ],
        "piece_types": {
            "pin": {**piece("circle", 45, "#ddc298"), "font_size": 25},
            "ready": {**piece("circle", 49, "#ffe2ae"), "font_size": 26},
            "selected": {**piece("circle", 55, "#ffd47e"), "font_size": 27},
            "neighbor": {**piece("circle", 51, "#a3ded0"), "font_size": 26},
            "slot": {**piece("circle", 35, "#324747", "#b3c7bd"), "font_size": 17},
            "removed": {**piece("circle", 39, "#456761", "#f0fff6"), "font_size": 21},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    builders = {"kayles_13": rebuild_kayles, "qubic": rebuild_qubic}
    parser.add_argument("games", nargs="*", default=list(builders))
    args = parser.parse_args()
    for kind in args.games:
        if kind not in builders:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        builders[kind](package)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
