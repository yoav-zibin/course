"""Rebuild the reveal and ticket tables for archived party games."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = ("rock_paper_scissors", "tombola")
TEXT = {
    **{key: STRINGS[key] for key in ("board_turn", "board_wait")},
    "ticket_prev": ("Previous tickets", "Boletos anteriores", "Cartons précédents", "Vorherige Karten",
                    "Cartelas anteriores", "上一组号码卡", "पिछले टिकट", "البطاقات السابقة"),
    "ticket_next": ("More tickets", "Más boletos", "Autres cartons", "Weitere Karten",
                    "Mais cartelas", "更多号码卡", "और टिकट", "بطاقات أخرى"),
}


def rebuild(kind, package, source):
    tombola = kind == "tombola"
    width, height = 620, 599 if tombola else 431
    english = package["declarative_ui"]["strings"]
    if tombola:
        for i, locale in enumerate(LOCALES):
            strings = english if locale == "en" else package["translations"][locale]["client_strings"]
            strings.update({key: values[i] for key, values in TEXT.items()})
        types = {
            "ticket": {**piece("rect", 277, "#d4c8a7", "#b8bc9f"), "height": 181},
            "winning_ticket": {**piece("rect", 277, "#f6dda7", "#7c5943"), "height": 181},
            "ball": {**piece("circle", 70, "#eed397", "#555741"), "font_size": 29},
            "number": {**piece("rect", 40, "#f0e3c8", "#9b9d82"), "font_size": 17},
            "hit": {**piece("circle", 40, "#93be9d", "#456356"), "font_size": 18},
        }
    else:
        types = {
            "jade": {**piece("circle", 127, "#a2cdb8", "#385150"), "font_size": 62},
            "cream": {**piece("circle", 127, "#ebce9f", "#634e61"), "font_size": 62},
        }
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#304743" if tombola else "#35314a", "line_color": "#514960"},
        ],
        "piece_types": types,
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    for kind in args.games:
        path = PACKAGES / (kind + ".json")
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8"))
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
