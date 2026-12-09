"""Rebuild the circuit tracks shared by archived race games."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = {
    "chowka_bhara": (32, 32, [0, 8, 16, 24], [0, 16]),
    "parques": (32, 36, list(range(0, 32, 4)), [0, 8, 16, 24]),
}
COLORS = ("#f2cb83", "#9cd7c1", "#ef9e96", "#bfbee7")
TEXT = {
    **{key: STRINGS[key] for key in ("board_turn", "board_wait", "board_wins", "board_draw")},
    "circuit_roll": ("Roll the dice", "Tirar los dados", "Lancer les dés", "Würfeln", "Lançar os dados",
                     "掷骰子", "पासे फेंकें", "ارمِ النرد"),
    "circuit_pass": ("Pass", "Pasar", "Passer", "Passen", "Passar", "跳过", "पास", "مرّر"),
    "circuit_throw": ("Dice · {dice}", "Dados · {dice}", "Dés · {dice}", "Würfel · {dice}", "Dados · {dice}",
                      "骰子 · {dice}", "पासे · {dice}", "النرد · {dice}"),
    "circuit_home": ("{name} · Home {count}", "{name} · Meta {count}", "{name} · Arrivées {count}", "{name} · Ziel {count}",
                     "{name} · Chegada {count}", "{name} · 到家 {count}", "{name} · घर {count}", "{name} · وصلت {count}"),
    "circuit_advance": ("Move pawn {pawn} · {die}", "Mover peón {pawn} · {die}", "Jouer le pion {pawn} · {die}",
                        "Figur {pawn} ziehen · {die}", "Mover peça {pawn} · {die}", "移动棋子 {pawn} · {die}",
                        "गोटी {pawn} चलाएँ · {die}", "حرّك القطعة {pawn} · {die}"),
}


def rebuild(kind, package, source):
    if kind == "chowka_bhara":
        spec = package["declarative_ui"]
        source = (PACKAGES / "chowka_bhara_ui.js").read_text(encoding="utf-8")
        spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False)};\n\n" + source
        return
    length, home, safe, starts = GAMES[kind]
    span = length // 4
    unit = 552 / (span + 1)
    settings = {"length": length, "home": home, "span": span, "unit": unit,
                "safe": safe, "starts": starts, "roll": kind == "parques", "colors": COLORS}
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: values[i] for key, values in TEXT.items()})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 600, "height": 707, "camera_controls": length == 64},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": 600, "height": 707,
             "color": "#313543", "line_color": "#313543"},
            {"id": "circuit", "kind": "free", "x": 24, "y": 126, "width": 552, "height": 552,
             "color": "#4b4a5c", "line_color": "#8a7975"},
        ],
        "piece_types": {
            **{name: {**piece("rect", unit - 2, color), "font_size": 15, "text_color": "#342e38"}
               for name, color in (("track_a", "#a2846d"), ("track_b", "#927566"), ("safe", "#e7ba75"))},
            **{f"{name}_{i}": {**piece("circle", size, color, "#2f2e41"), "font_size": 14}
               for i, color in enumerate(COLORS) for name, size in (("pawn", 27), ("stack", 23), ("lane", 35))},
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 200},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_circuit_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        path = PACKAGES / (kind + ".json")
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
