"""Rebuild the archived Dala and Morris family boards."""
import argparse
import base64
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = {"dala", "eleven_mens_morris", "lasker_morris", "shax"}
TEXT = {
    **{key: STRINGS[key] for key in ("board_turn", "board_wait", "board_wins", "board_draw", "board_finished")},
    "morris_from": ("Select the stone on {square}", "Seleccionar la ficha en {square}", "Choisir la pierre en {square}", "Stein auf {square} wählen", "Selecionar a peça em {square}", "选择 {square} 上的棋子", "{square} की गोटी चुनें", "اختر القطعة على {square}"),
    "morris_to": ("Move to {square}", "Mover a {square}", "Déplacer en {square}", "Nach {square} ziehen", "Mover para {square}", "移到 {square}", "{square} पर चलें", "انتقل إلى {square}"),
    "morris_place": ("Place on {square}", "Colocar en {square}", "Poser en {square}", "Auf {square} setzen", "Colocar em {square}", "落在 {square}", "{square} पर रखें", "ضعها على {square}"),
    "morris_take": ("Capture the stone on {square}", "Capturar la ficha en {square}", "Prendre la pierre en {square}", "Stein auf {square} schlagen", "Capturar a peça em {square}", "吃掉 {square} 的棋子", "{square} की गोटी पकड़ें", "خذ القطعة على {square}"),
    "morris_take_prompt": ("Choose a highlighted opposing stone to capture", "Elige una ficha rival resaltada para capturar", "Choisissez une pierre adverse en surbrillance", "Wähle einen markierten gegnerischen Stein", "Escolha uma peça rival destacada para capturar", "选择高亮的对方棋子吃掉", "पकड़ने के लिए चमकती विरोधी गोटी चुनें", "اختر قطعة خصم مميزة لأسرها"),
    "morris_move_prompt": ("Choose a highlighted destination", "Elige un destino resaltado", "Choisissez une destination en surbrillance", "Wähle ein markiertes Zielfeld", "Escolha um destino destacado", "选择高亮的目标格", "चमकता हुआ लक्ष्य चुनें", "اختر وجهة مميزة"),
    "morris_clear": ("Clear selection", "Borrar selección", "Effacer la sélection", "Auswahl aufheben", "Limpar seleção", "清除选择", "चयन हटाएँ", "امسح التحديد"),
    "morris_reserve": ("{name} · {n} in reserve", "{name} · {n} en reserva", "{name} · {n} en réserve", "{name} · {n} in Reserve", "{name} · {n} na reserva", "{name} · 备用 {n}", "{name} · भंडार में {n}", "{name} · {n} في الاحتياط"),
    "morris_free": ("Make a move that frees your opponent", "Haz un movimiento que libere a tu rival", "Jouez un coup qui libère votre adversaire", "Mache einen Zug, der deinen Gegner befreit", "Faça uma jogada que libere seu oponente", "走一步，让对手能移动", "ऐसी चाल चलें जिससे विरोधी चल सके", "العب نقلة تتيح لخصمك الحركة"),
}


def graph(kind):
    if kind == "dala":
        coordinates = [(x, y) for y in range(6) for x in range(6)]
        edges = [(i, i + 1) for i in range(36) if i % 6 != 5]
        edges.extend((i, i + 6) for i in range(30))
        return coordinates, edges

    coordinates = []
    edges = []
    for ring in range(3):
        far = 6 - ring
        coordinates.extend([(ring, ring), (3, ring), (far, ring), (far, 3),
                            (far, far), (3, far), (ring, far), (ring, 3)])
        edges.extend((8 * ring + i, 8 * ring + (i + 1) % 8) for i in range(8))
        if ring < 2:
            step = 1 if kind == "eleven_mens_morris" else 2
            edges.extend((8 * ring + i, 8 * (ring + 1) + i) for i in range(step - 1, 8, step))
    return coordinates, edges


ELEVEN_TEXT = {
    "morris_turn": ("Turn · {name}", "Turno · {name}", "Tour · {name}", "Am Zug · {name}", "Vez · {name}", "轮到 · {name}", "बारी · {name}", "الدور · {name}"),
    "morris_counts": ("{reserve} to place · {board} on board", "{reserve} por poner · {board} en juego", "{reserve} à poser · {board} en jeu", "{reserve} setzen · {board} im Spiel", "{reserve} por pôr · {board} no tabuleiro", "待放 {reserve} · 棋盘 {board}", "रखने को {reserve} · बोर्ड पर {board}", "للوضع {reserve} · على اللوحة {board}"),
    "morris_capture_phase": ("Mill formed · capture pending", "Molino formado · falta capturar", "Moulin formé · prise en attente", "Mühle gebildet · Schlag folgt", "Moinho feito · falta capturar", "已成三连 · 等待吃子", "मिल बनी · गोटी हटाना बाकी", "اكتمل صف · بانتظار الأسر"),
    "morris_capture_now": ("Mill! Capture a marked piece", "¡Molino! Captura una ficha marcada", "Moulin ! Prenez une pièce marquée", "Mühle! Schlage einen markierten Stein", "Moinho! Capture uma peça marcada", "三连！吃掉一枚标记的棋子", "मिल बनी! चिह्नित गोटी हटाएँ", "اكتمل صف! خذ قطعة معلّمة"),
    "morris_place_now": ("Place on a marked point", "Coloca en un punto marcado", "Posez sur un point marqué", "Setze auf einen markierten Punkt", "Coloque num ponto marcado", "在标记点落子", "चिह्नित बिंदु पर गोटी रखें", "ضع قطعة على نقطة معلّمة"),
    "morris_slide_now": ("Select a highlighted piece", "Elige una ficha resaltada", "Choisissez une pièce en surbrillance", "Wähle einen markierten Stein", "Escolha uma peça destacada", "选择高亮棋子", "हाइलाइट की गई गोटी चुनें", "اختر قطعة مميزة"),
    "morris_reduced": ("Opponent down to two pieces", "Al rival le quedan dos fichas", "Il reste deux pièces à l’adversaire", "Gegner hat nur noch zwei Steine", "O adversário ficou com duas peças", "对手只剩两枚棋子", "विरोधी की दो गोटियाँ बचीं", "بقيت للخصم قطعتان"),
    "morris_blocked": ("Opponent has no legal move", "El rival no tiene jugadas legales", "L’adversaire ne peut plus jouer", "Gegner kann nicht mehr ziehen", "O adversário ficou sem jogadas", "对手无合法着法", "विरोधी के पास कोई वैध चाल नहीं", "لا توجد نقلة قانونية للخصم"),
    "morris_limit": ("400-move limit reached", "Límite de 400 jugadas alcanzado", "Limite de 400 coups atteinte", "Limit von 400 Zügen erreicht", "Limite de 400 jogadas atingido", "已达 400 步上限", "400 चालों की सीमा पूरी हुई", "بُلِغ حد 400 نقلة"),
    "morris_removed": ("Captured at {point}", "Captura en {point}", "Prise en {point}", "Geschlagen auf {point}", "Captura em {point}", "在 {point} 吃子", "{point} पर गोटी हटाई", "أُسرت قطعة عند {point}"),
    "morris_placed": ("Placed at {point}", "Colocación en {point}", "Pose en {point}", "Gesetzt auf {point}", "Colocação em {point}", "在 {point} 落子", "{point} पर गोटी रखी", "وُضعت قطعة عند {point}"),
    "morris_slid": ("Slid from {from} to {to}", "Deslizamiento de {from} a {to}", "Déplacement de {from} à {to}", "Zug von {from} nach {to}", "Deslize de {from} para {to}", "从 {from} 移到 {to}", "{from} से {to} तक चली चाल", "نُقلت قطعة من {from} إلى {to}"),
}
ELEVEN_INSTRUCTIONS = (
    "White starts. Tap a marked empty point to place a piece. When your reserve is empty, select a highlighted piece, then tap a marked adjacent point to slide. If you form a mill, tap a marked opposing piece to capture it. Rings mark the last action. The board shows each player's reserve and piece count.",
    "Comienzan las blancas. Toca un punto vacío marcado para colocar una ficha. Sin fichas en reserva, elige una ficha resaltada y toca un punto vecino marcado para deslizarla. Si formas un molino, toca una ficha rival marcada para capturarla. Los aros señalan la última acción. El tablero muestra la reserva y las fichas en juego de cada jugador.",
    "Les blancs commencent. Touchez un point libre marqué pour poser une pièce. Quand votre réserve est vide, sélectionnez une pièce en surbrillance puis touchez un point adjacent marqué. Si vous formez un moulin, touchez une pièce adverse marquée pour la prendre. Les anneaux indiquent la dernière action. Le plateau affiche la réserve et les pièces en jeu de chacun.",
    "Weiß beginnt. Tippe zum Setzen auf einen markierten leeren Punkt. Ist dein Vorrat leer, wähle einen markierten Stein und tippe auf einen benachbarten markierten Punkt. Bei einer Mühle tippst du auf einen markierten gegnerischen Stein, um ihn zu schlagen. Ringe zeigen die letzte Aktion. Das Brett zeigt Vorrat und Steine im Spiel für beide Seiten.",
    "As brancas começam. Toque num ponto vazio marcado para colocar uma peça. Quando acabar a reserva, selecione uma peça destacada e toque num ponto adjacente marcado para a mover. Se fizer um moinho, toque numa peça adversária marcada para a capturar. Os anéis indicam a última ação. O tabuleiro mostra a reserva e as peças em jogo de cada jogador.",
    "白方先行。点击标记的空点落子。没有待放棋子后，先选择高亮的棋子，再点击相邻的标记点滑动。连成三枚后，点击标记的一枚对手棋子将其吃掉。圆环标出上一步。棋盘显示双方待放和在盘棋子数。",
    "सफ़ेद पहले चलता है। गोटी रखने के लिए चिह्नित खाली बिंदु पर टैप करें। भंडार खाली होने पर हाइलाइट की गई गोटी चुनें, फिर उसे सरकाने के लिए चिह्नित पड़ोसी बिंदु पर टैप करें। मिल बनने पर विरोधी की चिह्नित गोटी हटाएँ। घेरे पिछली चाल दिखाते हैं। बोर्ड दोनों खिलाड़ियों के भंडार और बोर्ड पर गोटियों की संख्या दिखाता है।",
    "يبدأ الأبيض. المس نقطة فارغة معلّمة لوضع قطعة. عندما ينفد احتياطك، اختر قطعة مميزة ثم المس نقطة مجاورة معلّمة لتحريكها. إذا أكملت صفًا من ثلاث قطع، المس قطعة خصم معلّمة لأسرها. تبيّن الحلقات آخر حركة. تعرض اللوحة عدد قطع كل لاعب في الاحتياط وعلى اللوحة.",
)


def eleven_presentation(package, points, links):
    mills = [[ring + k, ring + (k + 1) % 8, ring + (k + 2) % 8]
             for ring in (0, 8, 16) for k in (0, 2, 4, 6)]
    mills.extend([k, 8 + k, 16 + k] for k in range(8))
    width, height = 544, 740
    layout = {"points": points, "links": links, "mills": mills, "x": 0, "y": 145,
              "margin": 38, "unit": 78}
    ui = package["declarative_ui"]
    for i, locale in enumerate(LOCALES):
        if locale == "en":
            package["ui_instructions"] = ELEVEN_INSTRUCTIONS[i]
            words = ui["strings"]
        else:
            entry = package["translations"][locale]
            entry["game_ui_rules"] = ELEVEN_INSTRUCTIONS[i]
            words = entry["client_strings"]
        words.update({key: versions[i] for key, versions in ELEVEN_TEXT.items()})

    rings = {}
    for name, radius, color in (("destination", 19, "#ffdb83"), ("movable", 32, "#79ead4"),
                                ("capture", 32, "#ff9b86")):
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 74 74">'
               f'<circle cx="37" cy="37" r="{radius}" fill="none" stroke="{color}" stroke-width="5"/>'
               '</svg>')
        rings[name] = {"media_type": "image/svg+xml",
                       "uri": "data:image/svg+xml;base64," + base64.b64encode(svg.encode()).decode()}

    reducer = (PACKAGES / "eleven_mens_morris_ui.js").read_text(encoding="utf-8")
    ui.update(
        viewport={"width": width, "height": height, "camera_controls": True},
        assets=rings,
        boards=[
            {"id": "frame", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#172921", "line_color": "#172921"},
            {"id": "board", "kind": "free", "x": layout["x"], "y": layout["y"],
             "width": width, "height": width, "color": "#234135", "line_color": "#234135"},
        ],
        piece_types={
            "mark": piece("circle", 16, "#9bb4a2"),
            "first": {**piece("circle", 59, "#f6edda"), "border_color": "#a8997a"},
            "second": {**piece("circle", 59, "#171b19"), "border_color": "#cad4c8"},
            "swatch_white": piece("circle", 23, "#f6edda"),
            "swatch_black": {**piece("circle", 23, "#171b19"), "border_color": "#cad4c8"},
            "recent": {**piece("circle", 65, "#ffffff00"), "border_color": "#fff0a6"},
            "selected": {**piece("circle", 69, "#ffffff00"), "border_color": "#79ead4"},
            "removed": {**piece("circle", 56, "#ffffff00"), "border_color": "#ff9b86"},
        },
        ui_code=f"const BOARD = {json.dumps(layout)};\n"
                f"const WORDS = {json.dumps(ui['strings'], ensure_ascii=False)};\n\n" + reducer,
    )


def rebuild(kind, package, source):
    points, links = graph(kind)
    if kind == "eleven_mens_morris":
        eleven_presentation(package, points, links)
        return
    if kind == "shax":
        ui = package["declarative_ui"]
        surface = next(board for board in ui["boards"] if board["id"] == "board")
        layout = {"points": points, "links": links, "x": surface["x"], "y": surface["y"],
                  "margin": 36, "unit": 65}
        reducer = (PACKAGES / "shax_ui.js").read_text(encoding="utf-8")
        ui["ui_code"] = (f"const BOARD = {json.dumps(layout)};\n"
                         f"const WORDS = {json.dumps(ui['strings'], ensure_ascii=False)};\n\n"
                         + reducer)
        return

    grid = kind == "dala"
    board = {"points": points, "links": links, "grid": grid, "x": 54, "y": 111,
             "margin": 30 if grid else 25, "unit": 90 if grid else 76}
    english = package["declarative_ui"]["strings"]
    for index, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: versions[index] for key, versions in TEXT.items()})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": 661},
        "boards": [
            {"id": "frame", "kind": "free", "x": 0, "y": 0, "width": 620, "height": 661,
             "color": "#2f3037", "line_color": "#2f3037"},
            {"id": "board", "kind": "free", "x": board["x"], "y": board["y"], "width": 512, "height": 504,
             "color": "#493a35", "line_color": "#82705f"},
        ],
        "piece_types": {
            "mark": piece("circle", 14, "#a89078"),
            "first": piece("circle", 51, "#edcc90", "#49352b"),
            "second": piece("circle", 51, "#72aa9e", "#223e39"),
            "selected": {**piece("circle", 58, "#ffffff00"), "border_color": "#f5da8a"},
            "center": piece("circle", 31, "#806755"),
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(board)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=sorted(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_morris_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
