"""Rebuild private hands and shared reveals for archived card tables."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = {
    "casino_war_duel": "war",
    "faro": "faro", "brag": "stay", "guts": "stay", "sette_e_mezzo_single_deal": "indexed",
    "red_dog": "indexed", "trente_et_quarante": "indexed",
    "sette_e_mezzo": "sette", "oicho_kabu": "oicho", "blackjack_dealer_duel": "blackjack", "baccarat": "baccarat", "five_card_draw": "five_card_draw",
}
DISCARD = ("Mark {card}", "Marcar {card}", "Marquer {card}", "{card} markieren",
           "Marcar {card}", "标记 {card}", "{card} चिह्नित करें", "حدّد {card}")


DEALER_CONFIRM = ("Reveal and resolve", "Revelar y resolver", "Révéler et résoudre", "Aufdecken und auswerten",
                  "Revelar e resolver", "翻牌并结算", "पत्ता खोलें और नतीजा देखें", "اكشف الأوراق واحسم النتيجة")
LAST_REVEAL = ("Last reveal", "Última revelación", "Dernier tirage", "Letzte Aufdeckung", "Última revelação",
               "上次翻牌", "पिछला खुलासा", "آخر كشف")


def rebuild(kind, package, source):
    english = package["declarative_ui"]["strings"]
    if kind in {"faro", "guts"}:
        reducer = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
        separator = "\n\n" if kind == "faro" else "\n"
        package["declarative_ui"]["ui_code"] = f"const WORDS = {json.dumps(english, ensure_ascii=False)};" + separator + reducer
        return
    if GAMES[kind] in {"five_card_draw", "stay", "indexed", "blackjack"}:
        for i, locale in enumerate(LOCALES):
            words = english if locale == "en" else package["translations"][locale]["client_strings"]
            if kind == "five_card_draw":
                words["draw_card"] = DISCARD[i]
            elif kind == "blackjack_dealer_duel":
                words["dealer_confirm"] = DEALER_CONFIRM[i]
            else:
                if kind == "red_dog":
                    words["red_dog_revealed"] = LAST_REVEAL[i]
                for key in ("board_turn", "board_wait", "board_wins", "board_draw", "board_finished"):
                    words[key] = STRINGS[key][i]
    height = 488
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": height},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 620, "height": height,
             "color": "#273d48", "line_color": "#273d48"},
            {"id": "felt", "kind": "zone", "x": 16, "y": 151, "width": 588, "height": 320,
             "color": "#3b564e", "line_color": "#97826a"},
        ],
        "piece_types": {
            "back": {**piece("card", 60, "#68637b", "#d9c9a6"), "height": 78, "font_size": 20},
            "red": {**piece("card", 60, "#faefd6", "#a44a53"), "height": 78, "font_size": 25},
            "dark": {**piece("card", 60, "#faefd6", "#283a47"), "height": 78, "font_size": 25},
            "halo": {**piece("rect", 65, "#efc678"), "height": 84},
        },
        "strings": english,
        "ui_code": f"const TABLE = {json.dumps({'kind': GAMES[kind], 'game': kind})};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 180},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_card_table_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        path = PACKAGES / (kind + ".json")
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2, sort_keys=(kind == "guts")) + "\n", encoding="utf-8")
