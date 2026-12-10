"""Rebuild the portable auctions, color rows, and cash bids."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = {"no_thanks": "thanks", "coloretto": "colors", "for_sale": "property",
         "high_society": "society", "medici": "cargo", "modern_art_open_auction": "art", "biblios": "biblios"}
TEXT = {
    "board_draw": STRINGS["board_draw"],
    "activity_turn": ("{name} to act", "Turno de {name}", "À {name} de jouer",
                      "{name} ist am Zug", "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "chips": ("Chips {n}", "Fichas {n}", "Jetons {n}", "Chips {n}", "Fichas {n}", "筹码 {n}", "चिप {n}", "الرقائق {n}"),
    "points": ("Points {n}", "Puntos {n}", "Points {n}", "Punkte {n}", "Pontos {n}", "分数 {n}", "अंक {n}", "النقاط {n}"),
    "balance": ("Balance {n}", "Saldo {n}", "Solde {n}", "Guthaben {n}", "Saldo {n}", "余额 {n}", "शेष {n}", "الرصيد {n}"),
    "offer_amount": ("Bid {n}", "Puja {n}", "Offre {n}", "Gebot {n}", "Lance {n}", "出价 {n}", "बोली {n}", "المزايدة {n}"),
    "choose_bid": ("Choose bid amount", "Elige el importe de la puja", "Choisissez le montant de l’offre",
                   "Wähle die Gebotshöhe", "Escolha o valor do lance", "选择出价金额", "बोली की राशि चुनें", "اختر مبلغ المزايدة"),
    "minimum_bid": ("Minimum raise · {n}", "Subida mínima · {n}", "Relance minimale · {n}", "Mindesterhöhung · {n}",
                    "Aumento mínimo · {n}", "最低加价 · {n}", "न्यूनतम बढ़ोतरी · {n}", "أقل زيادة · {n}"),
    "choose_note": ("Select note {n}", "Seleccionar billete {n}", "Sélectionner le billet {n}", "Schein {n} wählen",
                    "Selecionar nota {n}", "选择面额 {n}", "{n} का नोट चुनें", "اختر ورقة النقد {n}"),
    "chips_on_card": ("Chips on card · {n}", "Fichas en la carta · {n}", "Jetons sur la carte · {n}",
                      "Chips auf der Karte · {n}", "Fichas na carta · {n}", "牌上筹码 · {n}", "पत्ते पर चिप · {n}", "الرقائق على البطاقة · {n}"),
    "deck_left": ("Remaining · {n}", "Restantes · {n}", "Restants · {n}", "Übrig · {n}",
                  "Restantes · {n}", "剩余 · {n}", "शेष · {n}", "المتبقي · {n}"),
    "row_label": ("Row {n}", "Fila {n}", "Rangée {n}", "Reihe {n}", "Fila {n}", "第 {n} 行", "पंक्ति {n}", "الصف {n}"),
    "final_round": ("Final round", "Última ronda", "Dernière manche", "Letzte Runde",
                    "Última rodada", "最后一轮", "अंतिम दौर", "الجولة الأخيرة"),
    "property_sale": ("Properties up for auction", "Propiedades en subasta", "Biens aux enchères", "Immobilien zur Auktion",
                      "Imóveis em leilão", "待拍卖房产", "नीलामी में संपत्तियाँ", "العقارات المعروضة في المزاد"),
    "property_checks": ("Checks up for grabs", "Cheques en juego", "Chèques à gagner", "Ausliegende Schecks",
                        "Cheques em jogo", "待争夺支票", "उपलब्ध चेक", "الشيكات المتاحة"),
    "own_cards": ("Your cards", "Tus cartas", "Vos cartes", "Deine Karten", "Suas cartas", "你的手牌", "आपके पत्ते", "أوراقك"),
    "discard_luxury": ("Choose a luxury to discard", "Elige un lujo para descartar", "Choisissez un luxe à défausser",
                       "Wähle einen Luxus zum Ablegen", "Escolha um luxo para descartar", "选择要弃掉的奢侈品",
                       "त्यागने के लिए विलासिता चुनें", "اختر بطاقة رفاهية للتخلص منها"),
    "discard_card": ("Discard card {n}", "Descartar carta {n}", "Défausser la carte {n}", "Karte {n} ablegen",
                     "Descartar carta {n}", "弃掉第 {n} 张牌", "पत्ता {n} त्यागें", "تخلص من البطاقة {n}"),
    "day": ("Round {n}", "Ronda {n}", "Manche {n}", "Runde {n}", "Rodada {n}", "第 {n} 轮", "दौर {n}", "الجولة {n}"),
    "pick_book": ("Choose card {card}", "Elegir carta {card}", "Choisir la carte {card}", "Karte {card} wählen",
                  "Escolher carta {card}", "选择牌 {card}", "{card} पत्ता चुनें", "اختر البطاقة {card}"),
    "offer_art": ("Offer painting {card}", "Ofrecer cuadro {card}", "Mettre en vente le tableau {card}",
                  "Gemälde {card} anbieten", "Oferecer quadro {card}", "拍卖画作 {card}", "चित्र {card} पेश करें", "اعرض اللوحة {card}"),
}
COLORS = ("#e4b881", "#a2d5c9", "#eda2a0", "#c5aff2", "#88cce4", "#e6db8e", "#b7d290", "#e8cbe0", "#eff4eb")
SYMBOLS = ("◆", "●", "▲", "■", "✦", "⬟", "✚", "+2", "★")


def rebuild(package, mode, reducer):
    height = {"thanks": 658, "colors": 640, "property": 574, "society": 542, "cargo": 694, "art": 530}[mode]
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if i == 0 else package["translations"][locale]["client_strings"]
        strings.update({key: localized[i] for key, localized in TEXT.items()})
    settings = {"mode": mode, "notes": (1, 2, 3, 4, 6, 8, 10, 12, 15, 20, 25), "symbols": SYMBOLS}
    types = {f"color_{i}": {**piece("rect", 46, color), "height": 52, "font_size": 17}
             for i, color in enumerate(COLORS)}
    types.update({f"small_color_{i}": {**piece("rect", 32, color), "height": 33, "font_size": 14}
                  for i, color in enumerate(COLORS)})
    types.update(card={**piece("rect", 48, "#f2d9af"), "height": 55},
                 note={**piece("rect", 47, "#c6dec0"), "height": 46},
                 lot_card={**piece("rect", 102, "#f2d09a"), "height": 126})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 650, "height": height},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 650, "height": height,
             "color": "#213e39", "line_color": "#436d5f"},
            {"id": "scoreboard", "kind": "zone", "x": 13, "y": 98, "width": 624, "height": 154,
             "color": "#2d5147", "line_color": "#446f61"},
        ],
        "piece_types": types, "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings, ensure_ascii=False)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + reducer,
    }


def rebuild_modern_art(package):
    english = package["declarative_ui"]["strings"]
    source = PACKAGES / "modern_art_open_auction"
    localized = json.loads((source / "strings.json").read_text(encoding="utf-8"))
    keep = ("activity_turn", "balance", "bid", "board_draw", "choose_bid", "offer_art",
            "own_cards", "pass", "server_illegal", "winners")
    for i, locale in enumerate(LOCALES):
        strings = english if i == 0 else package["translations"][locale]["client_strings"]
        used = {key: strings[key] for key in keep}
        strings.clear()
        strings.update(used)
        strings.update({key: phrases[i] for key, phrases in localized.items()})
    reducer = (source / "ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 400, "height": 488},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 400, "height": 488,
             "color": "#213e39", "line_color": "#436d5f"},
            {"id": "scoreboard", "kind": "zone", "x": 6, "y": 62, "width": 388, "height": 92,
             "color": "#2d5147", "line_color": "#446f61"},
        ],
        "piece_types": {f"color_{i}": {**piece("rect", 55, color), "height": 48, "font_size": 22}
                        for i, color in enumerate(COLORS[:5])},
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + reducer,
    }


def rebuild_high_society(package):
    english = package["declarative_ui"]["strings"]
    localized = json.loads((PACKAGES / "high_society" / "strings.json").read_text(encoding="utf-8"))
    keep = ("activity_turn", "bid", "board_draw", "choose_note", "discard_card",
            "discard_luxury", "pass", "points", "server_illegal")
    for i, locale in enumerate(LOCALES):
        strings = english if i == 0 else package["translations"][locale]["client_strings"]
        used = {key: strings[key] for key in keep}
        strings.clear()
        strings.update(used)
        strings.update({key: phrases[i] for key, phrases in localized.items()})
    reducer = (PACKAGES / "high_society_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 420, "height": 592},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 420, "height": 592,
             "color": "#213e39", "line_color": "#436d5f"},
            {"id": "scoreboard", "kind": "zone", "x": 6, "y": 66, "width": 408, "height": 256,
             "color": "#2d5147", "line_color": "#446f61"},
        ],
        "piece_types": {
            "lot": {**piece("rect", 64, "#f2d09a"), "height": 76, "font_size": 30},
            "lot_green": {**piece("rect", 64, "#a5cbb0"), "height": 76, "font_size": 30},
            "lot_bad": {**piece("rect", 64, "#e5b6a2"), "height": 76, "font_size": 30},
            "note": {**piece("rect", 56, "#c6dec0"), "height": 41, "font_size": 23},
            "note_selected": {**piece("rect", 56, "#ffdf99"), "height": 41, "font_size": 23},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + reducer,
    }


def rebuild_biblios(package):
    presentation = package["declarative_ui"]
    strings = json.dumps(presentation["strings"], ensure_ascii=False)
    reducer = (PACKAGES / "biblios_ui.js").read_text(encoding="utf-8")
    presentation["ui_code"] = f"const WORDS = {strings};\n\n{reducer}"


def rebuild_no_thanks(package):
    source = PACKAGES / "no_thanks"
    localized = json.loads((source / "strings.json").read_text(encoding="utf-8"))
    keep = ("activity_turn", "chips", "chips_on_card", "deck_left", "server_illegal", "winner")
    previous = package["declarative_ui"]["strings"]
    english = {key: previous[key] for key in keep}
    english.update({key: phrases[0] for key, phrases in localized.items()})
    for i, locale in enumerate(LOCALES[1:], start=1):
        translation = package["translations"][locale]
        old = translation["client_strings"]
        translation["client_strings"] = {key: old[key] for key in keep}
        translation["client_strings"].update({key: phrases[i] for key, phrases in localized.items()})
    reducer = (source / "ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 420, "height": 493},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 420, "height": 493,
             "color": "#213e39", "line_color": "#436d5f"},
            {"id": "collections", "kind": "zone", "x": 6, "y": 141, "width": 408, "height": 345,
             "color": "#2d5147", "line_color": "#446f61"},
        ],
        "piece_types": {
            "lot_card": {**piece("rect", 64, "#f2d09a"), "height": 78, "font_size": 38},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + reducer,
    }


def rebuild_for_sale(package):
    localized = json.loads((PACKAGES / "locales/for_sale.json").read_text(encoding="utf-8"))
    keep = ("activity_turn", "balance", "bid", "board_draw", "choose_bid",
            "property_checks", "property_sale", "sell", "server_illegal", "winners")
    for i, locale in enumerate(LOCALES):
        bundle = package["declarative_ui"] if i == 0 else package["translations"][locale]
        field = "strings" if i == 0 else "client_strings"
        strings = {key: bundle[field][key] for key in keep}
        strings.update({key: values[i] for key, values in localized.items()
                        if key not in ("rules_suffix", "instructions")})
        bundle[field] = strings
    english = package["declarative_ui"]["strings"]
    reducer = (PACKAGES / "for_sale_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 450, "height": 615},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 450, "height": 615,
             "color": "#213e39", "line_color": "#436d5f"},
            {"id": "scoreboard", "kind": "zone", "x": 7, "y": 86, "width": 436, "height": 163,
             "color": "#2d5147", "line_color": "#446f61"},
        ],
        "piece_types": {
            "property": {**piece("rect", 62, "#f2d9af"), "height": 54, "font_size": 26},
            "check": {**piece("rect", 62, "#c6dec0"), "height": 54, "font_size": 21},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + reducer,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    reducer = (PACKAGES / "archived_auction_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if GAMES[kind] == "art":
            rebuild_modern_art(package)
        elif GAMES[kind] == "biblios":
            rebuild_biblios(package)
        elif GAMES[kind] == "society":
            rebuild_high_society(package)
        elif GAMES[kind] == "thanks":
            rebuild_no_thanks(package)
        elif GAMES[kind] == "property":
            rebuild_for_sale(package)
        else:
            rebuild(package, GAMES[kind], reducer)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
