"""Rebuild the portable draw, request, and flip card tables."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece
from build_beggar_my_neighbour import rebuild as rebuild_beggar_my_neighbour

GAMES = {"authors": "family", "happy_families": "family", "black_peter": "peter",
         "go_fish_duel": "fish", "old_maid_blind_draw": "maid",
         "beggar_my_neighbour": "beggar"}
TEXT = {
    "sets": ("Sets {n}", "Grupos {n}", "Familles {n}", "Sätze {n}", "Grupos {n}",
             "组合 {n}", "सेट {n}", "المجموعات {n}"),
    "your_cards": ("Your cards", "Tus cartas", "Vos cartes", "Deine Karten", "Suas cartas",
                   "你的手牌", "आपके पत्ते", "أوراقك"),
    "choose_card": ("Choose a card to request", "Elige una carta para pedir",
                    "Choisissez une carte à demander", "Wähle eine Karte zum Erfragen",
                    "Escolha uma carta para pedir", "选择要索取的牌", "माँगने के लिए एक पत्ता चुनें", "اختر ورقة لطلبها"),
    "request_card": ("Request {card}", "Pedir {card}", "Demander {card}", "{card} erfragen",
                     "Pedir {card}", "索取 {card}", "{card} माँगें", "اطلب {card}"),
    "blind_draw": ("Draw from {name}", "Roba de {name}", "Piocher chez {name}",
                   "Von {name} ziehen", "Compre de {name}", "从 {name} 处抽牌",
                   "{name} से पत्ता लें", "اسحب من {name}"),
    "owe": ("Cards owed · {n}", "Cartas pendientes · {n}", "Cartes dues · {n}",
            "Ausstehende Karten · {n}", "Cartas devidas · {n}", "尚需翻牌 · {n}",
            "बकाया पत्ते · {n}", "الأوراق المطلوبة · {n}"),
    "board_draw": STRINGS["board_draw"],
}


def rebuild_authors(package):
    localized = json.loads((PACKAGES / "locales/authors.json").read_text(encoding="utf-8"))
    keep = ("ask", "board_draw", "request_card", "server_illegal", "turn", "winners", "your_cards")
    for i, locale in enumerate(LOCALES):
        bundle = package["declarative_ui"] if i == 0 else package["translations"][locale]
        field = "strings" if i == 0 else "client_strings"
        bundle[field] = {key: bundle[field][key] for key in keep}
        bundle[field].update({key: values[i] for key, values in localized.items() if key != "instructions"})
        if i == 0:
            package["ui_instructions"] = localized["instructions"][i]
        else:
            bundle["game_ui_rules"] = localized["instructions"][i]

    english = package["declarative_ui"]["strings"]
    reducer = (PACKAGES / "authors_ui.js").read_text(encoding="utf-8")
    piece_types = {
        name: {**piece("rect", 34, fill, ink), "height": 32, "font_size": 22}
        for name, fill, ink in (
            ("held", "#fff3dd", "#193a37"),
            ("held_red", "#fff3dd", "#98293b"),
            ("request", "#c2924f", "#231d16"),
            ("chosen", "#83ddc5", "#17332d"),
        )
    }
    piece_types["player_button"] = {
        **piece("rect", 182, "#f3c36f", "#162c29"), "height": 36, "font_size": 16,
    }
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 414, "height": 552},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 414, "height": 552,
             "color": "#193a37", "line_color": "#42665f"},
            {"id": "scoreboard", "kind": "zone", "x": 7, "y": 53, "width": 400, "height": 87,
             "color": "#264c44", "line_color": "#446f61"},
        ],
        "piece_types": piece_types, "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + reducer,
    }


def rebuild(package, mode, source):
    height = 674 if mode == "family" else 567 if mode in {"peter", "maid"} else 463
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if i == 0 else package["translations"][locale]["client_strings"]
        strings.update({key: entries[i] for key, entries in TEXT.items()})
    types = {}
    for tag, color, ink in (("face", "#f6e7cd", "#253e3c"), ("red", "#f6e7cd", "#9b3548"),
                            ("back", "#426c68", "#dfc58d")):
        types[tag] = {**piece("rect", 39, color, ink), "height": 48, "font_size": 15}
        if tag != "red":
            types[tag + "_large"] = {**piece("rect", 82, color, ink), "height": 109, "font_size": 33}
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 648, "height": height},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 648, "height": height,
             "color": "#193a37", "line_color": "#42665f"},
            {"id": "scoreboard", "kind": "zone", "x": 13, "y": 101, "width": 622, "height": 70 if height < 500 else 119,
             "color": "#264c44", "line_color": "#446f61"},
        ],
        "piece_types": types, "strings": english,
        "ui_code": f"const BOARD = {json.dumps({'mode':mode})};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def rebuild_black_peter(package):
    localized = json.loads((PACKAGES / "locales/black_peter.json").read_text(encoding="utf-8"))
    keep = ("title", "cards", "your_cards", "loser", "tie", "server_illegal")
    for i, locale in enumerate(LOCALES):
        bundle = package["declarative_ui"] if i == 0 else package["translations"][locale]
        field = "strings" if i == 0 else "client_strings"
        bundle[field] = {key: bundle[field][key] for key in keep}
        bundle[field].update({key: values[i] for key, values in localized.items()
                              if key not in ("rules_suffix", "instructions")})
        if i == 0:
            rules, rules_key, instructions_key = package, "rules", "ui_instructions"
        else:
            rules, rules_key, instructions_key = bundle, "game_logic_rules", "game_ui_rules"
        suffix = localized["rules_suffix"][i]
        if not rules[rules_key].endswith(suffix):
            rules[rules_key] += " " + suffix
        rules[instructions_key] = localized["instructions"][i]

    english = package["declarative_ui"]["strings"]
    reducer = (PACKAGES / "black_peter_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 414, "height": 528},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 414, "height": 528,
             "color": "#193a37", "line_color": "#42665f"},
            {"id": "scoreboard", "kind": "zone", "x": 8, "y": 84, "width": 398,
             "height": 98, "color": "#264c44", "line_color": "#446f61"},
        ],
        "piece_types": {
            tag: {**piece("rect", 48, color, ink), "height": 52, "font_size": 20}
            for tag, color, ink in (
                ("face", "#f6e7cd", "#253e3c"), ("red", "#f6e7cd", "#9b3548"),
                ("back", "#375955", "#d0e3dc"), ("available", "#e0b66d", "#263d35"),
            )
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + reducer,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_matching_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if kind == "beggar_my_neighbour":
            rebuild_beggar_my_neighbour(package)
        elif kind == "black_peter":
            rebuild_black_peter(package)
        elif kind == "authors":
            rebuild_authors(package)
        else:
            rebuild(package, GAMES[kind], source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
