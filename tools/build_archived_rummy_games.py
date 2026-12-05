"""Rebuild accessible draw, meld, and discard tables for archived rummy games."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS

GAMES = {"biriba": 104, "continental_rummy": 104, "remigio": 104, "samba": 156}
TEXT = {
    **{key: STRINGS[key] for key in ("board_turn", "board_wait")},
    "rummy_hand": ("Your hand", "Tu mano", "Votre main", "Deine Hand", "Sua mão", "你的手牌", "आपके पत्ते", "أوراقك"),
    "rummy_melds": ("Melds on the table", "Combinaciones en la mesa", "Combinaisons sur la table", "Meldungen auf dem Tisch", "Combinações na mesa", "桌上的组合", "मेज़ पर मेल", "المجموعات على الطاولة"),
    "rummy_select": ("Select {card}", "Seleccionar {card}", "Sélectionner {card}", "{card} auswählen", "Selecionar {card}", "选择 {card}", "{card} चुनें", "اختر {card}"),
    "rummy_reset": ("Clear selection", "Borrar selección", "Effacer la sélection", "Auswahl aufheben", "Limpar seleção", "清除选择", "चयन हटाएँ", "امسح التحديد"),
    "rummy_hand_prev": ("Previous cards", "Cartas anteriores", "Cartes précédentes", "Vorherige Karten", "Cartas anteriores", "上一组牌", "पिछले पत्ते", "الأوراق السابقة"),
    "rummy_hand_next": ("More cards", "Más cartas", "Plus de cartes", "Weitere Karten", "Mais cartas", "更多牌", "और पत्ते", "أوراق أخرى"),
    "rummy_melds_prev": ("Previous melds", "Combinaciones anteriores", "Combinaisons précédentes", "Vorherige Meldungen", "Combinações anteriores", "上一组组合", "पिछले मेल", "المجموعات السابقة"),
    "rummy_melds_next": ("More melds", "Más combinaciones", "Autres combinaisons", "Weitere Meldungen", "Mais combinações", "更多组合", "और मेल", "مجموعات أخرى"),
}


def rebuild_samba(package):
    presentation = package["declarative_ui"]
    text = json.loads((PACKAGES / "locales" / "samba.json").read_text(encoding="utf-8"))
    unused = {"title", "close", "pass", "cards", "pile", "turn"}
    for locale, phrases in text.items():
        strings = presentation["strings"] if locale == "en" else package["translations"][locale]["client_strings"]
        for key in unused:
            strings.pop(key, None)
        strings.update({key: phrase for key, phrase in phrases.items() if key not in {"rules", "ui"}})
        if locale == "en":
            package.update(rules=phrases["rules"], ui_instructions=phrases["ui"])
        else:
            package["translations"][locale].update(game_logic_rules=phrases["rules"], game_ui_rules=phrases["ui"])
    presentation.update(
        viewport={"width": 450, "height": 530, "camera_controls": True},
        boards=[{"id": "main", "kind": "free", "x": 0, "y": 0, "width": 450, "height": 530,
                 "color": "#172f28", "line_color": "#172f28"}],
        piece_types={
            "red": {"shape": "card", "width": 48, "height": 60, "font_size": 21,
                    "color": "#fff2d7", "text_color": "#912d3b"},
            "dark": {"shape": "card", "width": 48, "height": 60, "font_size": 21,
                     "color": "#fff2d7", "text_color": "#28333e"},
            "stock_back": {"shape": "card", "width": 48, "height": 60, "font_size": 21,
                           "color": "#315575", "text_color": "#ffffff"},
            "empty": {"shape": "card", "width": 48, "height": 60, "font_size": 21,
                      "color": "#304f42", "text_color": "#fff2d7"},
            "gold": {"shape": "rect", "width": 56, "height": 68, "color": "#ffd588"},
            "mint": {"shape": "rect", "width": 56, "height": 68, "color": "#8cdcc0"},
        },
        ui_code=f"const WORDS = {json.dumps(presentation['strings'], ensure_ascii=False)};\n\n"
                + (PACKAGES / "samba_ui.js").read_text(encoding="utf-8"),
    )
    package["server_code"] = (PACKAGES / "samba_server.js").read_text(encoding="utf-8")


def rebuild_remigio(package):
    presentation = package["declarative_ui"]
    text = json.loads((PACKAGES / "locales" / "remigio.json").read_text(encoding="utf-8"))
    for locale, phrases in text.items():
        strings = presentation["strings"] if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: value for key, value in phrases.items() if key not in {"rules", "ui"}})
        if locale == "en":
            package.update(rules=phrases["rules"], ui_instructions=phrases["ui"])
        else:
            package["translations"][locale].update(game_logic_rules=phrases["rules"], game_ui_rules=phrases["ui"])
    card = {"shape": "card", "width": 80, "height": 70, "font_size": 30}
    halo = {"shape": "rect", "width": 88, "height": 78}
    presentation.update(
        viewport={"width": 440, "height": 585, "camera_controls": True},
        boards=[
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 440, "height": 585,
             "color": "#172f28", "line_color": "#172f28"},
            {"id": "felt", "kind": "zone", "x": 15, "y": 135, "width": 410, "height": 124,
             "color": "#304f42", "line_color": "#597263"},
        ],
        piece_types={
            "red": {**card, "color": "#fff2d7", "text_color": "#912d3b"},
            "dark": {**card, "color": "#fff2d7", "text_color": "#28333e"},
            "back": {**card, "color": "#244c68", "text_color": "#fff2d7"},
            "empty": {**card, "color": "#426052", "text_color": "#fff2d7"},
            "gold": {**halo, "color": "#ffda80"},
            "mint": {**halo, "color": "#76ecbe"},
            "muted": {**halo, "color": "#759487"},
        },
        ui_code=f"const WORDS = {json.dumps(presentation['strings'], ensure_ascii=False)};\n\n"
                + (PACKAGES / "remigio_ui.js").read_text(encoding="utf-8"),
    )
    package["server_code"] = (PACKAGES / "remigio_server.js").read_text(encoding="utf-8")


def rebuild(kind, package, source):
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: versions[i] for key, versions in TEXT.items()})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": 547},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 620, "height": 547,
             "color": "#20332c", "line_color": "#20332c"},
            {"id": "felt", "kind": "zone", "x": 16, "y": 135, "width": 588, "height": 151,
             "color": "#3a5140", "line_color": "#817250"},
        ],
        "piece_types": {
            "red": {"shape": "card", "width": 68, "height": 82, "font_size": 24,
                    "color": "#fff2d7", "text_color": "#912d3b"},
            "dark": {"shape": "card", "width": 68, "height": 82, "font_size": 24,
                     "color": "#fff2d7", "text_color": "#28333e"},
            "halo": {"shape": "rect", "width": 76, "height": 90, "color": "#f0c770"},
        },
        "strings": english,
        "ui_code": f'const TABLE = {json.dumps({"jokers": GAMES[kind]})};\n'
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }
    if kind == "remigio":
        rebuild_remigio(package)
    if kind == "samba":
        rebuild_samba(package)
    if kind == "continental_rummy":
        presentation = package["declarative_ui"]
        presentation["piece_types"]["stock_back"] = {
            "shape": "card", "width": 68, "height": 82, "color": "#263d54",
            "text_color": "#fff2d7", "font_size": 25,
        }
        continental_source = (PACKAGES / "continental_rummy_ui.js").read_text(encoding="utf-8")
        presentation["ui_code"] = f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + continental_source


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_rummy_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
