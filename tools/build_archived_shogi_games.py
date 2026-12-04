"""Rebuild portable shogi boards with reserve drops and promotion choices."""
import argparse
import json
import re

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece
from build_archived_chess_family import TEXT as CHESS_TEXT

STANDARD = ("", "K", "S", "G", "B", "P", "L", "R", "+P", "N", "E", "+B", "+R", "CP", "+S", "+L", "+N")
JUDKINS = ("", "K", "G", "S", "N", "B", "R", "P", "", "", "", "", "", "+S", "+N", "+B", "+R", "+P")
GAMES = {
    "annan_shogi": (9, 9, STANDARD), "dai_shogi": (15, 15, ()), "heian_shogi": (9, 8, STANDARD),
    "judkins_shogi": (6, 6, JUDKINS),
    "microshogi": (4, 5, ("", "K", "S", "G", "B", "P", "L", "R", "+P", "N")),
    "minishogi": (5, 5, ()), "sho_shogi": (9, 9, STANDARD),
}
TEXT = {
    **{k: STRINGS[k] for k in ("board_turn", "board_wait", "board_wins", "board_draw", "board_finished")},
    "shogi_from": CHESS_TEXT["chess_origin"],
    "shogi_to": CHESS_TEXT["chess_destination"],
    "shogi_clear": CHESS_TEXT["chess_reset"],
    "shogi_drop": ("Select {piece} from hand", "Seleccionar {piece} de la mano", "Choisir {piece} dans la réserve", "{piece} aus der Hand auswählen", "Selecionar {piece} da mão", "从手中选择 {piece}", "हाथ से {piece} चुनें", "اختر {piece} من اليد"),
    "shogi_promote": ("Promote", "Promocionar", "Promouvoir", "Befördern", "Promover", "升变", "पदोन्नति", "رقِّ القطعة"),
    "shogi_plain": ("Keep current rank", "Mantener el rango actual", "Garder le rang actuel", "Aktuellen Rang behalten", "Manter o valor atual", "保留当前等级", "मौजूदा श्रेणी रखें", "احتفظ بالرتبة الحالية"),
}
INSTRUCTIONS = (
    "Tap a piece on the board or in your reserve, then tap a highlighted destination. Choose whether to promote when asked.",
    "Toca una pieza del tablero o de tu reserva y luego un destino resaltado. Elige si quieres promocionar cuando se indique.",
    "Touchez une pièce du plateau ou de votre réserve, puis une destination en surbrillance. Choisissez une promotion si elle est proposée.",
    "Tippe auf eine Figur auf dem Brett oder in deinem Vorrat und dann auf ein markiertes Ziel. Wähle eine Beförderung, wenn sie angeboten wird.",
    "Toque numa peça do tabuleiro ou da sua reserva e depois num destino destacado. Escolha se deseja promover quando solicitado.",
    "点击棋盘上或手中的己方棋子，再点击高亮目的地。出现提示时选择是否升变。",
    "बोर्ड या अपनी आरक्षित गोटियों से गोटी चुनें, फिर चमकते गंतव्य पर टैप करें। पूछे जाने पर पदोन्नति चुनें।",
    "اضغط على قطعة في اللوحة أو في احتياطك ثم اضغط على وجهة مميزة. اختر الترقية عند ظهور الخيار.",
)


def build_dai_shogi(package):
    server = (PACKAGES / "dai_shogi_server.js").read_text(encoding="utf-8")
    source = (PACKAGES / "dai_shogi_ui.js").read_text(encoding="utf-8")
    promotions = json.loads(re.search(r"^const PROMOTE = (.+);$", server, re.MULTILINE)[1])
    presentation = package["declarative_ui"]
    words = json.dumps(presentation["strings"], ensure_ascii=False)
    presentation["ui_code"] = (
        f"const WORDS = {words};\n"
        f"const PROMOTIONS = {json.dumps(promotions)};\n\n"
        + source
    )
    package["server_code"] = server


def build_heian_shogi(package):
    presentation = package["declarative_ui"]
    words = json.dumps(presentation["strings"], ensure_ascii=False, sort_keys=True)
    ui_source = (PACKAGES / "heian_shogi_ui.js").read_text(encoding="utf-8")
    presentation["ui_code"] = f"const WORDS = {words};\n\n" + ui_source
    package["server_code"] = (PACKAGES / "heian_shogi_server.js").read_text(encoding="utf-8")


def build(kind, package, source):
    if kind == "dai_shogi":
        build_dai_shogi(package)
        return
    if kind == "heian_shogi":
        build_heian_shogi(package)
        return
    columns, rows, names = GAMES[kind]
    unit = min(80, 570 // columns)
    width = max(460, columns * unit + 50)
    left, top = (width - columns * unit) / 2, 163
    height = top + rows * unit + 119
    settings = dict(columns=columns, rows=rows, unit=unit, width=width, height=height,
                    left=left, top=top, names=names, countedHands=kind == "judkins_shogi")
    if kind == "microshogi":
        settings["reverseFaces"] = {2: 6, 3: 7, 4: 8, 5: 9}
    source_table = package["declarative_ui"]["strings"]
    extra = {"impasse", "accept", "decline", "resign", "confirm"} if kind == "judkins_shogi" else set()
    keys = sorted({key for key in source_table if key.startswith("server_") or key == "title"} | extra)
    for i, locale in enumerate(LOCALES):
        prior = source_table if locale == "en" else package["translations"][locale]["client_strings"]
        strings = {key: prior[key] for key in keys}
        strings.update({key: values[i] for key, values in TEXT.items()})
        if locale == "en":
            english = strings
        else:
            package["translations"][locale]["client_strings"] = strings
            package["translations"][locale]["game_ui_rules"] = INSTRUCTIONS[i]
    package["ui_instructions"] = INSTRUCTIONS[0]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": columns >= 9},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#28363c", "line_color": "#28363c"},
            {"id": "board_0", "kind": "grid", "x": left, "y": top, "width": columns * unit, "height": rows * unit,
             "rows": rows, "columns": columns, "color": "#d5aa74", "alternate_color": "#c49a68",
             "line_color": "#865c46"},
        ],
        "piece_types": {
            "piece": piece("rect", unit * 0.79, "#f9e3b6", "#252931"),
            "opponent": piece("rect", unit * 0.79, "#cbdbae", "#252931"),
            "selected": piece("rect", unit - 2, "#efcd80"),
            "hint": piece("circle", unit * 0.67, "#87bb9c"),
            "hand": piece("rect", 34, "#edd3a5"),
            "hand_selected": piece("rect", 34, "#8cc6a3"),
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 230, "turn_pause_ms": 0},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_shogi_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        build(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
