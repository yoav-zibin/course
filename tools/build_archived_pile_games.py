"""Rebuild archived card-shedding and capturing tables."""
import argparse
import json
import re

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS

PARTITION_GAMES = {"basra", "tablanet"}
CHOICE_GAMES = {"escoba", "cuarenta"} | PARTITION_GAMES
GAMES = {"escoba": ("escoba", None), "cuarenta": ("cuarenta", None),
         "basra": ("basra", None), "tablanet": ("tablanet", None),
         "bastra": ("capture", None), "last_card": ("shed", 12), "macau": ("shed", 12),
         "one_card": ("shed", 5), "tablanette": ("capture", None), "whot": ("whot", None),
         "zwickern": ("capture", None)}
TEXT = {
    **{key: STRINGS[key] for key in ("board_turn", "board_wait", "board_draw", "board_wins")},
    "pile_play": ("Play {card}", "Jugar {card}", "Jouer {card}", "{card} spielen", "Jogar {card}", "打出 {card}", "{card} खेलें", "العب {card}"),
    "pile_hand": ("Your hand", "Tu mano", "Votre main", "Deine Hand", "Sua mão", "你的手牌", "आपके पत्ते", "أوراقك"),
    "pile_table": ("Cards on the table", "Cartas en la mesa", "Cartes sur la table", "Karten auf dem Tisch", "Cartas na mesa", "桌面牌", "मेज़ पर पत्ते", "الأوراق على الطاولة"),
    "pile_discard": ("Discard pile", "Pila de descartes", "Défausse", "Ablagestapel", "Pilha de descarte", "弃牌堆", "छोड़े हुए पत्ते", "كومة الأوراق المستبعدة"),
    "pile_matching": ("Match {symbol}", "Coincide con {symbol}", "Correspond à {symbol}", "{symbol} passend spielen", "Combine com {symbol}", "匹配 {symbol}", "{symbol} से मिलाएँ", "طابق {symbol}"),
    "pile_choose": ("Choose {symbol}", "Elegir {symbol}", "Choisir {symbol}", "{symbol} wählen", "Escolher {symbol}", "选择 {symbol}", "{symbol} चुनें", "اختر {symbol}"),
    "pile_cancel": ("Cancel selection", "Cancelar selección", "Annuler la sélection", "Auswahl abbrechen", "Cancelar seleção", "取消选择", "चयन रद्द करें", "ألغِ التحديد"),
    "pile_cards_prev": ("Previous cards", "Cartas anteriores", "Cartes précédentes", "Vorherige Karten", "Cartas anteriores", "上一组牌", "पिछले पत्ते", "الأوراق السابقة"),
    "pile_cards_next": ("More cards", "Más cartas", "Plus de cartes", "Weitere Karten", "Mais cartas", "更多牌", "और पत्ते", "أوراق أخرى"),
    "pile_suggest": ("Select a capture", "Seleccionar una captura", "Sélectionner une prise", "Einen Fang auswählen",
                     "Selecionar uma captura", "选择一种吃牌", "एक पकड़ चुनें", "اختر مجموعة للأخذ"),
    "pile_table_prev": ("Earlier table cards", "Cartas anteriores de la mesa", "Cartes précédentes de la table", "Frühere Tischkarten", "Cartas anteriores na mesa", "上组桌面牌", "मेज़ के पिछले पत्ते", "أوراق الطاولة السابقة"),
    "pile_table_next": ("More table cards", "Más cartas de la mesa", "Autres cartes de la table", "Weitere Tischkarten", "Mais cartas na mesa", "更多桌面牌", "मेज़ के और पत्ते", "المزيد من أوراق الطاولة"),
}


def capture_helpers(code, kind):
    # Keep the pure selection rules identical to the server without bringing
    # private deck, match state, scoring, or random functions into the client.
    constant = re.search(r"^const VALUE = .*;$", code, re.MULTILINE)[0]
    names = {"rankOf", "findCapture", "partitionOk"}
    if kind == "basra":
        names.update(("isJack", "isSevenDiamonds", "isSweeper", "valueOf", "findSumGroup",
                      "subsetSumExists", "moreCapturable"))
    else:
        names.update(("valuesOf", "minValue", "pointValue", "sumPossible", "partitionWithValue", "findGroup"))
    functions = {}
    pattern = r"^function (\w+)\([^\n]*\) \{(?:[^\n]*\}$|\n.*?^\})"
    for match in re.finditer(pattern, code, re.MULTILINE | re.DOTALL):
        if match[1] in names:
            functions[match[1]] = match[0]
    if functions.keys() != names:
        raise ValueError(f"Missing capture functions for {kind}: {names - functions.keys()}")
    return "\n".join([constant, *functions.values()])


def rebuild(kind, package, source):
    mode, wild = GAMES[kind]
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: entries[i] for key, entries in TEXT.items()})
    height = 563 if mode == "capture" else 552 if kind in CHOICE_GAMES else 491
    settings = {"kind": mode, "wild": wild}
    if kind in PARTITION_GAMES:
        settings.update(partition=True, mandatory=kind == "basra")
        source = capture_helpers(package["server_code"], kind) + "\n\n" + source
    elif kind in CHOICE_GAMES:
        rank_values = dict(zip("1234567JHK" if kind == "escoba" else "A234567",
                               range(1, 11 if kind == "escoba" else 8), strict=True))
        settings.update(values=rank_values)
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": height},
        "boards": [
            {"id": "table" if kind in CHOICE_GAMES else "main", "kind": "free", "x": 0, "y": 0, "width": 620, "height": height,
             "color": "#243b41", "line_color": "#243b41"},
            {"id": "felt", "kind": "zone", "x": 17, "y": 138, "width": 586,
             "height": 204 if mode == "capture" or kind in CHOICE_GAMES else 128, "color": "#36565a", "line_color": "#867758"},
        ],
        "piece_types": {
            **({
                "hint": {"shape": "rect", "width": 71, "height": 76, "color": "#98c3aa"},
                "selected": {"shape": "rect", "width": 73, "height": 78, "color": "#f1cd80"},
            } if kind in CHOICE_GAMES else {}),
            "red": {"shape": "card", "width": 65, "height": 70, "font_size": 24,
                    "color": "#fff1d6", "text_color": "#963941"},
            "dark": {"shape": "card", "width": 65, "height": 70, "font_size": 24,
                     "color": "#fff1d6", "text_color": "#21333e"},
            "highlight": {"shape": "rect", "width": 73, "height": 78, "color": "#f1cd80"},
        },
        "strings": english,
        "ui_code": f"const TABLE = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        renderer = "archived_capture_ui.js" if kind in CHOICE_GAMES else "archived_pile_ui.js"
        rebuild(kind, package, (PACKAGES / renderer).read_text(encoding="utf-8"))
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
