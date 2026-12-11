"""Rebuild the portable presentation for this batch of archived abstract games.

The checked-in packages hold the rules, examples, and translated metadata.
"""
import argparse
import json
from pathlib import Path

if __package__:
    from .reviewed_walkthrough import walkthrough_strings
else:
    from reviewed_walkthrough import walkthrough_strings

PACKAGES = Path(__file__).resolve().parents[1] / "games" / "declarative"
LOCALES = ("en", "es", "fr", "de", "pt", "zh", "hi", "ar")
# Columns, rows, cell size, background, board, first player, second player.
GAMES = {
    "achi": (3, 3, 116, "#283735", "#344b43", "#f4cd83", "#8fddcc"),
    "chomp": (7, 5, 68, "#392628", "#4b3335", "#af6740", "#e7bc8c"),
    "cram": (6, 6, 64, "#242c43", "#303d54", "#9fc3ff", "#ffba96"),
    "hexapawn": (3, 3, 116, "#233544", "#304753", "#ffdfaa", "#8ccdda"),
    "snort": (5, 5, 82, "#243047", "#303e59", "#a4ccff", "#ffb3a5"),
    "tic_tac_toe_4x4": (4, 4, 98, "#302542", "#493750", "#ffd5a2", "#a6e2d9"),
    "toads_and_frogs": (8, 1, 60, "#213b35", "#305346", "#bce08a", "#eec18c"),
    "treblecross": (5, 4, 86, "#332846", "#473859", "#f5d292", "#c8bbef"),
    "wythoff": (8, 12, 49, "#233d41", "#2c5050", "#f7d083", "#a9decb"),
}
STRINGS = {
    "board_turn": ("Your move", "Tu turno", "À vous de jouer", "Du bist am Zug", "Sua vez", "轮到你了", "आपकी बारी", "دورك"),
    "board_wait": ("Waiting for {name}", "Esperando a {name}", "En attente de {name}", "{name} ist am Zug", "Aguardando {name}", "等待 {name}", "{name} की प्रतीक्षा", "في انتظار {name}"),
    "board_wins": ("{name} wins", "Gana {name}", "{name} gagne", "{name} gewinnt", "{name} venceu", "{name} 获胜", "{name} की जीत", "فاز {name}"),
    "board_draw": ("Draw", "Empate", "Match nul", "Unentschieden", "Empate", "平局", "बराबरी", "تعادل"),
    "board_finished": ("Game over", "Partida terminada", "Partie terminée", "Spiel beendet", "Fim da partida", "游戏结束", "खेल समाप्त", "انتهت اللعبة"),
    "board_position": ("Play at position {n}", "Juega en la posición {n}", "Jouer en position {n}", "Auf Feld {n} spielen", "Jogar na posição {n}", "在位置 {n} 落子", "स्थान {n} पर खेलें", "العب في الموضع {n}"),
    "board_select": ("Select position {n}", "Selecciona la posición {n}", "Choisir la position {n}", "Feld {n} auswählen", "Selecionar a posição {n}", "选择位置 {n}", "स्थान {n} चुनें", "حدد الموضع {n}"),
    "board_poison": ("×  Poison square", "×  Casilla envenenada", "×  Case empoisonnée", "×  Giftfeld", "×  Casa envenenada", "×  毒块", "×  ज़हरीला खाना", "×  خانة مسمومة"),
}
INSTRUCTIONS = {
    "treblecross": ("Tap a highlighted cell to place a cross. Follow the connected strip as it folds around each row.",
                    "Toca una casilla resaltada para colocar una cruz. Sigue la línea que gira al final de cada fila.",
                    "Touchez une case en surbrillance pour poser une croix. Suivez la ligne qui tourne au bout de chaque rangée.",
                    "Tippe auf ein markiertes Feld, um ein Kreuz zu setzen. Folge der Linie, die am Ende jeder Reihe umkehrt.",
                    "Toque numa célula destacada para colocar uma cruz. Siga a linha que contorna cada fila.",
                    "点击高亮方格放置叉号。沿连接线查看每行末尾的转向。",
                    "क्रॉस रखने के लिए चमकते खाने पर टैप करें। हर पंक्ति के अंत में मुड़ती रेखा देखें।",
                    "اضغط على خانة مميزة لوضع علامة. اتبع الخط المتصل الذي ينعطف عند نهاية كل صف."),
}


def piece(shape, size, color, text_color="#231f27"):
    return {"shape": shape, "width": size, "height": size, "color": color,
            "font_size": round(size * 0.59), "text_color": text_color}


def build(kind, package, source):
    columns, rows, unit, background, board, first, second = GAMES[kind]
    width, height = max(460, columns * unit + 56), rows * unit + 161
    left, top = (width - (columns - 1) * unit) / 2, 91 + unit / 2
    config = dict(kind=kind, columns=columns, rows=rows, unit=unit, left=left,
                  top=top, height=height, line=second)
    translation_keys = {
        key for key in package["declarative_ui"]["strings"] if key.startswith("server_")
    } | {"title"}
    new_strings = {key: values for key, values in STRINGS.items()
                   if key != "board_poison"}
    localizations = {"en": package["declarative_ui"]["strings"]}
    localizations.update({k: v["client_strings"] for k, v in package["translations"].items()})
    for index, language in enumerate(LOCALES):
        table = {key: localizations[language][key] for key in sorted(translation_keys)}
        table.update({key: values[index] for key, values in new_strings.items()})
        localizations[language] = table
        if language != "en":
            package["translations"][language]["client_strings"] = table
            if kind in INSTRUCTIONS:
                package["translations"][language]["game_ui_rules"] = INSTRUCTIONS[kind][index]
    if kind in INSTRUCTIONS:
        package["ui_instructions"] = INSTRUCTIONS[kind][0]

    strings = localizations["en"]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "width": width, "height": height,
             "x": 0, "y": 0, "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "width": columns * unit + 16, "height": rows * unit + 16,
             "x": left - unit / 2 - 8, "y": top - unit / 2 - 8, "color": board, "line_color": board},
        ],
        "piece_types": {
            "empty": piece("rect", unit - 16, background),
            "recess": piece("rect", unit - 16, "#2d2023"),
            "first": piece("circle", unit - 16, first),
            "second": piece("circle", unit - 16, second),
            "socket": piece("circle", 13, second),
            "poison": piece("rect", unit - 16, "#803f55", "#fff0db"),
            "legal": piece("rect", unit - 7, "#a0b99e"),
            "selected": piece("rect", unit - 7, "#fff1ad"),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(config)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }


CRAM_STRINGS = {
    "seat": ("Player {n}", "Jugador {n}", "Joueur {n}", "Spieler {n}", "Jogador {n}", "玩家 {n}", "खिलाड़ी {n}", "اللاعب {n}"),
    "board_wait": ("{name} to play", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug", "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "start_pair": ("Choose a marked square", "Elige una casilla marcada", "Choisissez une case marquée", "Wähle ein markiertes Feld", "Escolha uma casa marcada", "选择一个有标记的方格", "निशान वाला खाना चुनें", "اختر مربعًا عليه علامة"),
    "finish_pair": ("Choose a marked neighbor", "Elige una casilla vecina marcada", "Choisissez une case voisine marquée", "Wähle ein markiertes Nachbarfeld", "Escolha uma casa vizinha marcada", "选择相邻的标记方格", "बगल का निशान वाला खाना चुनें", "اختر مربعًا مجاورًا عليه علامة"),
    "goal": ("Place the last domino to win", "Gana quien pone la última ficha", "Posez le dernier domino pour gagner", "Der letzte Domino gewinnt", "Vence quem coloca o último dominó", "放下最后一块骨牌即获胜", "आखिरी डोमिनो रखने वाला जीतता है", "يفوز من يضع آخر قطعة دومينو"),
    "no_pair": ("No empty pair remains", "No queda ningún par vacío", "Plus de paire de cases libres", "Kein freies Feldpaar mehr", "Não há mais pares livres", "没有相邻的空格可用", "खाली खानों की कोई जोड़ी नहीं बची", "لا يوجد زوج من المربعات الفارغة"),
    "last_pair": ("Last domino  {a}–{b}", "Última ficha  {a}–{b}", "Dernier domino  {a}–{b}", "Letzter Domino  {a}–{b}", "Último dominó  {a}–{b}", "上一块骨牌  {a}–{b}", "आखिरी डोमिनो  {a}–{b}", "آخر قطعة دومينو  {a}–{b}"),
    "start_at": ("Start domino at {cell}", "Empezar ficha en {cell}", "Commencer le domino en {cell}", "Domino bei {cell} beginnen", "Começar dominó em {cell}", "从 {cell} 开始放骨牌", "{cell} से डोमिनो शुरू करें", "ابدأ قطعة الدومينو عند {cell}"),
    "place_at": ("Complete domino at {cell}", "Completar ficha en {cell}", "Terminer le domino en {cell}", "Domino bei {cell} vervollständigen", "Completar dominó em {cell}", "在 {cell} 完成摆放", "{cell} पर डोमिनो पूरा करें", "أكمل وضع الدومينو عند {cell}"),
    "clear_selection": ("Clear selected square {cell}", "Deseleccionar {cell}", "Désélectionner {cell}", "Auswahl von {cell} aufheben", "Desmarcar {cell}", "取消选择 {cell}", "{cell} का चयन हटाएँ", "ألغ تحديد المربع {cell}"),
}

CRAM_INSTRUCTIONS = (
    "Choose a marked empty square, then a marked neighbor to place a domino. Tap the selected square again to clear it.",
    "Elige una casilla vacía marcada y luego una vecina marcada para colocar una ficha. Toca otra vez la casilla seleccionada para desmarcarla.",
    "Choisissez une case libre marquée, puis une case voisine marquée pour poser un domino. Touchez de nouveau la case choisie pour la désélectionner.",
    "Wähle ein markiertes freies Feld und dann ein markiertes Nachbarfeld, um einen Domino zu legen. Tippe erneut auf das ausgewählte Feld, um die Auswahl aufzuheben.",
    "Escolha uma casa vazia marcada e depois uma vizinha marcada para colocar um dominó. Toque de novo na casa selecionada para desmarcá-la.",
    "先选择一个有标记的空格，再选择一个有标记的相邻方格来放置骨牌。再次点击已选方格可取消选择。",
    "डोमिनो रखने के लिए पहले निशान वाला खाली खाना, फिर बगल का निशान वाला खाना चुनें। चयन हटाने के लिए चुने हुए खाने पर फिर से टैप करें।",
    "اختر مربعًا فارغًا عليه علامة ثم مربعًا مجاورًا عليه علامة لوضع الدومينو. اضغط مجددًا على المربع المحدد لإلغاء تحديده.",
)


def build_cram(package):
    preserved = ("title", "server_legal", "server_over", "server_turn")
    additions = {**CRAM_STRINGS, **{key: STRINGS[key] for key in ("board_wins", "board_finished")}}
    strings = {}
    for index, locale in enumerate(LOCALES):
        translation = package["translations"].get(locale)
        old = translation["client_strings"] if translation else package["declarative_ui"]["strings"]
        words = {key: old[key] for key in preserved}
        words.update({key: options[index] for key, options in additions.items()})
        if translation:
            translation.update(client_strings=words, game_ui_rules=CRAM_INSTRUCTIONS[index])
        else:
            strings = words
    package["ui_instructions"] = CRAM_INSTRUCTIONS[0]
    background, grid, first, second = GAMES["cram"][3:]
    width, height = 420, 522
    pieces = {
        "square": piece("rect", 59, "#3b4961"),
        "available": piece("rect", 59, "#3c5a5b"),
        "selected": piece("rect", 59, "#f8d17f"),
        "destination": piece("rect", 59, "#9be5bf"),
        "start_dot": piece("circle", 12, "#d6f6e9"),
        "destination_dot": piece("circle", 12, "#18352f"),
    }
    for owner, color in enumerate((first, second), 1):
        pieces[f"p{owner}_cell"] = piece("rect", 54, color) | {"font_size": 24}
        pieces[f"p{owner}_h"] = pieces[f"p{owner}_cell"] | {"width": 118}
        pieces[f"p{owner}_v"] = pieces[f"p{owner}_cell"] | {"height": 118}
    rim = piece("rect", 60, "#fff4ce")
    pieces.update(rim_h=rim | {"width": 124}, rim_v=rim | {"height": 124})
    source = (PACKAGES / "cram_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "x": 0, "y": 0,
             "width": width, "height": height, "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "x": 16, "y": 90,
             "width": 388, "height": 388, "color": grid, "line_color": grid},
        ],
        "piece_types": pieces,
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }


ACHI_STRINGS = {
    "player": ("Player {n}", "Jugador {n}", "Joueur {n}", "Spieler {n}", "Jogador {n}", "玩家 {n}", "खिलाड़ी {n}", "اللاعب {n}"),
    "goal": ("Make three in a row", "Forma una fila de tres", "Alignez trois pions", "Bilde eine Dreierreihe", "Faça três em linha", "连成三子", "एक कतार में तीन गोटियाँ लगाएँ", "كوّن صفًا من ثلاث قطع"),
    "board_wait": ("{name} to play", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug", "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "place_hint": ("Place on a highlighted point.", "Coloca en un punto resaltado.", "Posez sur un point marqué.", "Setze auf einen markierten Punkt.", "Coloque num ponto destacado.", "在高亮点上落子。", "चमकते बिंदु पर गोटी रखें।", "ضع قطعة على نقطة مميزة."),
    "slide_hint": ("Select or drag a highlighted piece.", "Elige o arrastra una ficha marcada.", "Touchez ou glissez un pion marqué.", "Wähle oder ziehe einen markierten Stein.", "Toque ou arraste uma peça destacada.", "选择或拖动高亮棋子。", "चमकती गोटी चुनें या खींचें।", "حدد قطعة مميزة أو اسحبها."),
    "land_hint": ("Tap the highlighted empty point.", "Toca el punto vacío marcado.", "Touchez le point vide marqué.", "Tippe auf den markierten freien Punkt.", "Toque no ponto vazio destacado.", "点击高亮空位。", "चमकते खाली बिंदु पर टैप करें।", "اضغط على النقطة الفارغة المميزة."),
    "placing": ("Placing pieces", "Colocación de fichas", "Pose des pions", "Setzphase", "Colocação de peças", "落子阶段", "गोटियाँ रखने का चरण", "مرحلة وضع القطع"),
    "sliding": ("Sliding along lines", "Deslizamiento por líneas", "Déplacement le long des lignes", "Zugphase entlang der Linien", "Deslize pelas linhas", "沿线移动阶段", "रेखाओं पर चलने का चरण", "مرحلة التحريك على الخطوط"),
    "reserve": ("Pieces to place   ● {a}   ◆ {b}", "Fichas por colocar   ● {a}   ◆ {b}", "Pions à poser   ● {a}   ◆ {b}", "Vorrat   ● {a}   ◆ {b}", "Peças por colocar   ● {a}   ◆ {b}", "剩余待落子   ● {a}   ◆ {b}", "रखने के लिए शेष   ● {a}   ◆ {b}", "القطع المتبقية للوضع   ● {a}   ◆ {b}"),
    "slides_left": ("Slides until draw: {n}", "Jugadas hasta el empate: {n}", "Coups avant le nul : {n}", "Züge bis zum Remis: {n}", "Jogadas até ao empate: {n}", "距和棋还剩 {n} 步", "बराबरी तक शेष चालें: {n}", "النقلات المتبقية حتى التعادل: {n}"),
    "winning_line": ("Three in a row", "Tres en raya", "Trois pions alignés", "Drei in einer Reihe", "Três em linha", "三子连线", "एक कतार में तीन गोटियाँ", "ثلاث قطع في صف"),
    "blocked": ("The other player had no legal slide.", "El rival no podía mover.", "L’adversaire ne pouvait plus jouer.", "Die Gegenseite konnte nicht ziehen.", "O adversário ficou sem jogadas.", "另一方无棋可走。", "दूसरे खिलाड़ी के पास कोई वैध चाल नहीं थी।", "لم تكن لدى الخصم نقلة قانونية."),
    "draw_limit": ("40 slides without a winner", "40 jugadas sin ganador", "40 déplacements sans victoire", "40 Züge ohne Sieger", "40 jogadas sem vencedor", "移动 40 步未分胜负", "40 चालों में कोई विजेता नहीं", "40 نقلة بلا فائز"),
    "history": ("Match history", "Historial de la partida", "Historique de la partie", "Partieverlauf", "Histórico da partida", "对局记录", "मैच का इतिहास", "سجل المباراة"),
    "stone_at": ("{name}, point {n}", "{name}, punto {n}", "{name}, point {n}", "{name}, Punkt {n}", "{name}, ponto {n}", "{name}，点 {n}", "{name}, बिंदु {n}", "{name}، النقطة {n}"),
    "land_at": ("Slide to point {n}", "Desliza al punto {n}", "Glisser au point {n}", "Zu Punkt {n} ziehen", "Deslizar para o ponto {n}", "移到点 {n}", "बिंदु {n} पर चलें", "حرّك إلى النقطة {n}"),
}


def build_achi(package):
    strings = package["declarative_ui"]["strings"]
    for index, locale in enumerate(LOCALES):
        table = strings if locale == "en" else package["translations"][locale]["client_strings"]
        table.update({key: values[index] for key, values in ACHI_STRINGS.items()})
    width, height = 360, 433
    background, panel = "#283735", "#344b43"
    source = (PACKAGES / "achi_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "x": 12, "y": 83, "width": 336, "height": 306,
             "color": panel, "line_color": panel},
        ],
        "piece_types": {
            "first": piece("circle", 70, "#f4cd83"),
            "second": piece("circle", 70, "#8fddcc"),
            "socket": piece("circle", 14, "#a2b5a6"),
            "source": piece("circle", 83, "#e6f0e7"),
            "selected": piece("rect", 83, "#fff1ad"),
            "landing": piece("circle", 35, "#fff1ad"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }


TOADS_STRINGS = {
    "toads": ("Toads", "Sapos", "Crapauds", "Kröten", "Sapos", "蟾蜍", "टोड", "العلاجم"),
    "frogs": ("Frogs", "Ranas", "Grenouilles", "Frösche", "Rãs", "青蛙", "मेंढक", "الضفادع"),
    "select_hint": ("Choose a ringed piece.", "Elige una ficha con anillo.", "Choisissez un pion entouré.", "Wähle eine umrandete Figur.", "Escolha uma peça com anel.", "选择带圈的棋子。", "घेरे वाली गोटी चुनें।", "اختر قطعة محاطة بحلقة."),
    "select_piece": ("Select {side}, cell {n}", "Selecciona {side}, casilla {n}", "Choisir {side}, case {n}", "{side}, Feld {n}, auswählen", "Selecione {side}, casa {n}", "选择第 {n} 格的{side}", "{side}, खाना {n}, चुनें", "حدد قطعة {side} في الخانة {n}"),
    "piece_at": ("{side}, cell {n}", "{side}, casilla {n}", "{side}, case {n}", "{side}, Feld {n}", "{side}, casa {n}", "第 {n} 格，{side}", "{side}, खाना {n}", "{side}، الخانة {n}"),
    "step": ("Step to cell {n}", "Avanza a la casilla {n}", "Avancer en case {n}", "Auf Feld {n} ziehen", "Avance para a casa {n}", "走到第 {n} 格", "खाना {n} पर चलें", "تقدّم إلى الخانة {n}"),
    "hop": ("Hop to cell {n}", "Salta a la casilla {n}", "Sauter en case {n}", "Auf Feld {n} springen", "Salte para a casa {n}", "跳到第 {n} 格", "खाना {n} पर कूदें", "اقفز إلى الخانة {n}"),
    "blocked": ("{side} have no move.", "{side} no pueden mover.", "{side} ne peuvent plus jouer.", "{side} können nicht ziehen.", "{side} não podem jogar.", "{side}无棋可走。", "{side} की कोई चाल नहीं बची।", "لا توجد نقلة لفريق {side}."),
    "history": ("Match history", "Historial de la partida", "Historique de la partie", "Spielverlauf", "Histórico da partida", "对局记录", "मैच का इतिहास", "سجل المباراة"),
    "last_move": ("Last move  {from} → {to}", "Última jugada  {from} → {to}", "Dernier coup  {from} → {to}", "Letzter Zug  {from} → {to}", "Última jogada  {from} → {to}", "上一步  {from} → {to}", "पिछली चाल  {from} → {to}", "آخر نقلة  {from} ← {to}"),
}
TOADS_INSTRUCTIONS = (
    "Tap a ringed piece, then the marked landing cell, or drag the piece there.",
    "Toca una ficha con anillo y luego la casilla marcada, o arrastra la ficha hasta ella.",
    "Touchez un pion entouré puis la case marquée, ou faites glisser le pion jusque-là.",
    "Tippe auf eine umrandete Figur und dann auf das markierte Zielfeld, oder ziehe sie dorthin.",
    "Toque numa peça com anel e depois na casa marcada, ou arraste a peça até ela.",
    "点击带圈的棋子，再点击标出的落点，也可以直接拖动棋子到落点。",
    "घेरे वाली गोटी पर टैप करें, फिर चिह्नित खाने पर टैप करें या गोटी को वहाँ खींचें।",
    "اضغط على قطعة محاطة بحلقة ثم على خانة الوصول المميزة، أو اسحب القطعة إليها.",
)


def build_hexapawn(package):
    strings = {
        key: text for key, text in package["declarative_ui"]["strings"].items()
        if key.startswith("server_") or key in {"board_turn", "board_wins", "board_finished"}
    }
    strings.update(
        red="Red", blue="Blue", move_turn="{name} to move",
        pick_pawn="Choose a marked pawn", pick_square="Choose a marked square",
        won_far_row="A pawn reached the far row",
        won_blocked="The opponent has no legal move",
        won_capture="All opposing pawns captured",
        pawn_at="{side} pawn at {cell}", select_pawn="Select pawn at {cell}",
        clear_pawn="Deselect pawn at {cell}", capture_at="Capture at {cell}",
        advance_at="Advance to {cell}", last_capture="Capture  {from} → {to}",
        last_step="Advance  {from} → {to}",
    )
    package["ui_instructions"] = (
        "Red moves first. Choose a marked pawn, then a marked square. "
        "A dot marks an advance and a ring marks a capture. Tap the pawn again to deselect it."
    )
    locales = json.loads((PACKAGES / "locales" / "hexapawn.json").read_text())
    for locale, translated in locales.items():
        bundle = package["translations"][locale]
        bundle["game_ui_rules"] = translated["instructions"]
        bundle["client_strings"] = {
            key: translated[key] if key in translated else bundle["client_strings"][key]
            for key in strings
        }

    width, height = 360, 426
    background = "#192b38"
    source = (PACKAGES / "hexapawn_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": background, "line_color": background},
        ],
        "piece_types": {
            "light_square": piece("rect", 90, "#3c5564"),
            "dark_square": piece("rect", 90, "#263e4d"),
            "recent": {**piece("rect", 87, "#00000000"), "border_color": "#d8b8f2"},
            "red_pawn": piece("circle", 55, "#ffab9e"),
            "blue_pawn": piece("circle", 55, "#9ddcff"),
            "source": piece("circle", 64, "#f5f1de"),
            "selected": piece("circle", 71, "#ffde83"),
            "landing": piece("circle", 24, "#ffde83"),
            "capture": {**piece("circle", 69, "#00000000"), "border_color": "#ffde83"},
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }

    feedback = "\n" + (PACKAGES / "hexapawn_move_feedback.js").read_text()
    if not package["server_code"].endswith(feedback):
        package["server_code"] = package["server_code"].rstrip() + "\n" + feedback
    tests = package["unit_tests"]
    move_schema = {
        "type": "object", "additionalProperties": False,
        "required": ["from", "to", "capture"],
        "properties": {
            "from": {"type": "integer", "minimum": 0, "maximum": 8},
            "to": {"type": "integer", "minimum": 0, "maximum": 8},
            "capture": {"type": "boolean"},
        },
    }
    for key in ("state_schema", "view_schema"):
        tests[key]["properties"]["last_move"] = move_schema
    for case in tests["cases"]:
        move = case["move"]
        last_move = {
            "from": move["a"], "to": move["b"],
            "capture": case["state"]["board"][move["b"]] != 0,
        }
        for key in ("expected_state", "expected_view_of_mover", "expected_view_of_other"):
            case[key]["last_move"] = last_move


def build_toads_and_frogs(package):
    strings = package["declarative_ui"]["strings"]
    for index, locale in enumerate(LOCALES):
        if locale == "en":
            table = strings
            package["ui_instructions"] = TOADS_INSTRUCTIONS[index]
        else:
            translation = package["translations"][locale]
            table = translation["client_strings"]
            translation["game_ui_rules"] = TOADS_INSTRUCTIONS[index]
        for key in ("board_draw", "board_position", "board_select"):
            table.pop(key, None)
        table.update({key: values[index] for key, values in TOADS_STRINGS.items()})

    width, height = 392, 201
    background = "#213b35"
    source = (PACKAGES / "toads_and_frogs_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": background, "line_color": background},
        ],
        "piece_types": {
            "cell": {**piece("rect", 42, "#305346"), "border_color": "#829f8b"},
            "recent": {**piece("rect", 42, "#00000000"), "border_color": "#c7adf2"},
            "toad": {**piece("circle", 36, "#eec18c"), "action_outline": "ellipse"},
            "frog": {**piece("circle", 36, "#bce08a"), "action_outline": "ellipse"},
            "source": piece("circle", 42, "#fcf2df"),
            "selected": piece("rect", 42, "#ffdc83"),
            "landing": piece("circle", 21, "#ffdc83"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }


GRAPH_GAMES = {
    "aadu_puli_attam": (12, 6, 43, "#392841", "#544057", "#ebc1a0", "#b4d7b2"),
    "bagh_chal": (5, 5, 82, "#342d44", "#4b3f58", "#f0cc99", "#cbd6e4"),
    "breakthrough": (8, 8, 62, "#263944", "#39505b", "#f5ce93", "#afd6e6"),
    "dawsons_chess": (8, 3, 62, "#422d39", "#543e4d", "#f4bbae", "#b5cce8"),
    "gonu": (3, 3, 116, "#313c34", "#414e3e", "#e6cb90", "#b9ded0"),
    "lines_of_action": (8, 8, 62, "#33364b", "#494d60", "#f2d3aa", "#b6dfda"),
    "adugo": (5, 7, 78, "#382d25", "#503c2c", "#ffd58d", "#c6d9b0"),
    "col": (5, 5, 82, "#223a41", "#304f56", "#a9d2fa", "#f7bc93"),
    "felli": (5, 5, 86, "#3a2d32", "#543c40", "#faddb0", "#bad6d7"),
    "hare_and_hounds": (5, 3, 86, "#284135", "#3a5745", "#ead3a5", "#c8e592"),
    "hasami_shogi": (9, 9, 54, "#352924", "#554134", "#ffce88", "#e2e6d6"),
    "nine_holes": (3, 3, 118, "#39334a", "#4e435d", "#e2cbff", "#e2d09a"),
    "petteia": (8, 8, 59, "#34303b", "#49444e", "#ffdaa3", "#c0d7e8"),
    "picaria": (3, 3, 118, "#49362c", "#654b36", "#88d4d0", "#f7d8a4"),
    "pong_hau_ki": (3, 3, 116, "#333e32", "#4c5c43", "#e8d3a2", "#b6e2cd"),
    "teeko": (5, 5, 82, "#382b43", "#513e57", "#e9c4e6", "#cde7a7"),
    "tsoro_yematatu": (5, 3, 92, "#3d293a", "#563d50", "#f7d499", "#abcfee"),
    "ultimate_tic_tac_toe": (10, 10, 51, "#2c3649", "#3a4861", "#e9d49a", "#a6dced"),
}
GRAPH_STRINGS = {
    "board_reserve": ("In reserve  ● {a}   ◆ {b}", "En reserva  ● {a}   ◆ {b}", "En réserve  ● {a}   ◆ {b}", "Vorrat  ● {a}   ◆ {b}", "Na reserva  ● {a}   ◆ {b}", "备用棋子  ● {a}   ◆ {b}", "आरक्षित गोटियाँ  ● {a}   ◆ {b}", "في الاحتياط  ● {a}   ◆ {b}"),
    "board_sideways": ("Sideways hound moves: {n}/10", "Movimientos laterales: {n}/10", "Déplacements latéraux : {n}/10", "Seitwärtszüge der Hunde: {n}/10", "Movimentos laterais: {n}/10", "猎犬横移次数：{n}/10", "कुत्तों की बगल की चालें: {n}/10", "حركات الكلاب الجانبية: {n}/10"),
}
GRAPH_MOVE_INSTRUCTIONS = (
    "Tap one of your pieces, then tap a highlighted destination.",
    "Toca una de tus fichas y luego un destino resaltado.",
    "Touchez un de vos pions, puis une destination en surbrillance.",
    "Tippe auf eine deiner Figuren und dann auf ein markiertes Zielfeld.",
    "Toque numa das suas peças e depois num destino destacado.",
    "点击自己的一枚棋子，再点击高亮的目的地。",
    "अपनी एक गोटी पर टैप करें, फिर चमकते गंतव्य पर टैप करें।",
    "اضغط على إحدى قطعك ثم على وجهة مميزة.",
)
GRAPH_ALIGN_INSTRUCTIONS = (
    "Tap a highlighted point to place a piece. To move one, tap the piece and then a highlighted destination.",
    "Toca un punto resaltado para colocar una ficha. Para moverla, toca la ficha y luego un destino resaltado.",
    "Touchez un point en surbrillance pour poser un pion. Pour le déplacer, touchez-le puis choisissez une destination en surbrillance.",
    "Tippe auf einen markierten Punkt, um eine Figur zu setzen. Zum Ziehen tippe auf die Figur und dann auf ein markiertes Ziel.",
    "Toque num ponto destacado para colocar uma peça. Para movê-la, toque na peça e depois num destino destacado.",
    "点击高亮点放置棋子。移动时先点击棋子，再点击高亮的目的地。",
    "गोटी रखने के लिए चमकते बिंदु पर टैप करें। गोटी चलाने के लिए पहले गोटी, फिर चमकते गंतव्य पर टैप करें।",
    "اضغط على نقطة مميزة لوضع قطعة. لتحريكها اضغط على القطعة ثم على وجهة مميزة.",
)

GRAPH_CHAIN_INSTRUCTIONS = (
    "Select a piece and tap a highlighted point. After a capture, use Stop capturing if you want to end the turn.",
    "Selecciona una ficha y toca un punto resaltado. Tras una captura, usa Terminar captura para acabar el turno.",
    "Choisissez un pion et touchez un point en surbrillance. Après une prise, utilisez Arrêter la capture pour terminer le tour.",
    "Wähle eine Figur und tippe auf einen markierten Punkt. Nach einem Schlag kannst du den Zug mit Schlagen beenden abschließen.",
    "Selecione uma peça e toque num ponto destacado. Após uma captura, use Parar de capturar para terminar a vez.",
    "选择棋子并点击高亮点。吃子后如要结束本回合，请选择停止吃子。",
    "गोटी चुनकर चमकते बिंदु पर टैप करें। पकड़ने के बाद बारी खत्म करने के लिए पकड़ना बंद करें चुनें।",
    "حدد قطعة واضغط على نقطة مميزة. بعد الأسر، استخدم إيقاف الأسر لإنهاء الدور.",
)
GRAPH_ULTIMATE_INSTRUCTIONS = (
    "Tap an empty cell in the highlighted board. When any board is open to you, tap a highlighted cell in any of them.",
    "Toca una casilla libre del tablero resaltado. Si puedes elegir tablero, toca una casilla resaltada de cualquiera de ellos.",
    "Touchez une case libre du plateau en surbrillance. Si vous pouvez choisir le plateau, touchez n’importe quelle case en surbrillance.",
    "Tippe auf ein freies Feld im markierten Teilbrett. Bei freier Wahl tippe auf ein markiertes Feld in einem beliebigen offenen Teilbrett.",
    "Toque numa casa livre no tabuleiro destacado. Quando puder escolher o tabuleiro, toque numa casa destacada de qualquer um deles.",
    "点击高亮小棋盘中的空格。如果可以自由选择棋盘，请点击任一高亮空格。",
    "चमकते छोटे बोर्ड के खाली खाने पर टैप करें। बोर्ड चुनने की छूट हो तो किसी भी चमकते खाने पर टैप करें।",
    "اضغط على خانة فارغة في اللوحة المميزة. عندما يمكنك اختيار اللوحة، اضغط على أي خانة مميزة.",
)


def grid_positions(columns, rows, *, flip=False):
    return [(x, rows - 1 - y if flip else y) for y in range(rows) for x in range(columns)]


def joined(lines):
    return sorted({tuple(sorted((a, b))) for line in lines for a, b in zip(line, line[1:])})


def alquerque_edges(columns, rows):
    for y in range(rows):
        for x in range(columns):
            i = y * columns + x
            steps = [(0, 1), (1, 0)]
            if (x + y) % 2 == 0:
                steps.extend(((-1, 1), (1, 1)))
            for dx, dy in steps:
                if 0 <= x + dx < columns and y + dy < rows:
                    yield (i, (y + dy) * columns + x + dx)


def graph_geometry(kind, package, columns, rows):
    if kind in {"col", "nine_holes", "pong_hau_ki", "teeko", "tsoro_yematatu"}:
        line = package["server_code"].splitlines()[0]
        cfg = json.loads(line.removeprefix("const CFG=").removesuffix(";"))
        positions = cfg.get("positions", grid_positions(columns, rows))
        edges = joined(cfg["lines"]) if kind == "nine_holes" else cfg["edges"]
        return positions, edges if kind not in {"col", "teeko"} else []
    if kind == "picaria":
        lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7],
                 [2, 5, 8], [0, 4, 8], [2, 4, 6]]
        return grid_positions(3, 3), joined(lines)
    if kind == "hare_and_hounds":
        positions = [(0, 1), *[(x, y) for x in (1, 2, 3) for y in range(3)], (4, 1)]
        lines = [[0, 1, 4, 7, 10], [0, 2, 5, 8, 10], [0, 3, 6, 9, 10],
                 [1, 2, 3], [4, 5, 6], [7, 8, 9], [1, 5, 9], [3, 5, 7]]
        return positions, joined(lines)
    if kind == "felli":
        positions = [(0, 0), (2, 0), (4, 0), (1, 1), (2, 1), (3, 1), (2, 2),
                     (1, 3), (2, 3), (3, 3), (0, 4), (2, 4), (4, 4)]
        lines = [[0, 1, 2], [3, 4, 5], [7, 8, 9], [10, 11, 12], [0, 3, 6],
                 [2, 5, 6], [6, 7, 10], [6, 9, 12], [1, 4, 6, 8, 11]]
        return positions, joined(lines)
    if kind == "adugo":
        positions = grid_positions(5, 5) + [(1, 5), (2, 5), (3, 5), (0, 6), (2, 6), (4, 6)]
        edges = list(alquerque_edges(5, 5))
        edges.extend(joined([[22, 25, 28], [22, 26, 29], [22, 27, 30],
                             [25, 26, 27], [28, 29, 30]]))
        return positions, edges
    if kind == "ultimate_tic_tac_toe":
        offsets = (0, 3.5, 7)
        return [(gx + x, gy + y) for gy in offsets for gx in offsets
                for y in range(3) for x in range(3)], []
    if kind == "bagh_chal":
        return grid_positions(5, 5), list(alquerque_edges(5, 5))
    if kind == "gonu":
        positions = [(0, 0), (2, 0), (1, 1), (0, 2), (2, 2)]
        return positions, joined([[0, 1], [0, 3], [3, 4], [0, 2, 4], [1, 2, 3]])
    if kind == "aadu_puli_attam":
        # A fan joins the apex to the bottom row across three wider crossbars.
        xs = [[170], [10, 122, 153, 187, 218, 330], [10, 90, 142, 198, 250, 330],
              [10, 58, 131, 209, 282, 330], [10, 114, 226, 330]]
        ys = [10, 94, 150, 206, 290]
        positions = [((x - 10) / 31 + 0.34, (y - 10) / 56) for row, y in zip(xs, ys) for x in row]
        lines = [[0, 2, 8, 14, 19], [0, 3, 9, 15, 20], [0, 4, 10, 16, 21], [0, 5, 11, 17, 22],
                 [1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12], [13, 14, 15, 16, 17, 18],
                 [19, 20, 21, 22], [1, 7, 13], [6, 12, 18]]
        return positions, joined(lines)
    return grid_positions(columns, rows, flip=kind in {"hasami_shogi", "petteia"}), []


def build_graph(kind, package, source):
    columns, rows, unit, background, board, first, second = GRAPH_GAMES[kind]
    positions, edges = graph_geometry(kind, package, columns, rows)
    marks = {"aadu_puli_attam": ["", "▲", "●"], "bagh_chal": ["", "▲", "●"],
             "breakthrough": ["", "♟", "♟"], "dawsons_chess": ["", "♟", "♟"],
             "adugo": ["", "◆", "●"], "hare_and_hounds": ["", "●", "○"],
             "ultimate_tic_tac_toe": ["", "×", "○"]}.get(kind, ["", "●", "◆"])
    width, height = max(460, columns * unit + 56), rows * unit + 151
    left, top = (width - (columns - 1) * unit) / 2, 87 + unit / 2
    active_strings = {"title"} | {k for k in package["declarative_ui"]["strings"] if k.startswith("server_")}
    active_strings.update({
        "adugo": {"stop_button", "dogs_captured"},
        "felli": {"stop_button", "pass_button"},
        "ultimate_tic_tac_toe": {"forced_hint", "free_hint"},
    }.get(kind, ()))
    extra = {k: v for k, v in STRINGS.items() if k != "board_poison"}
    if kind == "hare_and_hounds":
        extra["board_sideways"] = GRAPH_STRINGS["board_sideways"]
    if kind in {"nine_holes", "picaria", "teeko", "tsoro_yematatu"}:
        extra["board_reserve"] = GRAPH_STRINGS["board_reserve"]
        instructions = GRAPH_ALIGN_INSTRUCTIONS
    elif kind in {"aadu_puli_attam", "bagh_chal"}:
        instructions = GRAPH_ALIGN_INSTRUCTIONS
    elif kind in {"breakthrough", "dawsons_chess", "gonu", "hare_and_hounds", "hasami_shogi",
                  "lines_of_action", "petteia", "pong_hau_ki"}:
        instructions = GRAPH_MOVE_INSTRUCTIONS
    else:
        instructions = {"adugo": GRAPH_CHAIN_INSTRUCTIONS,
                        "felli": GRAPH_CHAIN_INSTRUCTIONS,
                        "ultimate_tic_tac_toe": GRAPH_ULTIMATE_INSTRUCTIONS}[kind]
    locales = {"en": package["declarative_ui"]["strings"]}
    locales.update({k: v["client_strings"] for k, v in package["translations"].items()})
    for i, language in enumerate(LOCALES):
        strings = {k: locales[language][k] for k in sorted(active_strings)}
        strings.update({k: values[i] for k, values in extra.items()})
        locales[language] = strings
        if language != "en":
            translation = package["translations"][language]
            translation["client_strings"] = strings
            if instructions:
                translation["game_ui_rules"] = instructions[i]
    if instructions:
        package["ui_instructions"] = instructions[0]

    config = dict(kind=kind, columns=columns, positions=positions, edges=edges, unit=unit, left=left,
                  top=top, height=height, line=second, graph=bool(edges), marks=marks)
    strings = locales["en"]
    types = {
        "empty": piece("rect", unit - 9, background),
        "alternate": piece("rect", unit - 9, "#74727c" if kind in {"petteia", "hasami_shogi"} else background),
        "socket": piece("circle", 12, second),
        "first": piece("circle", unit - 15, first),
        "second": piece("circle", unit - 15, second),
        "legal": piece("rect", unit - 3, "#92ad98"),
        "selected": piece("rect", unit - 3, "#ffe4a2"),
    }
    if kind == "ultimate_tic_tac_toe":
        for key, color in (("subboard", "#495d74"), ("subboard_first", "#8c725a"),
                           ("subboard_second", "#437687"), ("subboard_draw", "#636672"),
                           ("subboard_forced", "#be9f66")):
            types[key] = piece("rect", 3 * unit + 6, color)

    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "width": width, "height": height,
             "x": 0, "y": 0, "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "width": columns * unit + 16, "height": rows * unit + 16,
             "x": left - unit / 2 - 8, "y": top - unit / 2 - 8, "color": board, "line_color": board},
        ],
        "piece_types": types,
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(config)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }


TSORO_STRINGS = {
    "goal": ("Make three in a row", "Haz tres en raya", "Alignez trois pierres", "Bilde eine Dreierreihe",
             "Faça três em linha", "将三枚棋子连成一线", "तीन गोटियाँ एक पंक्ति में लगाएँ", "صفّ ثلاث قطع على خط واحد"),
    "turn": ("{mark} {name} to play", "Turno de {mark} {name}", "À {mark} {name} de jouer",
             "{mark} {name} ist am Zug", "Vez de {mark} {name}", "轮到 {mark} {name}",
             "{mark} {name} की बारी", "دور {mark} {name}"),
    "player": ("Player {n}", "Jugador {n}", "Joueur {n}", "Spieler {n}", "Jogador {n}", "玩家 {n}", "खिलाड़ी {n}", "اللاعب {n}"),
    "place_hint": ("Tap a highlighted point", "Toca un punto marcado", "Touchez un point marqué",
                   "Tippe auf einen markierten Punkt", "Toque num ponto marcado", "点击高亮的点",
                   "चमकते बिंदु पर टैप करें", "اضغط على نقطة مميزة"),
    "move_hint": ("Move a highlighted stone", "Mueve una ficha marcada", "Déplacez une pierre marquée",
                  "Ziehe einen markierten Stein", "Mova uma peça marcada", "移动高亮的棋子",
                  "चमकती गोटी चलाएँ", "حرّك قطعة مميزة"),
    "placing": ("Placing stones", "Colocación de fichas", "Pose des pierres", "Steine setzen",
                "Colocação das peças", "落子阶段", "गोटियाँ रखने का चरण", "مرحلة وضع القطع"),
    "moving": ("Moving stones", "Movimiento de fichas", "Déplacement des pierres", "Steine ziehen",
               "Movimento das peças", "移子阶段", "गोटियाँ चलाने का चरण", "مرحلة تحريك القطع"),
    "winning_line": ("Three in a row", "Tres en raya", "Trois pierres alignées", "Drei in einer Reihe",
                     "Três em linha", "三子连线", "एक पंक्ति में तीन गोटियाँ", "ثلاث قطع على خط واحد"),
    "repetition": ("Same position three times", "La misma posición tres veces", "Même position trois fois",
                   "Gleiche Stellung zum dritten Mal", "Mesma posição três vezes", "同一局面出现三次",
                   "वही स्थिति तीन बार आई", "تكرر الوضع نفسه ثلاث مرات"),
    "history": ("Move history", "Historial de jugadas", "Historique des coups", "Zugverlauf",
                "Histórico de jogadas", "走棋记录", "चालों का इतिहास", "سجل النقلات"),
    "stone_at": ("{name}'s stone at point {n}", "Ficha de {name} en el punto {n}",
                 "Pierre de {name} au point {n}", "Stein von {name} auf Punkt {n}",
                 "Peça de {name} no ponto {n}", "{name} 在第 {n} 点的棋子",
                 "बिंदु {n} पर {name} की गोटी", "قطعة {name} عند النقطة {n}"),
    "landing": ("Move to point {n}", "Mover al punto {n}", "Déplacer au point {n}",
                "Zu Punkt {n} ziehen", "Mover para o ponto {n}", "移到第 {n} 点",
                "बिंदु {n} पर जाएँ", "حرّك إلى النقطة {n}"),
}
TSORO_INSTRUCTIONS = (
    "Tap a highlighted point to place a stone. To move, drag a highlighted stone to the empty point, or tap the stone and then the empty point.",
    "Toca un punto marcado para colocar una ficha. Para moverla, arrastra una ficha marcada al punto libre o toca primero la ficha y luego el punto libre.",
    "Touchez un point marqué pour poser une pierre. Pour la déplacer, faites glisser une pierre marquée vers le point libre ou touchez la pierre puis le point libre.",
    "Tippe auf einen markierten Punkt, um einen Stein zu setzen. Ziehe einen markierten Stein zum freien Punkt oder tippe erst auf den Stein, dann auf den freien Punkt.",
    "Toque num ponto marcado para colocar uma peça. Para mover, arraste uma peça marcada até ao ponto livre ou toque na peça e depois no ponto livre.",
    "点击高亮的点落子。移子时，将高亮的棋子拖到空点，或先点击棋子，再点击空点。",
    "गोटी रखने के लिए चमकते बिंदु पर टैप करें। चलने के लिए चमकती गोटी को खाली बिंदु तक खींचें, या पहले गोटी और फिर खाली बिंदु पर टैप करें।",
    "اضغط على نقطة مميزة لوضع قطعة. للتحريك، اسحب قطعة مميزة إلى النقطة الفارغة أو اضغط على القطعة ثم على النقطة الفارغة.",
)


NINE_HOLES_STRINGS = {
    **{key: TSORO_STRINGS[key] for key in
       ("turn", "player", "place_hint", "placing", "moving", "winning_line", "history", "stone_at", "landing")},
    "orthogonal_goal": ("Line up three across or down", "Alinea tres en fila o columna", "Alignez trois en ligne ou colonne",
                        "Drei in einer Reihe oder Spalte", "Alinhe três na horizontal ou vertical", "横向或纵向连成三子",
                        "तीन गोटियाँ आड़ी या खड़ी पंक्ति में लगाएँ", "صفّ ثلاث قطع أفقياً أو عمودياً"),
    "choose_piece": ("Tap one of your ringed pieces", "Toca una de tus fichas con aro", "Touchez une de vos pierres cerclées",
                     "Tippe einen deiner markierten Steine an", "Toque numa das suas peças com aro",
                     "点击一枚带圆环的己方棋子", "घेरे वाली अपनी एक गोटी चुनें", "اضغط على إحدى قطعك المحاطة بحلقة"),
    "choose_hole": ("Tap any marked empty hole", "Toca cualquier hueco vacío marcado", "Touchez un trou vide marqué",
                    "Tippe auf ein markiertes freies Loch", "Toque num orifício vazio marcado",
                    "点击任一标出的空位", "किसी भी चिह्नित खाली स्थान को दबाएँ", "اضغط على أي حفرة فارغة مميزة"),
    "deselect_piece": ("Deselect piece at hole {n}", "Deselecciona la ficha del hueco {n}", "Désélectionner la pierre au trou {n}",
                       "Stein an Loch {n} abwählen", "Desmarcar a peça do orifício {n}", "取消选择第 {n} 个孔的棋子",
                       "स्थान {n} की गोटी का चयन हटाएँ", "ألغِ اختيار القطعة في الحفرة {n}"),
    "repetition": ("Same position and turn three times", "Misma posición y turno tres veces",
                   "Même position et même tour trois fois", "Dreimal gleiche Stellung und Zugseite",
                   "Mesma posição e vez três vezes", "同一局面和行动方出现三次",
                   "वही स्थिति और बारी तीन बार आई", "تكرر الوضع نفسه مع دور اللاعب نفسه ثلاث مرات"),
}


def build_nine_holes(package):
    spec = package["declarative_ui"]
    retained = {"title", "board_wins", "board_draw", "board_finished", "board_position", "board_select", "board_reserve"}
    retained.update(key for key in spec["strings"] if key.startswith("server_"))
    for index, locale in enumerate(LOCALES):
        translation = package["translations"].get(locale)
        old = spec["strings"] if translation is None else translation["client_strings"]
        localized = {key: old[key] for key in sorted(retained)}
        localized.update({key: variants[index] for key, variants in NINE_HOLES_STRINGS.items()})
        if translation is None:
            strings = localized
        else:
            translation["client_strings"] = localized
    cfg = json.loads(package["server_code"].splitlines()[0].removeprefix("const CFG=").removesuffix(";"))
    source = (PACKAGES / "nine_holes_ui.js").read_text()
    width, height = 380, 440
    background, panel = "#39334a", "#4e435d"
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "x": 13, "y": 104, "width": 354, "height": 306,
             "color": panel, "line_color": panel},
        ],
        "piece_types": {
            "socket": piece("circle", 14, "#ccb9d8"),
            "destination": {**piece("circle", 30, "#c1e8d4"), "border_color": "#1f4c42"},
            "first": piece("circle", 64, "#e2cbff"),
            "second": piece("circle", 64, "#e2d09a"),
            "available": piece("circle", 76, "#a5d6bf"),
            "selected": piece("circle", 83, "#fdf7e5"),
            "win": piece("circle", 83, "#ffe099"),
            "last": {**piece("circle", 14, "#ffd282"), "border_color": background},
        },
        "strings": strings,
        "ui_code": f"const LINES = {json.dumps(cfg['lines'])};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": spec["motion"],
    }


PICARIA_STRINGS = {
    **{key: TSORO_STRINGS[key] for key in
       ("goal", "turn", "player", "place_hint", "placing", "moving", "winning_line", "history", "stone_at", "landing")},
    "move_hint": ("Select or drag a marked piece", "Toca o arrastra una ficha marcada",
                  "Touchez ou glissez une pierre marquée", "Markierten Stein antippen oder ziehen",
                  "Toque ou arraste uma peça marcada", "选中或拖动标记的棋子",
                  "चिह्नित गोटी चुनें या खींचें", "اختر قطعة مميزة أو اسحبها"),
    "centre_closed": ("Centre opens after two placements", "El centro se abre tras dos jugadas",
                      "Centre libre après deux poses", "Die Mitte wird nach zwei Zügen frei",
                      "O centro abre após duas jogadas", "落下两子后开放中心",
                      "दो गोटियाँ रखने के बाद केंद्र खुलेगा", "تتاح نقطة الوسط بعد وضع قطعتين"),
    "draw_limit": ("200 moves played", "Se jugaron 200 turnos", "200 coups joués",
                   "200 Züge gespielt", "200 jogadas disputadas", "已走满 200 步",
                   "200 चालें पूरी हुईं", "اكتملت 200 نقلة"),
}


def build_picaria(package):
    retained = {"title", "board_draw", "board_finished", "board_position", "board_reserve", "board_wins"}
    retained.update(key for key in package["declarative_ui"]["strings"] if key.startswith("server_"))
    strings = {}
    for index, locale in enumerate(LOCALES):
        translation = package["translations"].get(locale)
        old = package["declarative_ui"]["strings"] if translation is None else translation["client_strings"]
        localized = {key: old[key] for key in sorted(retained)}
        localized.update({key: variants[index] for key, variants in PICARIA_STRINGS.items()})
        if translation is None:
            strings = localized
            package["ui_instructions"] = TSORO_INSTRUCTIONS[index]
        else:
            translation["client_strings"] = localized
            translation["game_ui_rules"] = TSORO_INSTRUCTIONS[index]
    width, height = 400, 443
    background = "#2f211d"
    panel = "#4e362a"
    source = (PACKAGES / "picaria_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "board", "kind": "free", "width": width, "height": height,
             "x": 0, "y": 0, "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "width": 380, "height": 321,
             "x": 10, "y": 91, "color": panel, "line_color": panel},
        ],
        "piece_types": {
            "socket": {**piece("circle", 16, "#ecd0a5"), "action_outline": "none"},
            "closed": {**piece("circle", 38, panel, "#ecd0a5"), "action_outline": "none"},
            "first": {**piece("circle", 76, "#28262d", "#f6eee2"),
                      "border_color": "#c7bab7", "action_outline": "ellipse"},
            "second": {**piece("circle", 76, "#fff0d5"),
                       "border_color": "#8c735c", "action_outline": "ellipse"},
            "last": {**piece("circle", 89, "#eaaa53"), "action_outline": "none"},
            "win": {**piece("circle", 92, "#f9d66f"), "action_outline": "none"},
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 480, "turn_pause_ms": 0},
    }


def build_tsoro(package):
    config = json.loads(package["server_code"].splitlines()[0].removeprefix("const CFG=").removesuffix(";"))
    source_strings = package["declarative_ui"]["strings"]
    retained = {"title", "board_draw", "board_finished", "board_position", "board_reserve", "board_wins"}
    retained.update(key for key in source_strings if key.startswith("server_"))
    strings = {}
    for index, locale in enumerate(LOCALES):
        translation = package["translations"].get(locale)
        old = source_strings if translation is None else translation["client_strings"]
        localized = {key: old[key] for key in sorted(retained)}
        localized.update({key: values[index] for key, values in TSORO_STRINGS.items()})
        if translation is None:
            strings = localized
            package["ui_instructions"] = TSORO_INSTRUCTIONS[index]
        else:
            translation["client_strings"] = localized
            translation["game_ui_rules"] = TSORO_INSTRUCTIONS[index]
    width, height = 440, 366
    background = "#3d293a"
    panel = "#563d50"
    geometry = {key: config[key] for key in ("positions", "edges", "lines")}
    source = (PACKAGES / "tsoro_yematatu_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "width": width, "height": height,
             "x": 0, "y": 0, "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "width": 424, "height": 229,
             "x": 8, "y": 101, "color": panel, "line_color": panel},
        ],
        "piece_types": {
            "socket": piece("circle", 14, "#e6cfe3"),
            "first": {**piece("circle", 62, "#f7d499"), "action_outline": "ellipse"},
            "second": {**piece("circle", 62, "#abcfee"), "action_outline": "ellipse"},
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(geometry)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }


BREAKTHROUGH_STRINGS = {
    "gold": ("Gold", "Dorado", "Or", "Gold", "Dourado", "金方", "सुनहरा", "الذهبي"),
    "blue": ("Blue", "Azul", "Bleu", "Blau", "Azul", "蓝方", "नीला", "الأزرق"),
    "gold_goal": ("↑ Gold goal", "↑ Meta dorada", "↑ Arrivée or", "↑ Ziel für Gold",
                  "↑ Meta do dourado", "↑ 金方目标线", "↑ सुनहरे का लक्ष्य", "↑ هدف الذهبي"),
    "blue_goal": ("↓ Blue goal", "↓ Meta azul", "↓ Arrivée bleue", "↓ Ziel für Blau",
                  "↓ Meta do azul", "↓ 蓝方目标线", "↓ नीले का लक्ष्य", "↓ هدف الأزرق"),
    "turn": ("{mark} {name} to move", "{mark} Turno de {name}", "{mark} À {name} de jouer",
             "{mark} {name} ist am Zug", "{mark} Vez de {name}", "{mark} 轮到 {name}",
             "{mark} {name} की बारी", "{mark} دور {name}"),
    "select_hint": ("Choose a ringed pawn", "Elige un peón con un aro", "Choisissez un pion cerclé",
                    "Wähle einen umrandeten Bauern", "Escolha um peão com aro", "选择带圆环的棋子",
                    "घेरे वाला प्यादा चुनें", "اختر بيدقًا محاطًا بحلقة"),
    "destination_hint": ("Dot: move · Frame: capture", "Punto: mover · Marco: capturar",
                         "Point : avancer · Cadre : prendre", "Punkt: ziehen · Rahmen: schlagen",
                         "Ponto: mover · Moldura: capturar", "圆点：移动 · 边框：吃子",
                         "बिंदु: चलें · चौखटा: प्यादा लें", "نقطة: تحرّك · إطار: خذ البيدق"),
    "goal_hint": ("Reach the far row with a pawn", "Lleva un peón a la última fila",
                  "Amenez un pion sur la dernière rangée", "Erreiche mit einem Bauern die letzte Reihe",
                  "Leve um peão à última fila", "让一枚棋子到达对方底线",
                  "एक प्यादा आखिरी पंक्ति तक पहुँचाएँ", "أوصل بيدقًا إلى الصف البعيد"),
    "history": ("Move history", "Historial de jugadas", "Historique des coups", "Zugverlauf",
                "Histórico de jogadas", "走棋记录", "चालों का इतिहास", "سجل النقلات"),
    "select_pawn": ("Select pawn on {square}", "Elige el peón en {square}", "Choisir le pion en {square}",
                    "Bauern auf {square} wählen", "Escolher o peão em {square}", "选择 {square} 的棋子",
                    "{square} पर प्यादा चुनें", "اختر البيدق في {square}"),
    "deselect": ("Deselect pawn on {square}", "Deselecciona el peón en {square}",
                 "Désélectionner le pion en {square}", "Bauern auf {square} abwählen",
                 "Desmarcar o peão em {square}", "取消选择 {square} 的棋子",
                 "{square} पर प्यादे का चयन हटाएँ", "ألغِ اختيار البيدق في {square}"),
    "move_to": ("Move to {square}", "Mueve a {square}", "Avancer en {square}", "Nach {square} ziehen",
                "Mover para {square}", "移动到 {square}", "{square} पर चलें", "تحرك إلى {square}"),
    "capture_at": ("Capture on {square}", "Captura en {square}", "Prendre en {square}",
                   "Auf {square} schlagen", "Capturar em {square}", "在 {square} 吃子",
                   "{square} पर प्यादा लें", "خذ البيدق في {square}"),
    "last_move": ("Last move  {from} → {to}", "Última jugada  {from} → {to}", "Dernier coup  {from} → {to}",
                  "Letzter Zug  {from} → {to}", "Última jogada  {from} → {to}", "上一步  {from} → {to}",
                  "पिछली चाल  {from} → {to}", "آخر نقلة  {from} → {to}"),
    "last_capture": ("Capture  {from} × {to}", "Captura  {from} × {to}", "Prise  {from} × {to}",
                     "Geschlagen  {from} × {to}", "Captura  {from} × {to}", "吃子  {from} × {to}",
                     "प्यादा लिया  {from} × {to}", "أخذ بيدق  {from} × {to}"),
    "won_goal": ("A pawn reached the far row", "Un peón llegó a la última fila",
                 "Un pion a atteint la dernière rangée", "Ein Bauer hat die letzte Reihe erreicht",
                 "Um peão chegou à última fila", "一枚棋子到达对方底线",
                 "एक प्यादा आखिरी पंक्ति तक पहुँचा", "وصل بيدق إلى الصف البعيد"),
    "won_blocked": ("Opponent has no legal move", "El rival no tiene jugadas legales",
                    "L’adversaire ne peut plus jouer", "Die Gegenseite hat keinen legalen Zug",
                    "O adversário não tem jogadas válidas", "对方无棋可走",
                    "प्रतिद्वंद्वी के पास कोई वैध चाल नहीं", "لا توجد نقلة قانونية للخصم"),
    "won_capture": ("All opposing pawns captured", "Todos los peones rivales capturados",
                    "Tous les pions adverses ont été pris", "Alle gegnerischen Bauern wurden geschlagen",
                    "Todos os peões adversários foram capturados", "对方棋子已全部被吃",
                    "प्रतिद्वंद्वी के सभी प्यादे लिए गए", "أُخذت جميع بيادق الخصم"),
}
BREAKTHROUGH_INSTRUCTIONS = (
    "Gold plays first and moves up. Blue moves down. Select a ringed pawn, then tap a dot to move or a framed pawn to capture.",
    "El dorado empieza y avanza hacia arriba. El azul avanza hacia abajo. Elige un peón con aro y toca un punto para mover o un peón enmarcado para capturar.",
    "Or commence et monte. Bleu descend. Choisissez un pion cerclé, puis touchez un point pour avancer ou un pion encadré pour le prendre.",
    "Gold beginnt und zieht nach oben. Blau zieht nach unten. Wähle einen umrandeten Bauern und tippe auf einen Punkt zum Ziehen oder einen markierten Bauern zum Schlagen.",
    "O dourado começa e avança para cima. O azul avança para baixo. Escolha um peão com aro e toque num ponto para mover ou num peão marcado para capturar.",
    "金方先走并向上移动，蓝方向下移动。选择带圆环的棋子，再点击圆点移动，或点击带边框的棋子吃子。",
    "सुनहरा पहले चलता है और ऊपर बढ़ता है। नीला नीचे बढ़ता है। घेरे वाला प्यादा चुनें, फिर चलने के लिए बिंदु या लेने के लिए चौखटे वाला प्यादा दबाएँ।",
    "يبدأ الذهبي ويتحرك إلى أعلى، ويتحرك الأزرق إلى أسفل. اختر بيدقًا محاطًا بحلقة، ثم اضغط على نقطة للتحرك أو على بيدق مؤطر لأخذه.",
)


def build_breakthrough(package):
    old_strings = package["declarative_ui"]["strings"]
    retained = {"title", "board_draw", "board_finished", "board_wins"}
    retained.update(key for key in old_strings if key.startswith("server_"))
    for index, locale in enumerate(LOCALES):
        translation = package["translations"].get(locale)
        old = old_strings if translation is None else translation["client_strings"]
        localized = {key: old[key] for key in sorted(retained)}
        localized.update({key: values[index] for key, values in BREAKTHROUGH_STRINGS.items()})
        if translation is None:
            strings = localized
            package["ui_instructions"] = BREAKTHROUGH_INSTRUCTIONS[index]
        else:
            translation["client_strings"] = localized
            translation["game_ui_rules"] = BREAKTHROUGH_INSTRUCTIONS[index]
    width, height = 528, 651
    background = "#263944"
    source = (PACKAGES / "breakthrough_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "width": width, "height": height,
             "x": 0, "y": 0, "color": background, "line_color": background},
        ],
        "piece_types": {
            "tile_light": piece("rect", 60, "#57747b"),
            "tile_dark": piece("rect", 60, "#39505b"),
            "gold_pawn": piece("circle", 42, "#f5ce93"),
            "blue_pawn": piece("circle", 42, "#afd6e6"),
            "source_ring": piece("circle", 49, "#eef7ef"),
            "selected": piece("rect", 58, "#8be0c3"),
            "step": piece("circle", 19, "#b1f4d6"),
            "capture": piece("rect", 56, "#ffbe78"),
            "last": piece("rect", 58, "#8f83bf"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }


def build_bagh_chal(package):
    width, height, unit = 466, 584, 82
    positions, edges = graph_geometry("bagh_chal", package, 5, 5)
    layout = dict(positions=positions, edges=edges, unit=unit, left=69, top=160)
    strings = package["declarative_ui"]["strings"]
    source = (PACKAGES / "bagh_chal_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "board", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#292337", "line_color": "#292337"},
            {"id": "panel", "kind": "zone", "x": 20, "y": 112, "width": 426, "height": 424,
             "color": "#40364f", "line_color": "#574963"},
        ],
        "piece_types": {
            "tiger": piece("circle", 54, "#ffd395"),
            "goat": piece("circle", 54, "#d4e4f4"),
            "socket": piece("circle", 10, "#a49ab5"),
            "step": piece("circle", 26, "#9ce6bd"),
            "jump": piece("rect", 35, "#ffbd77"),
            "taken": piece("circle", 27, "#d9b9ff"),
            "source": piece("circle", 65, "#9ce6bd"),
            "selected": piece("rect", 67, "#fff0ae"),
            "recent": piece("circle", 74, "#d9b9ff"),
        },
        "motion": {"move_ms": 250, "turn_pause_ms": 0},
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(layout)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def build_ultimate_tic_tac_toe(package):
    extra = {
        "marked_player": ("{name} ({mark})",) * 8,
        "marked_turn": ("{name} to play", "Juega {name}", "À {name} de jouer",
                        "{name} ist am Zug", "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
        "board_history": ("Move history", "Historial de jugadas", "Historique des coups",
                          "Zugverlauf", "Histórico de jogadas", "走棋记录", "चालों का इतिहास", "سجل النقلات"),
        "forced_hint": ("Tap a lit square in the outlined board.", "Toca una casilla resaltada del tablero enmarcado.",
                        "Touchez une case éclairée du plateau encadré.", "Tippe auf ein helles Feld im umrandeten Brett.",
                        "Toque numa casa destacada do tabuleiro contornado.", "点击边框内小棋盘的高亮格。",
                        "घेरे वाले बोर्ड में चमकते खाने पर टैप करें।", "اضغط على مربع مضاء في اللوحة المحددة بإطار."),
        "free_hint": ("Tap a lit square in any open board.", "Toca una casilla resaltada en cualquier tablero abierto.",
                      "Touchez une case éclairée d’un plateau encore ouvert.", "Tippe auf ein helles Feld in einem offenen Brett.",
                      "Toque numa casa destacada de qualquer tabuleiro aberto.", "点击任意未结束小棋盘的高亮格。",
                      "किसी भी खुले बोर्ड में चमकते खाने पर टैप करें।", "اضغط على مربع مضاء في أي لوحة مفتوحة."),
        "play_cell": ("Play in board {board}, square {cell}", "Juega en el tablero {board}, casilla {cell}",
                      "Jouer sur le plateau {board}, case {cell}", "Brett {board}, Feld {cell} spielen",
                      "Jogar no tabuleiro {board}, casa {cell}", "在第 {board} 个小棋盘的第 {cell} 格落子",
                      "बोर्ड {board} के खाने {cell} में खेलें", "العب في اللوحة {board}، المربع {cell}"),
        "claimed_board": ("Board {board} won by {mark}", "Tablero {board} ganado por {mark}",
                          "Plateau {board} gagné par {mark}", "Brett {board} von {mark} gewonnen",
                          "Tabuleiro {board} vencido por {mark}", "第 {board} 个小棋盘由 {mark} 获胜",
                          "बोर्ड {board} पर {mark} की जीत", "فاز {mark} باللوحة {board}"),
        "drawn_board": ("Board {board} drawn", "Tablero {board} empatado", "Plateau {board} nul",
                        "Brett {board} unentschieden", "Tabuleiro {board} empatado", "第 {board} 个小棋盘和局",
                        "बोर्ड {board} पर बराबरी", "تعادل في اللوحة {board}"),
    }
    retained = {"title", "board_wait", "board_wins", "board_draw", "board_finished"}
    original = package["declarative_ui"]["strings"]
    for i, language in enumerate(LOCALES):
        old = original if language == "en" else package["translations"][language]["client_strings"]
        table = {key: old[key] for key in sorted(old) if key.startswith("server_") or key in retained}
        table.update({key: values[i] for key, values in extra.items()})
        if language == "en":
            strings = table
        else:
            package["translations"][language]["client_strings"] = table

    width, height = 544, 600
    background = "#182233"
    types = {
        "open_board": piece("rect", 154, "#344760"),
        "forced_board": piece("rect", 168, "#f4d27d"),
        "win_frame": piece("rect", 168, "#f4d27d"),
        "recent_board": piece("rect", 168, "#cdb5ff"),
        "claimed_x": piece("rect", 154, "#735630", "#fff0c9"),
        "claimed_o": piece("rect", 154, "#285a71", "#dcf6ff"),
        "drawn_board": piece("rect", 154, "#4b5163", "#e4e8f3"),
        "cell": piece("rect", 46, "#202c41"),
        "legal_cell": piece("rect", 46, "#53766d"),
        "recent_cell": piece("rect", 44, "#cdb5ff"),
        "mark_x": {**piece("circle", 34, "#f9dc97"), "font_size": 26},
        "mark_o": {**piece("circle", 34, "#a9e4f3"), "font_size": 26},
    }
    source = (PACKAGES / "ultimate_tic_tac_toe_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [{"id": "board", "kind": "free", "width": width, "height": height,
                    "x": 0, "y": 0, "color": background, "line_color": background}],
        "piece_types": types,
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 360, "turn_pause_ms": 0},
    }


def build_col(package):
    localized = {
        "blue": ("Blue", "Azul", "Bleu", "Blau", "Azul", "蓝方", "नीला", "الأزرق"),
        "orange": ("Orange", "Naranja", "Orange", "Orange", "Laranja", "橙方", "नारंगी", "البرتقالي"),
        "place_hint": ("Tap a lit square to color it.", "Toca una casilla iluminada para pintarla.",
                       "Touchez une case éclairée pour la colorer.", "Tippe auf ein helles Feld, um es zu färben.",
                       "Toque numa casa clara para colori-la.", "点击亮色方格为它着色。",
                       "रंग भरने के लिए चमकते खाने पर टैप करें।", "اضغط على مربع مضيء لتلوينه."),
        "edge_rule": ("× Shares an edge with your color", "× Comparte un lado con tu color",
                      "× Touche votre couleur par un côté", "× Grenzt an deine Farbe",
                      "× Faz fronteira com sua cor", "× 与你的颜色共边",
                      "× आपके रंग से किनारा साझा है", "× يشترك في ضلع مع لونك"),
        "no_moves": ("{color} had no legal move.", "{color} se quedó sin jugadas.",
                     "{color} ne pouvait plus jouer.", "{color} hatte keinen legalen Zug.",
                     "{color} ficou sem jogadas.", "{color}无处可着色。",
                     "{color} के पास कोई वैध चाल नहीं थी।", "لم يجد {color} نقلة قانونية."),
        "paint_at": ("Color {square}", "Pintar {square}", "Colorer {square}", "{square} färben",
                     "Colorir {square}", "给 {square} 着色", "{square} में रंग भरें", "لوّن {square}"),
        "painted_at": ("{square} · {color}", "{square} · {color}", "{square} · {color}", "{square} · {color}",
                        "{square} · {color}", "{square} · {color}", "{square} · {color}", "{square} · {color}"),
        "blocked_at": ("{square}, touches your color", "{square}, toca tu color",
                       "{square}, touche votre couleur", "{square}, grenzt an deine Farbe",
                       "{square}, toca sua cor", "{square} 与你的颜色共边",
                       "{square}, आपके रंग से सटा है", "{square}، يلامس لونك"),
        "last_at": ("Last placement: {square}", "Última jugada: {square}", "Dernière case : {square}",
                    "Zuletzt gefärbt: {square}", "Última jogada: {square}", "上一步：{square}",
                    "पिछली चाल: {square}", "آخر تلوين: {square}"),
        "history": ("Move history", "Historial de jugadas", "Historique des coups",
                    "Zugverlauf", "Histórico de jogadas", "着色记录", "चालों का इतिहास", "سجل النقلات"),
    }
    retained = {"title", "board_turn", "board_wait", "board_wins", "board_finished"}
    original = package["declarative_ui"]["strings"]
    for index, locale in enumerate(LOCALES):
        translation = package["translations"].get(locale)
        old = original if locale == "en" else translation["client_strings"]
        table = {key: old[key] for key in sorted(old) if key.startswith("server_") or key in retained}
        table.update({key: values[index] for key, values in localized.items()})
        if locale == "en":
            strings = table
            package["ui_instructions"] = table["place_hint"]
        else:
            translation["client_strings"] = table
            translation["game_ui_rules"] = table["place_hint"]

    width, height = 376, 484
    background = "#172c33"
    source = (PACKAGES / "col_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "board", "kind": "free", "width": width, "height": height,
             "x": 0, "y": 0, "color": background, "line_color": background},
        ],
        "piece_types": {
            "empty": {**piece("rect", 60, "#36525b", "#d2e2e6"), "font_size": 26},
            "legal": {**piece("rect", 60, "#bde5d2", "#203d36"), "font_size": 26},
            "recent": piece("rect", 60, "#f3efab"),
            "blue": {**piece("rect", 51, "#a9d2fa", "#193749"), "font_size": 32},
            "orange": {**piece("rect", 51, "#f7bc93", "#502a19"), "font_size": 32},
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }


def build_snort(package):
    extra = {
        "blue": ("Blue", "Azul", "Bleu", "Blau", "Azul", "蓝方", "नीला", "الأزرق"),
        "red": ("Red", "Rojo", "Rouge", "Rot", "Vermelho", "红方", "लाल", "الأحمر"),
        "place_hint": ("Tap a bright square to place your piece.",
                       "Toca una casilla clara para poner tu ficha.",
                       "Touchez une case claire pour poser un pion.",
                       "Tippe auf ein helles Feld, um zu setzen.",
                       "Toque numa casa clara para pôr sua peça.",
                       "点击高亮方格放置棋子。",
                       "गोटी रखने के लिए चमकते खाने पर टैप करें।",
                       "اضغط على مربع مضيء لوضع قطعتك."),
        "edge_rule": ("×  Shares an edge with an opposing piece",
                      "×  Comparte un borde con una ficha rival",
                      "×  Touche un pion adverse par un côté",
                      "×  Grenzt an einen gegnerischen Stein",
                      "×  Tem um lado em comum com peça rival",
                      "×  与对方棋子共边",
                      "×  विरोधी गोटी से किनारा साझा है",
                      "×  يلامس قطعة الخصم من أحد الجوانب"),
        "no_moves": ("{color} had no legal move.", "{color} se quedó sin jugadas.",
                     "{color} ne pouvait plus jouer.", "{color} hatte keinen legalen Zug.",
                     "{color} ficou sem jogadas.", "{color}无棋可走。",
                     "{color} के पास कोई वैध चाल नहीं थी।", "لم يجد {color} نقلة قانونية."),
        "play_at": ("Place at {square}", "Colocar en {square}", "Poser en {square}",
                    "Auf {square} setzen", "Colocar em {square}", "在 {square} 落子",
                    "{square} पर रखें", "ضع قطعة في {square}"),
        "piece_at": ("{color} piece at {square}", "Ficha de {color} en {square}",
                     "Pion {color} en {square}", "Stein von {color} auf {square}",
                     "Peça de {color} em {square}", "{square} 的{color}棋子",
                     "{square} पर {color} की गोटी", "قطعة {color} في {square}"),
        "blocked_at": ("{square}, blocked by an opponent", "{square}, bloqueada por el rival",
                       "{square}, bloquée par l’adversaire", "{square}, vom Gegner blockiert",
                       "{square}, bloqueada pelo adversário", "{square}，被对手封锁",
                       "{square}, विरोधी ने रोका है", "{square}، أغلقها الخصم"),
        "history": ("Move history", "Historial de jugadas", "Historique des coups",
                    "Zugverlauf", "Histórico de jogadas", "落子记录", "चालों का इतिहास", "سجل النقلات"),
    }
    retained = {"board_turn", "board_wait", "board_wins", "board_finished"}
    original = package["declarative_ui"]["strings"]
    for i, language in enumerate(LOCALES):
        old = original if language == "en" else package["translations"][language]["client_strings"]
        table = {key: old[key] for key in sorted(old) if key.startswith("server_") or key in retained}
        table.update({key: values[i] for key, values in extra.items()})
        if language == "en":
            strings = table
        else:
            package["translations"][language]["client_strings"] = table

    width, height = 370, 494
    background = "#172235"
    source = (PACKAGES / "snort_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "width": width, "height": height,
             "x": 0, "y": 0, "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "width": 320, "height": 320,
             "x": 25, "y": 130, "color": "#24334a", "line_color": "#24334a"},
        ],
        "piece_types": {
            "empty": {**piece("rect", 60, "#32455f", "#c3cedd"), "font_size": 25},
            "legal": {**piece("rect", 60, "#d1eab7", "#2c4423"), "font_size": 35},
            "blue": {**piece("text", 52, "#9fd1ff", "#9fd1ff"), "font_size": 39},
            "red": {**piece("text", 52, "#ff9b9b", "#ff9b9b"), "font_size": 39},
            "recent": piece("rect", 58, "#536a89"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }


def build_chomp(package):
    strings_by_locale = {
        "turn_name": ("{name} to play", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug",
                      "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
        "history": ("Match history", "Historial de la partida", "Historique de la partie", "Partieverlauf",
                    "Histórico da partida", "对局记录", "खेल का रिकॉर्ड", "سجل المباراة"),
        "bite_hint": ("Tap to bite down and right.", "Toca para morder hacia abajo y a la derecha.",
                      "Touchez pour mordre vers le bas à droite.", "Tippe für einen Biss nach rechts unten.",
                      "Toque para morder para baixo e à direita.", "点击一格，咬掉右下方的矩形。",
                      "नीचे और दाईं ओर काटने के लिए टैप करें।", "اضغط للقضم نحو الأسفل واليمين."),
        "poison_only": ("Only the poisoned square remains.", "Solo queda la casilla envenenada.",
                        "Il ne reste que la case empoisonnée.", "Nur das Giftfeld bleibt übrig.",
                        "Só resta a casa envenenada.", "只剩下有毒的一格。", "केवल ज़हरीला खाना बचा है।", "لم يبقَ إلا المربع المسموم."),
        "poison_square": ("Poisoned square {square}", "Casilla envenenada {square}", "Case empoisonnée {square}",
                          "Giftfeld {square}", "Casa envenenada {square}", "有毒格 {square}", "ज़हरीला खाना {square}", "المربع المسموم {square}"),
        "chocolate_square": ("Chocolate at {square}", "Chocolate en {square}", "Chocolat en {square}",
                             "Schokolade auf {square}", "Chocolate em {square}", "{square} 的巧克力", "{square} पर चॉकलेट", "شوكولاتة في {square}"),
        "bite_square": ("Bite from {square}", "Morder desde {square}", "Mordre à partir de {square}",
                        "Ab {square} abbeißen", "Morder a partir de {square}", "从 {square} 咬下", "{square} से काटें", "اقضم بدءًا من {square}"),
        "last_bite": ("Squares in last bite: {n}", "Casillas del último mordisco: {n}", "Cases de la dernière bouchée : {n}",
                      "Felder im letzten Biss: {n}", "Casas na última dentada: {n}", "上一口吃掉的格数：{n}",
                      "पिछली बार काटे गए खाने: {n}", "عدد المربعات في آخر قضمة: {n}"),
    }
    rules = (
        "Take turns biting a 5-row, 7-column chocolate bar. Choose any remaining square except the poisoned one in the top-left corner. Remove all remaining squares in the rectangle from your chosen square to the bottom-right corner of the grid. Whoever leaves only the poisoned square wins.",
        "Por turnos, muerdan una tableta de chocolate de 5 filas y 7 columnas. Elige cualquier casilla restante salvo la envenenada, arriba a la izquierda. Retira todas las casillas que queden en el rectángulo desde la casilla elegida hasta la esquina inferior derecha de la cuadrícula. Gana quien deja solo la casilla envenenada.",
        "À tour de rôle, mordez une tablette de chocolat de 5 lignes et 7 colonnes. Choisissez une case restante, sauf la case empoisonnée en haut à gauche. Retirez toutes les cases encore présentes dans le rectangle allant de la case choisie au coin inférieur droit de la grille. La personne qui laisse uniquement la case empoisonnée gagne.",
        "Beißt abwechselnd von einer Schokoladentafel mit 5 Reihen und 7 Spalten ab. Wähle ein verbliebenes Feld außer dem Giftfeld oben links. Entferne alle übrigen Felder im Rechteck vom gewählten Feld bis zur rechten unteren Ecke des Gitters. Wer nur das Giftfeld übrig lässt, gewinnt.",
        "À vez, mordam uma barra de chocolate com 5 linhas e 7 colunas. Escolhe uma casa restante, exceto a envenenada no canto superior esquerdo. Retira todas as casas que restam no retângulo entre a casa escolhida e o canto inferior direito da grelha. Ganha quem deixar apenas a casa envenenada.",
        "两人轮流咬一块 5 行 7 列的巧克力。选择任意仍在的格子，左上角的有毒格除外。吃掉从所选格到棋盘右下角的矩形内所有剩余格子。谁咬完后只留下有毒格，谁就获胜。",
        "बारी-बारी से 5 पंक्तियों और 7 स्तंभों वाली चॉकलेट काटें। ऊपर बाएँ ज़हरीले खाने को छोड़कर कोई भी बचा खाना चुनें। चुने हुए खाने से ग्रिड के निचले दाएँ कोने तक के आयत में बचे सभी खाने हटा दें। जो केवल ज़हरीला खाना छोड़ता है, वह जीतता है।",
        "يتناوب اللاعبان على قضم لوح شوكولاتة من 5 صفوف و7 أعمدة. اختر أي مربع متبقٍّ سوى المربع المسموم أعلى اليسار. أزل كل المربعات المتبقية في المستطيل الممتد من المربع المختار إلى الزاوية السفلية اليمنى للشبكة. يفوز من يترك المربع المسموم وحده.",
    )
    instructions = (
        "Tap a lit square to take a bite. The × marks the poisoned square.",
        "Toca una casilla iluminada para morder. La × marca la casilla envenenada.",
        "Touchez une case éclairée pour mordre. La case empoisonnée porte un ×.",
        "Tippe auf ein helles Feld, um abzubeißen. Das × markiert das Giftfeld.",
        "Toque numa casa iluminada para morder. O × marca a casa envenenada.",
        "点击亮起的格子咬一口。× 标记有毒格。",
        "काटने के लिए किसी चमकते खाने पर टैप करें। × ज़हरीले खाने का निशान है।",
        "اضغط على مربع مضاء لتقضم. تشير علامة × إلى المربع المسموم.",
    )
    tip = (
        "Take the last safe bite to win.", "Da el último mordisco seguro para ganar.",
        "Prenez la dernière bouchée sans poison pour gagner.", "Mit dem letzten Biss ohne Gift gewinnst du.",
        "Dê a última dentada segura para ganhar.", "吃掉最后一口安全的巧克力即可获胜。",
        "जीतने के लिए आखिरी सुरक्षित टुकड़ा काटें।", "خذ آخر قضمة آمنة لتفوز.",
    )
    keep = {"board_turn", "board_wins", "board_draw", "board_finished", "board_poison"}
    for index, locale in enumerate(LOCALES):
        old = (package["declarative_ui"]["strings"] if locale == "en"
               else package["translations"][locale]["client_strings"])
        table = {key: old[key] for key in sorted(old) if key.startswith("server_") or key in keep}
        table.update({key: values[index] for key, values in strings_by_locale.items()})
        if locale == "en":
            strings = table
            package["rules"], package["ui_instructions"] = rules[index], instructions[index]
            package["tutorial"] = {
                "text": tip[index],
                "html": '<meta name="viewport" content="width=device-width, initial-scale=1">'
                        f'<h1>How to play</h1><p>{tip[index]}</p>',
            }
        else:
            translated = package["translations"][locale]
            translated["client_strings"] = table
            translated["game_logic_rules"] = rules[index]
            translated["game_ui_rules"] = instructions[index]
            translated["tutorial_strings"] = {
                **walkthrough_strings(package, locale),
                "How to play": translated["tutorial_strings"]["How to play"],
                tip[0]: tip[index],
            }

    width, height = 480, 470
    background, panel = "#301e22", "#503539"
    source = (PACKAGES / "chomp_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "board", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "x": 12, "y": 76, "width": 456, "height": 328,
             "color": panel, "line_color": panel},
        ],
        "piece_types": {
            "recess": piece("rect", 58, "#25191d"),
            "fresh_bite": piece("rect", 58, "#795350"),
            "chocolate": piece("rect", 58, "#9d5a3b"),
            "legal": piece("rect", 58, "#dc9c63"),
            "poison": piece("rect", 58, "#9a3e5e", "#fff1cf"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0, "scene_transitions": True},
    }


FELLI_STRINGS = {
    "ivory": ("Ivory", "Marfil", "Ivoire", "Elfenbein", "Marfim", "象牙色", "हाथीदाँत", "العاجي"),
    "ebony": ("Ebony", "Ébano", "Ébène", "Ebenholz", "Ébano", "乌木色", "आबनूस", "الأبنوسي"),
    "side_turn": ("{name} to move", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug", "Vez de {name}", "轮到{name}", "{name} की बारी", "دور {name}"),
    "source_hint": ("Choose a ringed piece.", "Elige una ficha con aro.", "Choisissez un pion cerclé.", "Wähle einen markierten Stein.", "Escolha uma peça com aro.", "选择带圆环的棋子。", "घेरे वाली गोटी चुनें।", "اختر قطعة محاطة بدائرة."),
    "step_hint": ("Move to the green point.", "Mueve al punto verde.", "Allez au point vert.", "Ziehe zum grünen Punkt.", "Mova para o ponto verde.", "移到绿色点。", "हरे बिंदु पर चलें।", "انتقل إلى النقطة الخضراء."),
    "jump_hint": ("Jump to a point marked ×.", "Salta a un punto con ×.", "Sautez vers un point marqué ×.", "Springe zu einem Punkt mit ×.", "Salte para um ponto com ×.", "跳到标有 × 的点。", "× वाले बिंदु पर कूदें।", "اقفز إلى نقطة تحمل علامة ×."),
    "mixed_hint": ("Green: step    ×: capture", "Verde: paso    ×: captura", "Vert : avance    × : prise", "Grün: ziehen    ×: schlagen", "Verde: passo    ×: captura", "绿色：移动　×：吃子", "हरा: चाल    ×: पकड़", "أخضر: خطوة    ×: أسر"),
    "blocked_hint": ("No legal move. Pass the turn.", "Sin jugadas. Pasa el turno.", "Aucun coup possible. Passez.", "Kein Zug möglich. Setze aus.", "Sem jogadas. Passe a vez.", "无棋可走，请跳过回合。", "कोई वैध चाल नहीं। बारी छोड़ें।", "لا توجد نقلة متاحة. مرّر الدور."),
    "chain_hint": ("Jump again or end your turn.", "Vuelve a saltar o termina tu turno.", "Sautez encore ou terminez votre tour.", "Springe erneut oder beende deinen Zug.", "Salte de novo ou encerre a vez.", "再跳一次或结束回合。", "फिर कूदें या बारी खत्म करें।", "اقفز مجددًا أو أنهِ دورك."),
    "waiting_hint": ("Waiting for the next move.", "Esperando la próxima jugada.", "En attente du prochain coup.", "Warte auf den nächsten Zug.", "Aguardando a próxima jogada.", "等待下一步。", "अगली चाल की प्रतीक्षा है।", "في انتظار النقلة التالية."),
    "capture_count": ("{mark} {name} captured {count}/6", "{mark} {name} capturó {count}/6", "{mark} {name} a pris {count}/6", "{mark} {name} schlug {count}/6", "{mark} {name} capturou {count}/6", "{mark} {name}吃子 {count}/6", "{mark} {name} ने {count}/6 गोटियाँ पकड़ीं", "{mark} أسر {name} ‏{count}/6"),
    "all_taken": ("All opposing pieces captured.", "Se capturaron todas las fichas rivales.", "Tous les pions adverses sont pris.", "Alle gegnerischen Steine geschlagen.", "Todas as peças rivais foram capturadas.", "对手的棋子已全部被吃掉。", "विरोधी की सभी गोटियाँ पकड़ ली गईं।", "أُسرت جميع قطع الخصم."),
    "move_limit": ("300 moves without a winner.", "300 jugadas sin ganador.", "300 coups sans vainqueur.", "300 Züge ohne Sieger.", "300 jogadas sem vencedor.", "300 步后仍未分胜负。", "300 चालों में कोई विजेता नहीं।", "300 نقلة بلا فائز."),
    "history": ("Match history", "Historial de la partida", "Historique de la partie", "Partieverlauf", "Histórico da partida", "对局记录", "मैच का इतिहास", "سجل المباراة"),
    "stone_at": ("{name}, point {n}", "{name}, punto {n}", "{name}, point {n}", "{name}, Punkt {n}", "{name}, ponto {n}", "{name}，点 {n}", "{name}, बिंदु {n}", "{name}، النقطة {n}"),
    "step_to": ("Step to point {n}", "Avanza al punto {n}", "Avancer au point {n}", "Ziehe zu Punkt {n}", "Avance ao ponto {n}", "移到点 {n}", "बिंदु {n} पर चलें", "انتقل إلى النقطة {n}"),
    "jump_to": ("Jump to point {n}", "Salta al punto {n}", "Sauter au point {n}", "Springe zu Punkt {n}", "Salte ao ponto {n}", "跳到点 {n}", "बिंदु {n} पर कूदें", "اقفز إلى النقطة {n}"),
    "stop_button": ("End turn", "Terminar turno", "Terminer le tour", "Zug beenden", "Encerrar a vez", "结束回合", "बारी खत्म करें", "إنهاء الدور"),
}
FELLI_INSTRUCTIONS = (
    "Drag a ringed piece, or tap it and then a marked point. × marks a capture. After a jump, take another jump with that piece if offered, or choose End turn.",
    "Arrastra una ficha con aro o tócala y luego toca un punto marcado. × indica captura. Tras saltar, vuelve a saltar con esa ficha si puedes o elige Terminar turno.",
    "Glissez un pion cerclé, ou touchez-le puis touchez un point marqué. × signale une prise. Après un saut, sautez de nouveau avec ce pion si possible, ou touchez Terminer le tour.",
    "Ziehe einen markierten Stein oder tippe ihn und dann einen markierten Punkt an. × zeigt einen Schlag. Springe mit demselben Stein weiter, falls möglich, oder wähle Zug beenden.",
    "Arraste uma peça com aro ou toque nela e depois num ponto marcado. × indica captura. Após saltar, salte de novo com essa peça se puder ou escolha Encerrar a vez.",
    "拖动带圆环的棋子，或先点棋子再点标记的落点。× 表示吃子。跳吃后，同一棋子若能再跳，可以继续跳或选择结束回合。",
    "घेरे वाली गोटी खींचें, या पहले गोटी फिर चिह्नित बिंदु पर टैप करें। × पकड़ दिखाता है। कूदने के बाद उसी गोटी से फिर कूदें या बारी खत्म करें।",
    "اسحب قطعة محاطة بدائرة، أو اضغط عليها ثم على نقطة مميزة. تشير × إلى الأسر. بعد القفز، اقفز مجددًا بالقطعة نفسها إن أمكن أو اختر إنهاء الدور.",
)


def build_felli(package):
    strings = package["declarative_ui"]["strings"]
    for index, language in enumerate(LOCALES):
        table = strings if language == "en" else package["translations"][language]["client_strings"]
        for key in ("board_select", "board_turn", "board_wait"):
            table.pop(key, None)
        table.update({key: values[index] for key, values in FELLI_STRINGS.items()})
        if language != "en":
            package["translations"][language]["game_ui_rules"] = FELLI_INSTRUCTIONS[index]
    package["ui_instructions"] = FELLI_INSTRUCTIONS[0]

    width, height = 396, 472
    positions, edges = graph_geometry("felli", package, 5, 5)
    layout = dict(width=width, left=50, top=122, unit=74, positions=positions, edges=edges)
    background, panel = "#261d19", "#443125"
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "x": 10, "y": 66, "width": 376, "height": 395,
             "color": panel, "line_color": panel},
        ],
        "piece_types": {
            "ivory": {**piece("circle", 50, "#f4e3bd", "#4e3c26"), "action_outline": "ellipse"},
            "ebony": {**piece("circle", 50, "#241b18", "#f5d5a1"), "action_outline": "ellipse"},
            "ebony_rim": piece("circle", 54, "#ba9474"),
            "source": piece("circle", 61, "#93d0b0"),
            "selected": piece("circle", 68, "#ffd16d"),
            "socket": piece("circle", 10, "#c6a985"),
            "step": piece("circle", 28, "#93d0b0"),
            "jump": piece("circle", 38, "#ffd16d", "#392518"),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(layout)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n"
                   + (PACKAGES / "felli_ui.js").read_text(),
        "motion": {"move_ms": 350, "turn_pause_ms": 0},
    }


WYTHOFF_STRINGS = {
    "player": ("Player {n}", "Jugador {n}", "Joueur {n}", "Spieler {n}", "Jogador {n}", "玩家 {n}", "खिलाड़ी {n}", "اللاعب {n}"),
    "board_wait": ("{name} to move", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug", "Vez de {name}", "轮到{name}", "{name} की बारी", "دور {name}"),
    "piles": ("Pile A: {a}    Pile B: {b}", "Pila A: {a}    Pila B: {b}", "Pile A : {a}    Pile B : {b}", "Stapel A: {a}    Stapel B: {b}", "Pilha A: {a}    Pilha B: {b}", "A 堆：{a}    B 堆：{b}", "ढेर A: {a}    ढेर B: {b}", "الكومة A: ‏{a}    الكومة B: ‏{b}"),
    "goal": ("Take the last counter to win.", "Gana quien retire la última ficha.", "Prenez le dernier jeton pour gagner.", "Wer den letzten Stein nimmt, gewinnt.", "Ganha quem tirar a última peça.", "拿走最后一枚棋子即获胜。", "आखिरी गोटी लेने वाला जीतता है।", "يفوز من يأخذ آخر قطعة."),
    "prompt": ("Tap an amount. ↙ takes from both.", "Toca una cantidad. ↙ retira de ambas.", "Touchez une quantité. ↙ prend dans les deux piles.", "Tippe eine Anzahl an. ↙ nimmt von beiden Stapeln.", "Toque num valor. ↙ retira das duas pilhas.", "点击数字取子。↙ 从两堆取子。", "संख्या पर टैप करें। ↙ दोनों ढेरों से लेता है।", "اضغط على كمية. ↙ يأخذ من الكومتين."),
    "destination": ("{action}. Leaves A: {a}, B: {b}.", "{action}. Quedan A: {a}, B: {b}.", "{action}. Il reste A : {a}, B : {b}.", "{action}. Übrig bleiben A: {a}, B: {b}.", "{action}. Restam A: {a}, B: {b}.", "{action}。剩余 A：{a}，B：{b}。", "{action}। बचेंगे A: {a}, B: {b}।", "{action}. يتبقى A: ‏{a} وB: ‏{b}."),
    "last": ("Last move: {take}", "Última jugada: {take}", "Dernier coup : {take}", "Letzter Zug: {take}", "Última jogada: {take}", "上一步：{take}", "पिछली चाल: {take}", "آخر نقلة: {take}"),
}
WYTHOFF_INSTRUCTIONS = (
    "The diamond shows the current pile sizes. Tap a highlighted amount: left removes from A, down from B, and down-left removes that amount from each pile.",
    "El rombo indica el tamaño actual de las pilas. Toca una cantidad resaltada: a la izquierda se retira de A, hacia abajo de B y en diagonal abajo a la izquierda de ambas por igual.",
    "Le losange indique la taille des piles. Touchez une quantité en surbrillance : à gauche pour la pile A, en bas pour la pile B et en diagonale vers le bas à gauche pour les deux piles à la fois.",
    "Die Raute zeigt die aktuellen Stapelgrößen. Tippe eine markierte Anzahl an: nach links nimmst du von A, nach unten von B und diagonal nach links unten gleich viele von beiden.",
    "O losango indica o tamanho das pilhas. Toque num valor realçado: à esquerda retira de A, para baixo retira de B e, na diagonal para baixo e à esquerda, retira o mesmo número das duas pilhas.",
    "菱形表示两堆当前的数量。点击高亮数字：向左从 A 堆取，向下从 B 堆取，向左下方则从两堆各取相同数量。",
    "हीरा दोनों ढेरों की मौजूदा संख्या दिखाता है। चमकती संख्या पर टैप करें: बाईं ओर से A, नीचे से B और तिरछे बाएँ-नीचे से दोनों ढेरों से उतनी ही गोटियाँ हटती हैं।",
    "توضح الماسة حجم الكومتين. اضغط على رقم مميز: إلى اليسار تأخذ من A، وإلى الأسفل من B، وقطريًا إلى أسفل اليسار تأخذ الكمية نفسها من كل كومة.",
)
WYTHOFF_TIP = (
    "Take the last counter to win. Leaving your opponent with piles of 1 and 2 guarantees a win if you play perfectly.",
    "Gana quien retire la última ficha. Si dejas a tu rival pilas de 1 y 2 fichas, puedes asegurar la victoria con un juego perfecto.",
    "Prenez le dernier jeton pour gagner. Si vous laissez à votre adversaire des piles de 1 et 2 jetons, un jeu parfait vous garantit la victoire.",
    "Wer den letzten Stein nimmt, gewinnt. Lässt du deinem Gegner Stapel mit 1 und 2 Steinen, gewinnst du bei perfektem Spiel.",
    "Ganha quem tirar a última peça. Se deixar pilhas de 1 e 2 para o adversário, pode garantir a vitória jogando perfeitamente.",
    "拿走最后一枚棋子即获胜。把数量为 1 和 2 的两堆留给对手，只要应对正确，就一定能获胜。",
    "आखिरी गोटी लेने वाला जीतता है। विरोधी के लिए 1 और 2 गोटियों के ढेर छोड़ने पर सही चालों से जीत पक्की है।",
    "يفوز من يأخذ آخر قطعة. إذا تركت لخصمك كومتين فيهما قطعة وقطعتان، فستضمن الفوز إذا لعبت بلا أخطاء.",
)


def build_wythoff(package):
    old_strings = package["declarative_ui"]["strings"]
    unused = {"title", "board_turn", "board_position", "board_select"}
    strings = {key: value for key, value in old_strings.items() if key not in unused}
    strings.update({key: values[0] for key, values in WYTHOFF_STRINGS.items()})
    for index, locale in enumerate(LOCALES[1:], start=1):
        translated = package["translations"][locale]
        table = {key: value for key, value in translated["client_strings"].items() if key not in unused}
        table.update({key: values[index] for key, values in WYTHOFF_STRINGS.items()})
        translated["client_strings"] = table
        translated["game_ui_rules"] = WYTHOFF_INSTRUCTIONS[index]
        translated["tutorial_strings"] = {
            **walkthrough_strings(package, locale),
            "How to play": translated["tutorial_strings"]["How to play"],
            WYTHOFF_TIP[0]: WYTHOFF_TIP[index],
        }
    package["ui_instructions"] = WYTHOFF_INSTRUCTIONS[0]
    package["tutorial"] = {
        "text": WYTHOFF_TIP[0],
        "html": '<meta name="viewport" content="width=device-width, initial-scale=1">'
                f'<h1>How to play</h1><p>{WYTHOFF_TIP[0]}</p>',
    }
    width, height = 440, 738
    background, panel = "#192f31", "#253f40"
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "board", "kind": "free", "width": width, "height": height,
             "x": 0, "y": 0, "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "width": 392, "height": 568,
             "x": 37, "y": 135, "color": panel, "line_color": panel},
        ],
        "piece_types": {
            "goal": piece("circle", 34, "#315854", "#ecf4dd"),
            "current": piece("circle", 39, "#f4d696"),
            "take_a": {**piece("rect", 42, "#9ee0bf"), "font_size": 20},
            "take_b": {**piece("rect", 42, "#b6d8f1"), "font_size": 20},
            "take_both": {**piece("rect", 42, "#ddc9f4"), "font_size": 20},
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n"
                   + (PACKAGES / "wythoff_ui.js").read_text(),
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }


def build_petteia(package):
    localized = json.loads((PACKAGES / "locales" / "petteia_strings.json").read_text())
    for index, language in enumerate(LOCALES):
        if language == "en":
            original = package["declarative_ui"]["strings"]
        else:
            original = package["translations"][language]["client_strings"]
        strings = {key: value for key, value in original.items()
                   if key.startswith("server_") or key in {"board_turn", "board_wins", "board_draw", "board_finished"}}
        strings.update({key: values[index] for key, values in localized.items()})
        if language == "en":
            english = strings
        else:
            package["translations"][language]["client_strings"] = strings

    width, height = 480, 576
    background = "#242332"
    source = (PACKAGES / "petteia_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "width": width, "height": height, "x": 0, "y": 0,
             "color": background, "line_color": background},
        ],
        "piece_types": {
            "empty": piece("rect", 52, "#403d50"),
            "alternate": piece("rect", 52, "#555168"),
            "first": piece("circle", 37, "#ffdaa3"),
            "second": piece("circle", 37, "#c0d7e8"),
            "legal": piece("rect", 47, "#9abbad"),
            "selected": piece("rect", 50, "#ffda90"),
            "destination": piece("circle", 16, "#ffe4ac"),
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }


PONG_STRINGS = {
    "player": ("Player {n}", "Jugador {n}", "Joueur {n}", "Spieler {n}",
               "Jogador {n}", "玩家{n}", "खिलाड़ी {n}", "اللاعب {n}"),
    "turn": ("{mark} {name} to move", "Turno de {mark} {name}", "À {mark} {name} de jouer",
             "{mark} {name} ist am Zug", "Vez de {mark} {name}", "轮到 {mark} {name}",
             "{mark} {name} की बारी", "دور {mark} {name}"),
    "choose": ("Tap or drag a highlighted stone", "Toca o arrastra una ficha marcada",
               "Touchez ou glissez une pierre marquée", "Markierten Stein antippen oder ziehen",
               "Toque ou arraste uma peça marcada", "点击或拖动高亮的棋子",
               "चमकती गोटी पर टैप करें या उसे खींचें", "المس قطعة مميزة أو اسحبها"),
    "slide": ("Tap the highlighted empty point", "Toca el punto vacío marcado",
              "Touchez le point libre marqué", "Auf den markierten freien Punkt tippen",
              "Toque no ponto vazio marcado", "点击高亮的空点",
              "चमकते खाली बिंदु पर टैप करें", "المس النقطة الفارغة المميزة"),
    "blocked": ("The other player is blocked", "El rival se quedó sin jugadas",
                "L'adversaire est bloqué", "Die Gegenseite hat keinen Zug",
                "O adversário ficou sem jogadas", "对手无棋可走",
                "दूसरे खिलाड़ी की कोई चाल नहीं बची", "اللاعب الآخر بلا حركة"),
    "repeated": ("Same position three times", "La misma posición tres veces",
                 "Même position trois fois", "Dreimal dieselbe Stellung",
                 "A mesma posição três vezes", "同一局面出现三次",
                 "वही स्थिति तीन बार आई", "تكرر الوضع نفسه ثلاث مرات"),
    "last_slide": ("Last slide", "Último movimiento", "Dernier déplacement", "Letzter Zug",
                   "Última jogada", "上一步", "पिछली चाल", "آخر حركة"),
    "stone": ("{name}'s stone at point {n}", "Ficha de {name} en el punto {n}",
              "Pierre de {name} au point {n}", "Stein von {name} auf Punkt {n}",
              "Peça de {name} no ponto {n}", "{name} 的棋子，位于第 {n} 点",
              "{name} की गोटी, बिंदु {n} पर", "قطعة {name} عند النقطة {n}"),
}
PONG_INSTRUCTIONS = (
    "Drag a highlighted stone to the empty point, or tap the stone and then that point. The board marks the last slide.",
    "Arrastra una ficha marcada al punto vacío, o toca la ficha y después ese punto. El tablero marca la última jugada.",
    "Glissez une pierre marquée vers le point libre, ou touchez la pierre puis ce point. Le plateau indique le dernier déplacement.",
    "Ziehe einen markierten Stein auf den freien Punkt oder tippe erst den Stein und dann den Punkt an. Das Brett markiert den letzten Zug.",
    "Arraste uma peça marcada até o ponto vazio ou toque na peça e depois nesse ponto. O tabuleiro marca a última jogada.",
    "将高亮的棋子拖到空点，或先点击棋子再点击空点。棋盘会标出上一步。",
    "चमकती गोटी को खाली बिंदु तक खींचें या पहले गोटी और फिर उस बिंदु पर टैप करें। बोर्ड पिछली चाल दिखाता है।",
    "اسحب قطعة مميزة إلى النقطة الفارغة، أو المس القطعة ثم النقطة. يوضح اللوح آخر حركة.",
)


def build_pong_hau_ki(package):
    locales = {language: package["translations"][language]["client_strings"] for language in LOCALES[1:]}
    locales["en"] = package["declarative_ui"]["strings"]
    shared = ("board_wins", "board_draw", "board_finished", "board_position")
    for index, language in enumerate(LOCALES):
        strings = {key: value for key, value in locales[language].items()
                   if key == "title" or key.startswith("server_")}
        strings.update({key: STRINGS[key][index] for key in shared})
        strings.update({key: values[index] for key, values in PONG_STRINGS.items()})
        locales[language] = strings
        if language != "en":
            package["translations"][language]["client_strings"] = strings
            package["translations"][language]["game_ui_rules"] = PONG_INSTRUCTIONS[index]
    package["ui_instructions"] = PONG_INSTRUCTIONS[0]
    config = json.loads(package["server_code"].splitlines()[0].removeprefix("const CFG=").rstrip(";"))
    points = [{"x": 81 + x * 129, "y": 132 + y * 75} for x, y in config["positions"]]
    source = (PACKAGES / "pong_hau_ki_ui.js").read_text()
    width, height, background = 420, 405, "#27372e"
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": width, "height": height},
        "boards": [{"id": "board", "kind": "free", "width": width, "height": height,
                    "x": 0, "y": 0, "color": background, "line_color": background}],
        "piece_types": {
            "stone_0": piece("circle", 72, "#f7d9a1"),
            "stone_1": piece("circle", 72, "#b3e5d1"),
            "socket": piece("circle", 23, "#27372e"),
            "legal": piece("circle", 84, "#a3bc87"),
            "selected": piece("circle", 88, "#f8eea4"),
            "last": piece("circle", 94, "#dbad7b"),
        },
        "strings": locales["en"],
        "ui_code": f"const POINTS = {json.dumps(points)};\n"
                   f"const EDGES = {json.dumps(config['edges'])};\n"
                   f"const WORDS = {json.dumps(locales['en'], ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 240, "turn_pause_ms": 0},
    }


def build_adugo(package):
    width, height = 400, 614
    background, panel = "#382d25", "#503c2c"
    positions, edges = graph_geometry("adugo", package, 5, 7)
    points = [{"x": 40 + 80*x, "y": 90 + 72*y} for x, y in positions]
    strings = package["declarative_ui"]["strings"]

    def disc(size, color, **style):
        return dict(shape="circle", width=size, height=size, color=color, **style)

    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "width": width, "height": height,
             "x": 0, "y": 0, "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "width": 392, "height": 503,
             "x": 4, "y": 55, "color": panel, "line_color": panel},
        ],
        "piece_types": {
            "socket": disc(9, "#d3bf9f"),
            "jaguar": disc(54, "#ffd58d", font_size=30, text_color="#3d2616"),
            "dog": disc(54, "#c6d9b0", font_size=27, text_color="#263629"),
            "selectable": disc(63, "#769976"),
            "selected": disc(66, "#fff0ae"),
            "last_point": disc(68, "#77c7d0"),
            "capture": disc(36, "#ffc471", font_size=27, text_color="#38271d"),
            "destination": disc(24, "#e2f0ca", border_color="#788e63"),
        },
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
        "strings": strings,
        "ui_code": f"const POINTS = {json.dumps(points)};\n"
                   f"const EDGES = {json.dumps(edges)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n"
                   + (PACKAGES / "adugo_ui.js").read_text(),
    }


def build_dawsons_chess(package):
    width, height = 532, 322
    background = "#19232e"
    strings = package["declarative_ui"]["strings"]
    source = (PACKAGES / "dawsons_chess_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [{
            "id": "board", "kind": "free", "x": 0, "y": 0,
            "width": width, "height": height, "color": background, "line_color": background,
        }],
        "piece_types": {
            "light": piece("rect", 60, "#41586b"),
            "dark": piece("rect", 60, "#2c4051"),
            "red": piece("circle", 49, "#ffb5aa"),
            "blue": piece("circle", 49, "#b8d7ff"),
            "last": {**piece("rect", 58, "#ffffff19"), "border_color": "#aebecd"},
            "source": {**piece("rect", 56, "#ffffff08"), "border_color": "#dcebc9"},
            "selected": piece("rect", 58, "#f9df94"),
            "destination": piece("circle", 22, "#e7f6c8"),
            "capture": piece("rect", 58, "#ffd07c"),
        },
        "motion": {"move_ms": 300, "turn_pause_ms": 0},
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def build_teeko(package):
    width, height = 466, 582
    background = "#382b43"
    strings = package["declarative_ui"]["strings"]
    source = (PACKAGES / "teeko_ui.js").read_text()
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [{
            "id": "board", "kind": "free", "x": 0, "y": 0,
            "width": width, "height": height, "color": background, "line_color": background,
        }],
        "piece_types": {
            "cell": piece("rect", 75, "#54415d"),
            "socket": piece("circle", 9, "#ad97b3"),
            "destination": piece("circle", 30, "#d6f4b5"),
            "first": piece("circle", 54, "#e9c4e6"),
            "second": piece("circle", 54, "#cde7a7"),
            "source": piece("rect", 64, "#b3a0bd"),
            "selected": piece("rect", 73, "#ffe191"),
            "win": piece("rect", 73, "#ffe191"),
            "last": piece("circle", 12, "#ffd098"),
        },
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def build_lines_of_action(package):
    # The checked-in package holds the board and all eight string tables.
    package["declarative_ui"]["ui_code"] = (PACKAGES / "lines_of_action_ui.js").read_text()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=[*GAMES, *GRAPH_GAMES])
    args = parser.parse_args()
    source = (PACKAGES / "archived_abstract_ui.js").read_text()
    graph_source = (PACKAGES / "archived_classic_graph_ui.js").read_text()
    for kind in args.games:
        if kind not in GAMES and kind not in GRAPH_GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text())
        if kind == "adugo":
            build_adugo(package)
        elif kind == "achi":
            build_achi(package)
        elif kind == "cram":
            build_cram(package)
        elif kind == "chomp":
            build_chomp(package)
        elif kind == "col":
            build_col(package)
        elif kind == "snort":
            build_snort(package)
        elif kind == "hexapawn":
            build_hexapawn(package)
        elif kind == "toads_and_frogs":
            build_toads_and_frogs(package)
        elif kind == "wythoff":
            build_wythoff(package)
        elif kind == "felli":
            build_felli(package)
        elif kind == "nine_holes":
            build_nine_holes(package)
        elif kind == "picaria":
            build_picaria(package)
        elif kind == "petteia":
            build_petteia(package)
        elif kind == "pong_hau_ki":
            build_pong_hau_ki(package)
        elif kind == "teeko":
            build_teeko(package)
        elif kind == "tsoro_yematatu":
            build_tsoro(package)
        elif kind == "breakthrough":
            build_breakthrough(package)
        elif kind == "dawsons_chess":
            build_dawsons_chess(package)
        elif kind == "bagh_chal":
            build_bagh_chal(package)
        elif kind == "ultimate_tic_tac_toe":
            build_ultimate_tic_tac_toe(package)
        elif kind == "lines_of_action":
            build_lines_of_action(package)
        elif kind in GRAPH_GAMES:
            build_graph(kind, package, graph_source)
        else:
            build(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
