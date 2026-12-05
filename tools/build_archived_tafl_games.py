"""Build the portable boards for the archived tafl variants."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece
from build_archived_chess_family import TEXT as CHESS_TEXT

# Board size and where the king can escape. Jeson Mor has its own published board.
GAMES = {
    "fidchell": (7, "corners"), "brandubh": (7, "corners"), "tablut": (9, "corners"),
    "tawlbwrdd": (11, "edge"), "alea_evangelii": (19, "corner_blocks"),
    "ard_ri": (7, "corners"), "gwyddbwyll": (7, "corners"),
    "latrunculi": (8, "dux"),
}
INSTRUCTIONS = (
    "Tap one of your pieces, then tap a highlighted square to slide it. Gold squares show the king’s escape route.",
    "Toca una pieza propia y luego una casilla resaltada para deslizarla. Las casillas doradas indican la salida del rey.",
    "Touchez un de vos pions, puis une case en surbrillance pour le faire glisser. Les cases dorées indiquent les sorties du roi.",
    "Tippe auf eine deiner Figuren und dann auf ein markiertes Feld. Goldene Felder zeigen die Fluchtfelder des Königs.",
    "Toque numa peça sua e depois numa casa destacada para a deslizar. As casas douradas mostram as saídas do rei.",
    "点击己方棋子，再点击高亮格滑动棋子。金色格表示国王的逃脱位置。",
    "अपनी गोटी पर टैप करें, फिर उसे चलाने के लिए चमकते खाने पर टैप करें। सुनहरे खाने राजा के निकास दिखाते हैं।",
    "اضغط على إحدى قطعك ثم على مربع مميز لتحريكها. تُظهر المربعات الذهبية مخارج الملك.",
)
TEXT = {
    **{k: STRINGS[k] for k in ("board_turn", "board_wait", "board_wins", "board_draw", "board_finished")},
    "tafl_from": CHESS_TEXT["chess_origin"],
    "tafl_to": CHESS_TEXT["chess_destination"],
}

GWYDDBWYLL_TEXT = {
    "attack_turn": (
        "Attackers to move",
        "Turno de los atacantes",
        "Aux attaquants de jouer",
        "Angreifer am Zug",
        "Vez dos atacantes",
        "进攻方行动",
        "आक्रमणकारियों की बारी",
        "دور المهاجمين",
    ),
    "guard_turn": (
        "Defenders to move",
        "Turno de los defensores",
        "Aux défenseurs de jouer",
        "Verteidiger am Zug",
        "Vez dos defensores",
        "防守方行动",
        "रक्षकों की बारी",
        "دور المدافعين",
    ),
    "attack_goal": (
        "Capture the king",
        "Captura al rey",
        "Capturez le roi",
        "Fange den König",
        "Capture o rei",
        "擒获国王",
        "राजा को पकड़ें",
        "أسر الملك",
    ),
    "guard_goal": (
        "Get the king to a gold corner",
        "Lleva al rey a una esquina dorada",
        "Menez le roi à un coin doré",
        "Bring den König in eine goldene Ecke",
        "Leve o rei a um canto dourado",
        "让国王到达金色角格",
        "राजा को सुनहरे कोने तक पहुँचाएँ",
        "أوصل الملك إلى ركن ذهبي",
    ),
    "pick_piece": (
        "Select a ringed piece",
        "Elige una pieza con un aro",
        "Choisissez une pièce cerclée",
        "Wähle eine umringte Figur",
        "Escolha uma peça com um aro",
        "选择带圆环的棋子",
        "घेरे वाली गोटी चुनें",
        "اختر قطعة محاطة بحلقة",
    ),
    "pick_square": (
        "Tap a dot or drag the piece there",
        "Toca un punto o arrastra allí la pieza",
        "Touchez un point ou glissez-y la pièce",
        "Tippe auf einen Punkt oder ziehe die Figur dorthin",
        "Toque num ponto ou arraste a peça até lá",
        "点击圆点或将棋子拖到圆点上",
        "बिंदु पर टैप करें या गोटी वहाँ खींचें",
        "اضغط على نقطة أو اسحب القطعة إليها",
    ),
    "board_waiting": (
        "Waiting for their move",
        "Esperando su jugada",
        "En attente de leur coup",
        "Warte auf den nächsten Zug",
        "Aguardando a jogada",
        "等待对方行动",
        "उनकी चाल की प्रतीक्षा है",
        "بانتظار نقلتهم",
    ),
    "attack_win": (
        "Attackers win",
        "Ganan los atacantes",
        "Les attaquants gagnent",
        "Die Angreifer gewinnen",
        "Os atacantes vencem",
        "进攻方获胜",
        "आक्रमणकारी जीते",
        "فاز المهاجمون",
    ),
    "guard_win": (
        "Defenders win",
        "Ganan los defensores",
        "Les défenseurs gagnent",
        "Die Verteidiger gewinnen",
        "Os defensores vencem",
        "防守方获胜",
        "रक्षक जीते",
        "فاز المدافعون",
    ),
    "king_caught": (
        "The king was captured",
        "El rey fue capturado",
        "Le roi a été capturé",
        "Der König wurde gefangen",
        "O rei foi capturado",
        "国王被擒获",
        "राजा पकड़ा गया",
        "أُسر الملك",
    ),
    "king_escaped": (
        "The king reached a corner",
        "El rey llegó a una esquina",
        "Le roi a atteint un coin",
        "Der König hat eine Ecke erreicht",
        "O rei chegou a um canto",
        "国王到达角格",
        "राजा कोने तक पहुँचा",
        "وصل الملك إلى ركن",
    ),
    "draw_limit": (
        "300 moves reached",
        "Se alcanzaron las 300 jugadas",
        "300 coups joués",
        "300 Züge gespielt",
        "300 jogadas disputadas",
        "已走满 300 步",
        "300 चालें पूरी हुईं",
        "بُلِغ حدّ 300 نقلة",
    ),
    "draw_blocked": (
        "No legal moves remain for the side to play",
        "El bando en turno no tiene jugadas legales",
        "Le camp au trait ne peut plus jouer",
        "Die Seite am Zug hat keinen legalen Zug",
        "O lado da vez não tem jogadas válidas",
        "轮到走棋的一方无合法走法",
        "जिस पक्ष की बारी है उसकी कोई वैध चाल नहीं",
        "لا توجد نقلة قانونية للطرف صاحب الدور",
    ),
    "review": (
        "Move history",
        "Historial de jugadas",
        "Historique des coups",
        "Zugverlauf",
        "Histórico de jogadas",
        "走棋记录",
        "चालों का इतिहास",
        "سجل النقلات",
    ),
    "last_slide": (
        "Last move: {from} → {to}",
        "Última jugada: {from} → {to}",
        "Dernier coup : {from} → {to}",
        "Letzter Zug: {from} → {to}",
        "Última jogada: {from} → {to}",
        "上一步：{from} → {to}",
        "पिछली चाल: {from} → {to}",
        "آخر نقلة: ⁦{from} → {to}⁩",
    ),
}

BRANDUBH_TEXT = {
    **{key: GWYDDBWYLL_TEXT[key] for key in (
        "attack_turn", "guard_turn", "attack_goal", "guard_goal", "pick_piece",
        "pick_square", "attack_win", "guard_win", "king_caught", "king_escaped",
        "review", "last_slide",
    )},
    "draw_limit": (
        "{n} moves reached", "Se alcanzaron {n} jugadas", "{n} coups joués",
        "{n} Züge gespielt", "{n} jogadas disputadas", "已走满 {n} 步",
        "{n} चालें पूरी हुईं", "بُلِغ حدّ {n} نقلة",
    ),
    "blocked_loss": (
        "The other side has no legal move", "El otro bando no puede mover",
        "Le camp adverse ne peut plus jouer", "Die Gegenseite kann nicht ziehen",
        "O outro lado não pode jogar", "另一方无棋可走",
        "दूसरे पक्ष के पास कोई वैध चाल नहीं है", "لا توجد نقلة قانونية للطرف الآخر",
    ),
    "captured": (
        "Captured on {squares}", "Capturas en {squares}", "Prises en {squares}",
        "Geschlagen auf {squares}", "Capturas em {squares}", "吃子位置：{squares}",
        "{squares} पर मोहरे पकड़े गए", "أُسرت قطع في ⁦{squares}⁩",
    ),
}

ALEA_TEXT = {
    **{key: value for key, value in BRANDUBH_TEXT.items() if key != "captured"},
    "capture_count": (
        "Pieces captured: {n}", "Piezas capturadas: {n}", "Pions capturés : {n}",
        "Geschlagene Figuren: {n}", "Peças capturadas: {n}", "吃子数：{n}",
        "पकड़ी गई गोटियाँ: {n}", "القطع المأسورة: {n}",
    ),
}


CORNER_TAFL_INSTRUCTIONS = (
    "Pick a ringed piece, then tap a legal dot or drag the selected piece there. The dark attackers move first. The king escapes at a gold corner.",
    "Elige una pieza con un aro. Toca un punto permitido o arrastra la pieza seleccionada hasta él. Los atacantes oscuros empiezan. El rey escapa por una esquina dorada.",
    "Choisissez une pièce cerclée, puis touchez un point autorisé ou glissez-y la pièce choisie. Les attaquants foncés commencent. Le roi s’échappe par un coin doré.",
    "Wähle eine umringte Figur und tippe auf einen erlaubten Punkt oder ziehe die Figur dorthin. Die dunklen Angreifer beginnen. Der König entkommt über eine goldene Ecke.",
    "Escolha uma peça com aro, depois toque num ponto válido ou arraste a peça selecionada até lá. Os atacantes escuros começam. O rei escapa por um canto dourado.",
    "选择带圆环的棋子，再点击合法落点或将选中的棋子拖到该处。深色进攻方先行。国王抵达金色角格即可逃脱。",
    "घेरे वाली गोटी चुनें, फिर वैध बिंदु पर टैप करें या चुनी हुई गोटी वहाँ खींचें। गहरे रंग के आक्रमणकारी पहले चलते हैं। राजा सुनहरे कोने से निकलता है।",
    "اختر قطعة محاطة بحلقة، ثم اضغط على نقطة متاحة أو اسحب القطعة المحددة إليها. يبدأ المهاجمون ذوو القطع الداكنة. يهرب الملك عبر ركن ذهبي.",
)


def escapes(size, mode):
    if mode in {"dux", "knights"}:
        return []
    outer = {0, size - 1}
    if mode == "edge":
        return [y * size + x for y in range(size) for x in range(size) if x in outer or y in outer]
    if mode == "corner_blocks":
        outer.update((1, size - 2))
    return [y * size + x for y in sorted(outer) for x in sorted(outer)]


def build(kind, package, source):
    size, mode = GAMES[kind]
    unit = min(76, 570 // size)
    width, height = size * unit + 46, size * unit + 128
    settings = {"size": size, "unit": unit, "marked": escapes(size, mode),
                "throne": None if mode == "dux" else size * size // 2}
    gwyddbwyll = kind == "gwyddbwyll"
    ard_ri = kind == "ard_ri"
    tablut = kind == "tablut"
    compact_tafl = kind in {"brandubh", "fidchell", "ard_ri", "tablut"}
    alea = kind == "alea_evangelii"
    custom = gwyddbwyll or compact_tafl or alea
    text = TEXT
    if custom:
        source_kind = "brandubh" if compact_tafl and not ard_ri else kind
        source = (PACKAGES / f"{source_kind}_ui.js").read_text(encoding="utf-8")
        text = {**{key: TEXT[key] for key in ("board_draw", "board_finished", "tafl_from", "tafl_to")},
                **(ALEA_TEXT if alea else BRANDUBH_TEXT if compact_tafl else GWYDDBWYLL_TEXT)}
        if ard_ri:
            text["board_waiting"] = GWYDDBWYLL_TEXT["board_waiting"]
        width, height = size * unit + 56, size * unit + (192 if ard_ri else 174)
    if mode in {"dux", "knights"}:
        settings["preset"] = mode
    selector = package["declarative_ui"]["strings"]
    retained = sorted(key for key in selector if key.startswith("server_") or key == "title")
    for i, loc in enumerate(LOCALES):
        prior = selector if loc == "en" else package["translations"][loc]["client_strings"]
        strings = {key: prior[key] for key in retained}
        strings.update({key: values[i] for key, values in text.items()})
        if loc == "en":
            english = strings
        else:
            package["translations"][loc]["client_strings"] = strings
            if not custom and mode not in {"dux", "knights"}:
                package["translations"][loc]["game_ui_rules"] = INSTRUCTIONS[i]
    if not custom and mode not in {"dux", "knights"}:
        package["ui_instructions"] = INSTRUCTIONS[0]
    if ard_ri or tablut:
        package["ui_instructions"] = CORNER_TAFL_INSTRUCTIONS[0]
        for loc, instructions in zip(LOCALES[1:], CORNER_TAFL_INSTRUCTIONS[1:]):
            package["translations"][loc]["game_ui_rules"] = instructions
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": compact_tafl or size >= 11,
                     **({"camera_enabled": True} if ard_ri else {})},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#332e32", "line_color": "#332e32"},
            {"id": "board", "kind": "grid", "x": 28 if custom else 22,
             "y": 105 if compact_tafl or alea else 109 if gwyddbwyll else 95, "width": size * unit, "height": size * unit,
             "rows": size, "columns": size, "color": "#d3ab80", "alternate_color": "#af805f",
             "line_color": "#845c4b"},
        ],
        "piece_types": {
            "attack": piece("circle", unit * 0.73, "#382f4a", "#e8d2be"),
            "guard": piece("circle", unit * 0.73, "#e1dac5", "#3d353f"),
            "king": piece("circle", unit * 0.83, "#f3c872", "#3d322d"),
            "escape": piece("rect", unit - 2, "#f5ce81"),
            "throne": piece("rect", unit - 2, "#8c6056", "#fbdeb1"),
            "focus": piece("rect", unit - 2, "#d5e5bd"),
            "hint": piece("circle", unit * 0.64, "#a3cab0"),
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 230, "turn_pause_ms": 0},
    }
    if custom:
        types = package["declarative_ui"]["piece_types"]
        types.update({
            "last": {**piece("rect", unit - 4, "#a9d8e680"), "border_color": "#244d64"},
            "ready": piece("circle", unit * 0.87, "#f5e4b2"),
            "focus": piece("circle", unit * 0.92, "#b4f1da"),
            "hint": {**piece("circle", unit * 0.27, "#124438"), "border_color": "#d8ffea"},
        })
    if compact_tafl or alea:
        types["captured"] = piece("circle", unit * 0.44, "#813e40", "#ffffff")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_tafl_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        build(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
