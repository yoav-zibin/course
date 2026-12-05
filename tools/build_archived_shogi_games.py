"""Rebuild portable shogi boards with reserve drops and promotion choices."""
import argparse
import json
import re

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece
from build_archived_chess_family import TEXT as CHESS_TEXT

STANDARD = ("", "K", "S", "G", "B", "P", "L", "R", "+P", "N", "E", "+B", "+R", "CP", "+S", "+L", "+N")
GAMES = {
    "annan_shogi": (9, 9, STANDARD), "dai_shogi": (15, 15, ()), "heian_shogi": (9, 8, STANDARD),
    "judkins_shogi": (6, 6, ()),
    "microshogi": (4, 5, ()),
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


def build_annan_shogi(package):
    locales = json.loads((PACKAGES / "locales" / "annan_shogi.json").read_text(encoding="utf-8"))
    retained = ("title", "server_illegal", "board_wins", "board_draw", "board_finished",
                "shogi_clear", "shogi_drop", "shogi_to", "shogi_promote", "shogi_plain")
    for locale, copy in locales.items():
        old = (package["declarative_ui"]["strings"] if locale == "en"
               else package["translations"][locale]["client_strings"])
        strings = {key: old[key] for key in retained} | copy["strings"]
        if locale == "en":
            english = strings
            package["rules"] = copy["rules"]
            package["ui_instructions"] = copy["instructions"]
        else:
            package["translations"][locale].update(
                client_strings=strings, game_logic_rules=copy["rules"], game_ui_rules=copy["instructions"])

    width, height = 588, 742
    board_size = 540
    source = (PACKAGES / "annan_shogi_ui.js").read_text(encoding="utf-8")
    package["server_code"] = (PACKAGES / "annan_shogi_server.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#22343b", "line_color": "#22343b"},
            {"id": "board_0", "kind": "grid", "x": 24, "y": 130, "width": board_size, "height": board_size,
             "rows": 9, "columns": 9, "color": "#e4bf88", "alternate_color": "#cba26e",
             "line_color": "#795335"},
        ],
        "piece_types": {
            "bottom": dict(piece("rect", 45, "#fff0cb", "#263337"), font_size=27),
            "top": dict(piece("rect", 45, "#244752", "#e8fbff"), font_size=27),
            "hand_bottom": dict(piece("rect", 45, "#fff0cb", "#263337"), font_size=20),
            "hand_top": dict(piece("rect", 45, "#244752", "#e8fbff"), font_size=20),
            "hand_ready": dict(piece("rect", 45, "#aee9cc", "#173e35"), font_size=20),
            "hand_selected": dict(piece("rect", 45, "#6fe1ae", "#173e35"), font_size=20),
            "ready": piece("rect", 53, "#175846"),
            "recent": piece("rect", 58, "#ffdf78"),
            "selected": piece("rect", 58, "#137755"),
            "support": piece("rect", 56, "#5e4592"),
            "check": piece("rect", 58, "#a12e22"),
            "capture": piece("rect", 56, "#12664a"),
            "hint": piece("circle", 24, "#155a43"),
        },
        "strings": english,
        "ui_code": "const WORDS = " + json.dumps(english, ensure_ascii=False) + ";\n\n" + source,
        "motion": {"move_ms": 230, "turn_pause_ms": 0},
    }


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


def build_judkins_shogi(package):
    presentation = package["declarative_ui"]
    width, height = 432, 610
    presentation["viewport"] = {"width": width, "height": height}
    presentation["boards"] = [
        {"id": "background", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
         "color": "#233238", "line_color": "#233238"},
        {"id": "board_0", "kind": "grid", "x": 24, "y": 144, "width": 384, "height": 384,
         "rows": 6, "columns": 6, "color": "#dfba83", "alternate_color": "#caa16d",
         "line_color": "#765334"},
    ]
    presentation["piece_types"] = {
        "black_piece": dict(piece("rect", 49, "#273638", "#fff3d2"), font_size=29),
        "white_piece": dict(piece("rect", 49, "#fff0ce", "#273638"), font_size=29),
        "legal": piece("rect", 58, "#174e3c"),
        "selected": piece("rect", 62, "#24a177"),
        "check": piece("rect", 62, "#af342a"),
        "last_square": piece("rect", 62, "#c48e43"),
        "hint": piece("circle", 22, "#164f3e"),
        "capture": piece("rect", 60, "#14664a"),
        "hand_piece": dict(piece("rect", 44, "#f8ddb0"), font_size=21),
        "hand_legal": dict(piece("rect", 44, "#abe8c4"), font_size=21),
        "hand_selected": dict(piece("rect", 48, "#56daab"), font_size=22),
    }
    words = json.dumps(presentation["strings"], ensure_ascii=False, sort_keys=True)
    source = (PACKAGES / "judkins_shogi_ui.js").read_text(encoding="utf-8")
    presentation["ui_code"] = f"const WORDS = {words};\n\n" + source



MICROSHOGI_TEXT = {
    "bottom_player": ("Bottom player", "Jugador de abajo", "Joueur du bas", "Untere Seite", "Jogador de baixo", "下方玩家", "नीचे का खिलाड़ी", "اللاعب في الأسفل"),
    "top_player": ("Top player", "Jugador de arriba", "Joueur du haut", "Obere Seite", "Jogador de cima", "上方玩家", "ऊपर का खिलाड़ी", "اللاعب في الأعلى"),
    "turn_name": ("{name} to move", "Turno de {name}", "À {name} de jouer", "{name} ist am Zug", "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "choose_piece": ("Select a marked piece.", "Elige una pieza marcada.", "Choisissez une pièce marquée.", "Wähle eine markierte Figur.", "Escolha uma peça marcada.", "选择标记的棋子。", "चिह्नित गोटी चुनें।", "اختر قطعة مميزة."),
    "choose_destination": ("Choose a marked square.", "Elige una casilla marcada.", "Choisissez une case marquée.", "Wähle ein markiertes Feld.", "Escolha uma casa marcada.", "选择标记的格子。", "चिह्नित खाना चुनें।", "اختر مربعًا مميزًا."),
    "in_check": ("King in check", "Rey en jaque", "Roi en échec", "König im Schach", "Rei em xeque", "王被将军", "राजा शह में है", "الملك في كش"),
    "checkmate": ("Checkmate", "Jaque mate", "Échec et mat", "Schachmatt", "Xeque-mate", "将死", "शह और मात", "كش مات"),
    "no_moves": ("No legal move", "Sin jugada legal", "Aucun coup légal", "Kein legaler Zug", "Sem jogada legal", "无合法走法", "कोई वैध चाल नहीं", "لا توجد نقلة قانونية"),
    "replay": ("Match replay", "Repetición", "Relecture", "Partiewiedergabe", "Repetição da partida", "对局回放", "मैच का पुनर्प्रदर्शन", "إعادة عرض المباراة"),
    "reserve": ("Reserve · {name}", "Reserva · {name}", "Réserve · {name}", "Vorrat · {name}", "Reserva · {name}", "持驹 · {name}", "आरक्षित गोटियाँ · {name}", "الاحتياط · {name}"),
    "reserve_empty": ("Empty reserve · {name}", "Reserva vacía · {name}", "Réserve vide · {name}", "Vorrat leer · {name}", "Reserva vazia · {name}", "无持驹 · {name}", "आरक्षित गोटियाँ नहीं · {name}", "الاحتياط فارغ · {name}"),
    "piece_at": ("{name}: {piece} on {square}", "{name}: {piece} en {square}", "{name} : {piece} en {square}", "{name}: {piece} auf {square}", "{name}: {piece} em {square}", "{name} 的 {piece} 在 {square}", "{square} पर {name} की {piece}", "{piece} لـ {name} على {square}"),
    "drop_face": ("Drop as {piece}", "Colocar como {piece}", "Parachuter en {piece}", "Als {piece} einsetzen", "Colocar como {piece}", "以 {piece} 面打入", "{piece} के रूप में रखें", "أسقط بوجه {piece}"),
    "move_at": ("Move to {square}", "Mover a {square}", "Déplacer en {square}", "Nach {square} ziehen", "Mover para {square}", "移动到 {square}", "{square} पर चलें", "انقل إلى {square}"),
    "capture_at": ("Capture on {square}", "Capturar en {square}", "Prendre en {square}", "Auf {square} schlagen", "Capturar em {square}", "在 {square} 吃子", "{square} पर गोटी लें", "التقط على {square}"),
    "last_move": ("Last move · {from} → {to}", "Última jugada · {from} → {to}", "Dernier coup · {from} → {to}", "Letzter Zug · {from} → {to}", "Última jogada · {from} → {to}", "上一步 · {from} → {to}", "पिछली चाल · {from} → {to}", "آخر نقلة · {from} إلى {to}"),
    "last_drop": ("Dropped {face} on {to}", "Se colocó {face} en {to}", "{face} parachuté en {to}", "{face} auf {to} eingesetzt", "{face} em {to}", "{face} 打入 {to}", "{face} को {to} पर रखा", "سقط {face} على {to}"),
    "last_flip": ("Capture on {to} · now {face}", "Captura en {to} · ahora {face}", "Prise en {to} · devient {face}", "Auf {to} geschlagen · jetzt {face}", "Captura em {to} · agora {face}", "在 {to} 吃子 · 翻为 {face}", "{to} पर गोटी ली · अब {face}", "التقاط على {to} · أصبحت {face}"),
}

MICROSHOGI_INSTRUCTIONS = (
    "Select a marked piece, then a marked square. A non-king piece flips automatically when it captures. In your reserve, each pair shows two faces of the same piece. Select the face you want to drop.",
    "Elige una pieza marcada y luego una casilla marcada. Toda pieza salvo el rey se voltea al capturar. En tu reserva, cada par muestra las dos caras de la misma pieza. Elige la cara que quieres colocar.",
    "Choisissez une pièce marquée, puis une case marquée. Toute pièce sauf le roi se retourne automatiquement en prenant. Dans votre réserve, chaque paire montre les deux faces de la même pièce. Choisissez la face à parachuter.",
    "Wähle eine markierte Figur und dann ein markiertes Feld. Jede Figur außer dem König wendet sich beim Schlagen automatisch. Jedes Paar im Vorrat zeigt zwei Seiten derselben Figur. Wähle die Seite zum Einsetzen.",
    "Escolha uma peça marcada e depois uma casa marcada. Toda peça, exceto o rei, vira automaticamente ao capturar. Na reserva, cada par mostra as duas faces da mesma peça. Escolha a face que quer colocar.",
    "先选择标记的棋子，再选择标记的格子。除王外，吃子的棋子会自动翻面。持驹区的每一组显示同一枚棋子的两面。选择要打入的一面。",
    "पहले चिह्नित गोटी चुनें, फिर चिह्नित खाना। राजा के अलावा हर गोटी दूसरी गोटी लेने पर अपने आप पलटती है। आरक्षित गोटियों में हर जोड़ी एक ही गोटी के दो पहलू दिखाती है। रखने के लिए कोई एक पहलू चुनें।",
    "اختر قطعة مميزة ثم مربعًا مميزًا. تنقلب القطعة تلقائيًا عندما تلتقط قطعة أخرى، باستثناء الملك. في احتياطك، يعرض كل زوج وجهي القطعة نفسها. اختر الوجه الذي تريد إسقاطه.",
)


def build_microshogi(package):
    old = package["declarative_ui"]["strings"]
    retained = ("server_illegal", "title", "board_wins", "board_draw", "board_finished", "shogi_clear")
    for i, locale in enumerate(LOCALES):
        prior = old if locale == "en" else package["translations"][locale]["client_strings"]
        strings = {key: prior[key] for key in retained}
        strings.update({key: values[i] for key, values in MICROSHOGI_TEXT.items()})
        if locale == "en":
            english = strings
        else:
            package["translations"][locale]["client_strings"] = strings
            package["translations"][locale]["game_ui_rules"] = MICROSHOGI_INSTRUCTIONS[i]
    package["ui_instructions"] = MICROSHOGI_INSTRUCTIONS[0]
    width, height = 376, 658
    source = (PACKAGES / "microshogi_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#24353a", "line_color": "#24353a"},
            {"id": "board_0", "kind": "grid", "x": 28, "y": 140, "width": 320, "height": 400,
             "rows": 5, "columns": 4, "color": "#dfba83", "alternate_color": "#caa16d",
             "line_color": "#75543a"},
        ],
        "piece_types": {
            "bottom": dict(piece("rect", 58, "#fff0ce", "#273638"), font_size=26),
            "top": dict(piece("rect", 58, "#273638", "#fff0ce"), font_size=26),
            "selected": piece("rect", 73, "#267659"),
            "legal": piece("rect", 69, "#174e3c"),
            "check": piece("rect", 77, "#a02120"),
            "last_square": piece("rect", 78, "#ffd26c"),
            "hint": piece("circle", 23, "#174e3c"),
            "capture": piece("rect", 76, "#267659"),
            "pair": dict(piece("rect", 76, "#456369"), height=44),
            "hand": dict(piece("rect", 34, "#dfd2ac"), font_size=15),
            "hand_legal": dict(piece("rect", 34, "#b9e9d0"), font_size=15),
            "hand_selected": dict(piece("rect", 34, "#60e0a8"), font_size=15),
        },
        "strings": english,
        "ui_code": "const WORDS = " + json.dumps(english, ensure_ascii=False) + ";\n\n" + source,
        "motion": {"move_ms": 230, "turn_pause_ms": 0},
    }


def build(kind, package, source):
    if kind == "annan_shogi":
        build_annan_shogi(package)
        return
    if kind == "microshogi":
        build_microshogi(package)
        return
    if kind == "judkins_shogi":
        build_judkins_shogi(package)
        return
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
                    left=left, top=top, names=names, countedHands=False)
    source_table = package["declarative_ui"]["strings"]
    keys = sorted(key for key in source_table if key.startswith("server_") or key == "title")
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
