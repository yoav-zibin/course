"""Rebuild the shared card table for archived trick-taking games."""
import argparse
import json
import re

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS as BOARD_STRINGS

ARCHIVED_TABLE_GAMES = {"bisca", "gaigel", "triomphe", "bierkopf", "koenigrufen"}
STAGED_TABLE_GAMES = {"binokel", "bura", "ninety_nine_trick", "julepe", "ruff_and_honours", "mouche"}
SEQUENCE_GAMES = {"fox_in_the_forest", "kille_varmland", "poch"}
ARCHIVED_TABLE_GAMES |= STAGED_TABLE_GAMES | SEQUENCE_GAMES
ACTION_GAMES = ARCHIVED_TABLE_GAMES | {"mariage", "skitgubbe", "trappola", "trekort", "tute", "twenty_nine"}
CHOICE_GAMES = ACTION_GAMES | {"auction_whist", "bid_euchre", "oh_hell", "pinochle"}
EXCHANGE_GAMES = {"bourre"}
CONTRACT_GAMES = {"brandeln", "forty_five", "rook"}
INDEXED_GAMES = {"doppelkopf", "jass", "klaberjass", "schafkopf", "tarneeb"}
STANDARD_INDEX = {"bete", "bester_bube", "black_maria", "brusquembille", "calabresella", "chicago",
                  "funfzehnern", "karnoffel", "knuffeln", "polignac", "ramsch", "reversis", "ristikontra"}
AUCTION_GAMES = {"boston", "coinche", "dreierles", "dreiertarock", "five_hundred", "preference", "quadrille", "zwikken"}
TAROT_GAMES = {"dreierles", "dreiertarock"}
AUTHORED_TABLE_GAMES = {"boston", "briscan", "cucu", "cucumber", "ganjifa", "michigan", "one_thousand_one", "put", "rams", "reversis", "triomphe", "twenty_nine"}
GAMES = AUTHORED_TABLE_GAMES | CHOICE_GAMES | EXCHANGE_GAMES | CONTRACT_GAMES | INDEXED_GAMES | STANDARD_INDEX | AUCTION_GAMES | {"agram", "brisca", "german_whist", "sedma", "sueca", "tarocchi"}
TEAM_GAMES = {"bisca", "bierkopf", "ruff_and_honours", "tarocchi"} | (CHOICE_GAMES - ACTION_GAMES - {"oh_hell"}) | {"twenty_nine"} | CONTRACT_GAMES | {"doppelkopf", "jass", "schafkopf", "sueca", "tarneeb"}
TEXT = {
    **{key: BOARD_STRINGS[key] for key in ("board_turn", "board_wait", "board_wins", "board_draw", "board_finished")},
    "table_player": ("Player {n}", "Jugador {n}", "Joueur {n}", "Spieler {n}", "Jogador {n}", "玩家 {n}", "खिलाड़ी {n}", "اللاعب {n}"),
    "table_play": ("Play {card}", "Jugar {card}", "Jouer {card}", "{card} spielen", "Jogar {card}", "打出 {card}", "{card} खेलें", "العب {card}"),
    "table_hand": ("Your hand", "Tu mano", "Votre main", "Deine Hand", "Sua mão", "你的手牌", "आपके पत्ते", "أوراقك"),
    "table_trump": ("Trump {suit}", "Triunfo {suit}", "Atout {suit}", "Trumpf {suit}", "Trunfo {suit}", "主牌 {suit}", "तुरुप {suit}", "الحكم {suit}"),
    "table_trick": ("Trick {n}", "Baza {n}", "Pli {n}", "Stich {n}", "Vaza {n}", "第 {n} 墩", "चाल {n}", "الأكلة {n}"),
    "table_bid": ("Bid {n}", "Pujar {n}", "Enchère {n}", "{n} bieten", "Licitar {n}", "叫牌 {n}", "{n} की बोली", "زايد بـ {n}"),
    "table_accept": ("Accept trump", "Aceptar triunfo", "Accepter l’atout", "Trumpf annehmen", "Aceitar trunfo", "接受主牌", "तुरुप स्वीकारें", "اقبل الحكم"),
    "table_pass": ("Pass", "Pasar", "Passer", "Passen", "Passar", "跳过", "पास", "مرّر"),
}
CONTRACT_TEXT = {
    "table_swap": ("Exchange {card}", "Cambiar {card}", "Échanger {card}", "{card} tauschen",
                   "Trocar {card}", "交换 {card}", "{card} बदलें", "بدّل {card}"),
    "table_team_wins": ("{names} win", "Ganan {names}", "{names} gagnent", "{names} gewinnen",
                        "{names} vencem", "{names} 获胜", "{names} जीतते हैं", "فاز {names}"),
}
ACTION_TEXT = {
    "table_reveal_play": ("Reveal trump and play {card}", "Revelar triunfo y jugar {card}",
                          "Révéler l’atout et jouer {card}", "Trumpf aufdecken und {card} spielen",
                          "Revelar trunfo e jogar {card}", "亮出主牌并打出 {card}",
                          "तुरुप दिखाएँ और {card} खेलें", "اكشف الحكم والعب {card}"),
    "table_cards_before": ("Previous cards", "Cartas anteriores", "Cartes précédentes", "Vorherige Karten",
                            "Cartas anteriores", "前一组牌", "पिछले पत्ते", "الأوراق السابقة"),
    "table_confirm_cards": ("Confirm cards ({n})", "Confirmar cartas ({n})", "Valider les cartes ({n})",
                            "Karten bestätigen ({n})", "Confirmar cartas ({n})", "确认选牌（{n}）",
                            "पत्ते पक्के करें ({n})", "أكّد الأوراق ({n})"),
    "table_select_card": ("Select {card}", "Elegir {card}", "Choisir {card}", "{card} auswählen",
                          "Selecionar {card}", "选择 {card}", "{card} चुनें", "اختر {card}"),
    "table_cards_after": ("More cards", "Más cartas", "Plus de cartes", "Weitere Karten",
                           "Mais cartas", "更多手牌", "और पत्ते", "أوراق أخرى"),
}
AUCTION_TEXT = {
    "table_discard": ("Discard {card}", "Descartar {card}", "Écarter {card}", "{card} abwerfen", "Descartar {card}", "弃掉 {card}", "{card} छोड़ें", "استبعد {card}"),
    "table_no_trump": ("No trump", "Sin triunfo", "Sans atout", "Ohne Trumpf", "Sem trunfo", "无主", "बिना तुरुप", "بلا حكم"),
}
EXCHANGE_TEXT = {
    "table_fold": ("Fold", "Retirarse", "Se coucher", "Aussteigen", "Desistir", "弃权", "हाथ छोड़ें", "انسحب"),
    "table_discard_selection": ("Keep hand / exchange {n}", "Conservar mano / cambiar {n}", "Garder la main / échanger {n}", "Hand behalten / {n} tauschen", "Manter mão / trocar {n}", "保留手牌 / 交换 {n} 张", "पत्ते रखें / {n} बदलें", "احتفظ بالأوراق / بدّل {n}"),
    "table_dark": ("Play a face-down draw", "Jugar una carta robada boca abajo", "Jouer une carte piochée face cachée", "Eine verdeckt gezogene Karte spielen", "Jogar uma carta comprada virada para baixo", "从牌堆暗抽一张打出", "ढका हुआ पत्ता खींचकर खेलें", "العب ورقة مسحوبة مقلوبة"),
}
INSTRUCTIONS = (
    "Tap a highlighted card to play it. Use the available buttons for bids and trump choices.",
    "Toca una carta resaltada para jugarla. Usa los botones disponibles para las pujas y la elección de triunfo.",
    "Touchez une carte en surbrillance pour la jouer. Utilisez les boutons proposés pour les enchères et le choix de l’atout.",
    "Tippe auf eine markierte Karte, um sie zu spielen. Nutze die angezeigten Schaltflächen zum Bieten und für die Trumpfwahl.",
    "Toque numa carta destacada para jogá-la. Use os botões disponíveis para licitar e escolher o trunfo.",
    "点击高亮的手牌出牌。请使用显示的按钮叫牌和选择主牌。",
    "पत्ता खेलने के लिए चमकते पत्ते पर टैप करें। बोली और तुरुप चुनने के लिए उपलब्ध बटन इस्तेमाल करें।",
    "اضغط على ورقة مميزة للعبها. استخدم الأزرار المتاحة للمزايدة واختيار الحكم.",
)


def rebuild(kind, package, source):
    if kind == "trappola":
        ui = package["declarative_ui"]
        words = json.dumps(ui["strings"], ensure_ascii=False)
        authored_ui = (PACKAGES / "trappola_ui.js").read_text(encoding="utf-8")
        ui["ui_code"] = f"const WORDS = {words};\n\n" + authored_ui
        return

    if kind in AUTHORED_TABLE_GAMES:
        if kind in {"cucumber", "one_thousand_one", "rams"}:
            package["server_code"] = (PACKAGES / f"{kind}_server.js").read_text(encoding="utf-8")
        ui = package["declarative_ui"]
        words = json.dumps(ui["strings"], ensure_ascii=False, sort_keys=True)
        authored_ui = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
        ui["ui_code"] = f"const WORDS = {words};\n\n" + authored_ui
        return

    if kind in {"bester_bube", "brisca", "brusquembille", "calabresella", "coinche", "jass", "sedma", "zwikken"}:
        if kind in {"bester_bube", "brusquembille", "coinche", "jass", "sedma", "zwikken"}:
            package["server_code"] = (PACKAGES / f"{kind}_server.js").read_text(encoding="utf-8")
        ui = package["declarative_ui"]
        words = json.dumps(ui["strings"], ensure_ascii=False, sort_keys=kind not in {"calabresella", "sedma"})
        authored_ui = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
        separator = "\n" if kind == "calabresella" else "\n\n"
        ui["ui_code"] = f"const WORDS = {words};" + separator + authored_ui
        return

    if kind in {"agram", "bid_euchre", "bierkopf", "black_maria", "brandeln", "forty_five", "fox_in_the_forest", "german_whist", "julepe", "kille_varmland", "mouche", "oh_hell", "poch", "polignac", "preference", "ristikontra", "rook", "ruff_and_honours", "tarneeb", "tute", "tarocchi"}:
        if kind == "black_maria":
            package["server_code"] = (PACKAGES / f"{kind}_server.js").read_text(encoding="utf-8")
        ui = package["declarative_ui"]
        authored_ui = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
        words = json.dumps(ui["strings"], ensure_ascii=False, sort_keys=kind != "mouche")
        ui["ui_code"] = f"const WORDS = {words};\n\n" + authored_ui
        return

    suits = ("CSHD" if kind in {"doppelkopf", "schafkopf"} else
             "CDHST" if kind in TAROT_GAMES else
             "CDHS" if kind in STANDARD_INDEX | AUCTION_GAMES | CONTRACT_GAMES | CHOICE_GAMES | EXCHANGE_GAMES else "SHDC")
    deck = []
    if kind == "bisca":
        suits = "CDHS"
        deck = [(suit, rank) for suit in range(4) for rank in ("2", "3", "4", "5", "6", "Q", "J", "K", "7", "A")]
    elif kind == "kille_varmland":
        suits = "X"
        deck = [(0, str(card//2+1)) for card in range(42)]
    elif kind == "koenigrufen":
        suits = "SHDCT"
        deck = [(suit, rank) for suit in range(4) for rank in ("7", "8", "9", "10", "J", "Q", "K", "A")]
        deck.extend((4, rank) for rank in ("I", "II", "III", "IV"))
    elif kind in INDEXED_GAMES:
        match = re.search(r"^const DECK = (.*);$", package["server_code"], re.MULTILINE)
        deck = json.loads(match[1])
    elif kind in TAROT_GAMES:
        deck = [(suit, rank) for suit in range(4) for rank in ("7", "8", "9", "10", "J", "C", "Q", "K")]
        deck.extend((4, str(rank)) for rank in range(1, 23))
    elif kind == "pinochle":
        deck = [(suit, rank) for suit in range(4) for rank in ("9", "J", "Q", "K", "10", "A")]
    elif kind in STANDARD_INDEX | AUCTION_GAMES | CONTRACT_GAMES | CHOICE_GAMES | EXCHANGE_GAMES:
        deck = [(suit, rank) for suit in range(4) for rank in range(2, 15)]
    if kind == "five_hundred":
        suits += "J"
        deck.append((4, ""))
    if kind == "rook":
        suits += "J"
        deck.append((4, ""))
    height = 690 if kind in {"black_maria", "preference", "five_hundred", "reversis", "calabresella"} | TAROT_GAMES else 590
    settings = {"suits": suits, "deck": deck, "team": kind in TEAM_GAMES}
    if kind in CHOICE_GAMES:
        settings["choice_table"] = True
    if kind in ACTION_GAMES:
        settings.update(action_table=True, team_scores=kind in {"twenty_nine", "bisca", "bierkopf", "ruff_and_honours"})
    if kind in ARCHIVED_TABLE_GAMES:
        settings["archived_table"] = kind
    if kind == "koenigrufen":
        settings["shared_outcome"] = True
    if kind in EXCHANGE_GAMES:
        settings["exchange"] = kind
    if kind in CONTRACT_GAMES:
        settings.update(contract=kind, team_scores=kind != "brandeln")
    if kind in AUCTION_GAMES:
        settings.update(auction=True, uses_points=kind in TAROT_GAMES | {"coinche"})
    if kind == "chicago":
        settings["multi_discard"] = True
    if kind in {"calabresella", "karnoffel", "knuffeln", "ramsch", "ristikontra", "kille_varmland"}:
        settings["shared_outcome"] = True
    selector = package["declarative_ui"]["strings"]
    retained = sorted(key for key in selector if kind in ACTION_GAMES or key.startswith("server_") or key == "title")
    for index, locale in enumerate(LOCALES):
        previous = selector if locale == "en" else package["translations"][locale]["client_strings"]
        strings = {key: previous[key] for key in retained}
        strings.update({key: words[index] for key, words in TEXT.items()})
        if kind in ACTION_GAMES:
            strings.update({key: words[index] for key, words in ACTION_TEXT.items()})
        if kind in CONTRACT_GAMES | CHOICE_GAMES:
            strings.update({key: words[index] for key, words in CONTRACT_TEXT.items()})
        if kind in AUCTION_GAMES | CONTRACT_GAMES | EXCHANGE_GAMES | {"calabresella", "reversis", "chicago", "fox_in_the_forest"}:
            strings.update({key: words[index] for key, words in AUCTION_TEXT.items()})
        if kind in EXCHANGE_GAMES | {"chicago", "ristikontra"}:
            strings.update({key: words[index] for key, words in EXCHANGE_TEXT.items()})
        if locale == "en":
            source_strings = strings
        else:
            package["translations"][locale]["client_strings"] = strings
            if kind not in EXCHANGE_GAMES | ACTION_GAMES:
                package["translations"][locale]["game_ui_rules"] = INSTRUCTIONS[index]
    if kind not in EXCHANGE_GAMES | ACTION_GAMES:
        package["ui_instructions"] = INSTRUCTIONS[0]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": height},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 620, "height": height,
             "color": "#162f2e", "line_color": "#162f2e"},
            {"id": "felt", "kind": "zone", "x": 18, "y": 208, "width": 584, "height": 124,
             "color": "#29473d", "line_color": "#8d7650"},
        ],
        "piece_types": {
            "red_card": {"shape": "card", "width": 68, "height": 83, "font_size": 25,
                         "color": "#fff5df", "text_color": "#902934"},
            "black_card": {"shape": "card", "width": 68, "height": 83, "font_size": 25,
                           "color": "#fff5df", "text_color": "#233137"},
            "halo": {"shape": "rect", "width": 76, "height": 91, "color": "#c9a962"},
        },
        "strings": source_strings,
        "ui_code": f"const TABLE = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(source_strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 260, "turn_pause_ms": 0},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=sorted(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_trick_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
