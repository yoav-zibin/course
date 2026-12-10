"""Rebuild chess and draughts presentations from the checked-in packages."""
import argparse
import base64
import json
import math
import re

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS as BOARD_STRINGS, piece

# Columns, rows. The remaining fields describe the archived move and piece encoding.
DRAUGHTS = {
    "armenian_draughts": (8, 8), "canadian_checkers": (12, 12), "czech_draughts": (8, 8),
    "frisian_draughts": (10, 10), "italian_draughts": (8, 8), "malaysian_checkers": (8, 8),
    "pool_checkers": (8, 8), "russian_draughts": (8, 8), "turkish_draughts": (8, 8),
    "dameo": (8, 8),
}
LETTER_CHESS = {
    "alice_chess": (8, 8), "atomic_chess": (8, 8), "capablanca_chess": (10, 8),
    "chess960": (8, 8), "courier_chess": (12, 8), "cylinder_chess": (8, 8),
    "extinction_chess": (8, 8), "grand_chess": (10, 10),
    "horde_chess": (8, 8), "king_of_the_hill": (8, 8), "losing_chess": (8, 8),
    "marseillais_chess": (8, 8), "monochromatic_chess": (8, 8),
    "progressive_chess": (8, 8),
    "circular_chess": (8, 8), "embassy_chess": (10, 8), "hexagonal_chess": (11, 11),
    "kriegspiel": (8, 8), "three_minute_chess": (8, 8), "los_alamos_chess": (6, 6), "omega_chess": (12, 12), "three_check_chess": (8, 8),
}
# Gothic chess, Minichess and Madrasi chess have dedicated presentations in their packages.
NUMERIC_CHESS = {
    "chancellor_chess": (9, 9), "circe_chess": (8, 8), "dunsanys_chess": (8, 8),
    "maharajah_and_the_sepoys": (8, 8), "seirawan_chess": (8, 8),
}
# Halma has a dedicated presentation in its package.
OTHER_BOARDS = {
    "bashni": (8, 8), "game_of_the_amazons": (10, 10),
    "kharbaga": (5, 5), "terrace": (8, 8), "epaminondas": (14, 12), "gess": (20, 20),
    "focus": (8, 8), "yote": (6, 5), "ploy": (9, 9), "agon": (11, 11),
    "bagh_bandi": (5, 5), "fox_and_geese": (7, 7), "fox_and_geese_orthogonal": (7, 7), "kamisado": (8, 8), "bizingo": (13, 12), "khet": (10, 8),
}
DRAW_CONTROLS = {"los_alamos_chess": "los", "three_check_chess": "three"}
GEOMETRY = {"circular_chess": "ring", "hexagonal_chess": "hex", "agon": "hex"}
GAMES = {**DRAUGHTS, **LETTER_CHESS, **NUMERIC_CHESS, **OTHER_BOARDS}
TEXT = {
    **{key: BOARD_STRINGS[key] for key in ("board_turn", "board_wait", "board_wins", "board_draw", "board_finished")},
    "chess_origin": ("Select piece on {square}", "Seleccionar pieza en {square}", "Choisir la pièce en {square}", "Figur auf {square} auswählen", "Selecionar peça em {square}", "选择 {square} 上的棋子", "{square} की गोटी चुनें", "حدد القطعة على {square}"),
    "chess_destination": ("Move to {square}", "Mover a {square}", "Déplacer en {square}", "Nach {square} ziehen", "Mover para {square}", "移到 {square}", "{square} पर चलें", "انتقل إلى {square}"),
    "chess_promote": ("Promote to {piece}", "Coronar a {piece}", "Promouvoir en {piece}", "In {piece} umwandeln", "Promover a {piece}", "升变为 {piece}", "{piece} में पदोन्नति", "رقِّ إلى {piece}"),
    "chess_play": ("Play move", "Jugar movimiento", "Jouer le coup", "Zug spielen", "Jogar lance", "落子", "चाल चलें", "العب النقلة"),
    "chess_continue": ("Choose the next landing square", "Elige la siguiente casilla de llegada", "Choisissez la prochaine case d’arrivée", "Wähle das nächste Landefeld", "Escolha a próxima casa de chegada", "选择下一个落点", "अगला उतरने का खाना चुनें", "اختر مربع الهبوط التالي"),
    "chess_reset": ("Clear selection", "Borrar selección", "Effacer la sélection", "Auswahl aufheben", "Limpar seleção", "清除选择", "चयन हटाएँ", "امسح التحديد"),
}
AMAZON_INSTRUCTIONS = (
    "Select a queen, choose where she lands, then shoot an arrow at a highlighted square.",
    "Elige una reina, su casilla de destino y la casilla resaltada a la que disparará.",
    "Choisissez une reine, sa case d’arrivée, puis la case en surbrillance où tirer.",
    "Wähle eine Dame, ihr Zielfeld und dann ein markiertes Feld für den Pfeil.",
    "Escolha uma rainha, a casa de destino e a casa destacada para disparar a flecha.",
    "选择一枚女王，选定落点，再向高亮格射箭。",
    "एक रानी चुनें, उसका गंतव्य चुनें, फिर चमकते खाने पर तीर चलाएँ।",
    "اختر ملكة ثم اختر مربع انتقالها وأطلق السهم على مربع مميز.",
)
ARROW_LABEL = ("Shoot at {square}", "Disparar a {square}", "Tirer sur {square}", "Auf {square} schießen",
               "Disparar para {square}", "向 {square} 射箭", "{square} पर तीर चलाएँ", "أطلق السهم على {square}")
ARROW_PROMPT = ("Choose the arrow’s target", "Elige el blanco de la flecha", "Choisissez la cible de la flèche",
                "Wähle das Ziel des Pfeils", "Escolha o alvo da flecha", "选择射箭目标",
                "तीर का निशाना चुनें", "اختر هدف السهم")
AGON_TEXT = {
    "enter_guard": ("Return a guard", "Volver con un guardia", "Rentrer un garde", "Wache einsetzen",
                    "Voltar com um guarda", "放回卫兵", "रक्षक वापस रखें", "أعد حارسًا"),
    "enter_queen": ("Return the queen", "Volver con la reina", "Rentrer la reine", "Dame einsetzen",
                    "Voltar com a rainha", "放回女王", "रानी वापस रखें", "أعد الملكة"),
    "removed_agon": ("{name} · Guards {guards} · Queen {queen}", "{name} · Guardias {guards} · Reina {queen}",
                      "{name} · Gardes {guards} · Reine {queen}", "{name} · Wachen {guards} · Dame {queen}",
                      "{name} · Guardas {guards} · Rainha {queen}", "{name} · 卫兵 {guards} · 女王 {queen}",
                      "{name} · रक्षक {guards} · रानी {queen}", "{name} · الحراس {guards} · الملكة {queen}"),
}
ROTATION_TEXT = {
    "ploy_turn": ("Rotate {degrees}°", "Girar {degrees}°", "Tourner de {degrees}°", "Um {degrees}° drehen",
                  "Girar {degrees}°", "旋转 {degrees}°", "{degrees}° घुमाएँ", "أدر {degrees}°"),
    "ploy_move_turn": ("Move and rotate {degrees}°", "Mover y girar {degrees}°", "Déplacer et tourner de {degrees}°",
                       "Ziehen und um {degrees}° drehen", "Mover e girar {degrees}°", "移动并旋转 {degrees}°",
                       "चलें और {degrees}° घुमाएँ", "حرّك وأدر {degrees}°"),
}
PLACEMENT_TEXT = {
    "reserve_count": ("{name} · Reserve {count}", "{name} · Reserva {count}", "{name} · Réserve {count}",
                      "{name} · Reserve {count}", "{name} · Reserva {count}", "{name} · 储备 {count}",
                      "{name} · भंडार {count}", "{name} · الاحتياط {count}"),
    "place_reserve": ("Place from reserve", "Colocar de la reserva", "Placer une réserve", "Reserve einsetzen",
                      "Posicionar da reserva", "部署储备棋子", "भंडार से रखें", "ضع قطعة من الاحتياط"),
    "place_at": ("Place at {square}", "Colocar en {square}", "Placer en {square}", "Auf {square} setzen",
                 "Colocar em {square}", "在 {square} 落子", "{square} पर रखें", "ضع قطعة على {square}"),
    "remove_at": ("Remove the piece on {square}", "Retirar la ficha de {square}", "Retirer la pièce en {square}",
                  "Stein auf {square} entfernen", "Retirar a peça em {square}", "移除 {square} 上的棋子",
                  "{square} की गोटी हटाएँ", "أزل القطعة على {square}"),
    "remove_prompt": ("Choose one more opposing piece to take", "Elige otra ficha rival para retirar",
                      "Choisissez une autre pièce adverse à prendre", "Wähle einen weiteren gegnerischen Stein",
                      "Escolha mais uma peça adversária", "再选择一枚对方棋子吃掉",
                      "पकड़ने के लिए विरोधी की एक और गोटी चुनें", "اختر قطعة أخرى للخصم لتأخذها"),
}
RESIGN = ("Confirm resignation", "Confirmar abandono", "Confirmer l’abandon", "Aufgabe bestätigen", "Confirmar desistência", "确认认输", "हार मानने की पुष्टि करें", "أكّد الاستسلام")
THREE_CHECK_TEXT = {
    "white_turn": ("White to move", "Juegan las blancas", "Trait aux blancs", "Weiß am Zug", "Brancas jogam", "白方走棋", "सफ़ेद की चाल", "دور الأبيض"),
    "black_turn": ("Black to move", "Juegan las negras", "Trait aux noirs", "Schwarz am Zug", "Pretas jogam", "黑方走棋", "काले की चाल", "دور الأسود"),
    "white_wins": ("White wins", "Ganan las blancas", "Les blancs gagnent", "Weiß gewinnt", "Brancas vencem", "白方获胜", "सफ़ेद जीता", "فاز الأبيض"),
    "black_wins": ("Black wins", "Ganan las negras", "Les noirs gagnent", "Schwarz gewinnt", "Pretas vencem", "黑方获胜", "काला जीता", "فاز الأسود"),
    "pick_piece": ("Select a marked piece", "Elige una pieza marcada", "Choisissez une pièce marquée", "Wähle eine markierte Figur", "Escolha uma peça marcada", "选择标记的棋子", "निशान लगी गोटी चुनें", "اختر قطعة عليها علامة"),
    "pick_square": ("Select a marked square", "Elige una casilla marcada", "Choisissez une case marquée", "Wähle ein markiertes Feld", "Escolha uma casa marcada", "选择标记的格子", "निशान लगा खाना चुनें", "اختر مربعًا عليه علامة"),
    "pick_promotion": ("Choose a promotion piece", "Elige la pieza de promoción", "Choisissez la pièce de promotion", "Wähle die Umwandlungsfigur", "Escolha a peça da promoção", "选择升变棋子", "पदोन्नति की गोटी चुनें", "اختر قطعة الترقية"),
    "cancel_draw_offer": ("Cancel draw offer", "Cancelar oferta de tablas", "Annuler l’offre de nulle", "Remisangebot zurücknehmen", "Cancelar oferta de empate", "取消和棋提议", "ड्रॉ का प्रस्ताव रद्द करें", "ألغِ عرض التعادل"),
    "cancel_resign": ("Keep playing", "Seguir jugando", "Continuer à jouer", "Weiterspielen", "Continuar a jogar", "继续下棋", "खेलते रहें", "تابع اللعب"),
    "promote_q": ("Queen", "Dama", "Dame", "Dame", "Dama", "后", "रानी", "وزير"),
    "promote_r": ("Rook", "Torre", "Tour", "Turm", "Torre", "车", "हाथी", "رخ"),
    "promote_b": ("Bishop", "Alfil", "Fou", "Läufer", "Bispo", "象", "ऊँट", "فيل"),
    "promote_n": ("Knight", "Caballo", "Cavalier", "Springer", "Cavalo", "马", "घोड़ा", "حصان"),
}
CHESS_INSTRUCTIONS = (
    "Tap one of your pieces, then tap a highlighted square. If the move promotes, choose the new piece.",
    "Toca una de tus piezas y luego una casilla resaltada. Si hay promoción, elige la nueva pieza.",
    "Touchez une de vos pièces, puis une case en surbrillance. En cas de promotion, choisissez la nouvelle pièce.",
    "Tippe auf eine deiner Figuren und dann auf ein markiertes Feld. Wähle bei einer Umwandlung die neue Figur.",
    "Toque numa das suas peças e depois numa casa destacada. Se houver promoção, escolha a nova peça.",
    "点击己方棋子，再点击高亮格。如果发生升变，请选择新的棋子。",
    "अपनी किसी गोटी पर टैप करें, फिर चमकते खाने पर टैप करें। पदोन्नति हो तो नई गोटी चुनें।",
    "اضغط على إحدى قطعك ثم على مربع مميز. إذا أدت النقلة إلى ترقية، اختر القطعة الجديدة.",
)
DRAUGHTS_INSTRUCTIONS = (
    "Tap a piece, then follow the highlighted landings. A capture sequence is played together after the last landing.",
    "Toca una ficha y sigue las casillas resaltadas. La secuencia de capturas se juega al llegar a la última casilla.",
    "Touchez un pion, puis suivez les cases en surbrillance. La séquence de prises est jouée à la dernière case.",
    "Tippe auf einen Stein und folge den markierten Landefeldern. Die Schlagfolge wird nach dem letzten Feld gespielt.",
    "Toque numa peça e siga as casas destacadas. A sequência de capturas é jogada após a última casa.",
    "点击己方棋子，再依次点击高亮落点。到达最后一格后会一次完成整段连吃。",
    "गोटी पर टैप करके चमकते उतरने के खानों का अनुसरण करें। आखिरी खाने पर पूरी पकड़-श्रृंखला खेली जाती है।",
    "اضغط على قطعة ثم اتبع مربعات الهبوط المميزة. تُنفذ سلسلة الأسر بعد الهبوط الأخير.",
)


def rebuild_bizingo(package):
    unit = 42
    altitude = unit * math.sqrt(3) / 2
    width, height = 11 * unit, 11 * altitude
    removed = {
        side: set(json.loads(re.search(r"^const REMOVED_" + side + r" = new Set\((.*)\);$",
                                       package["server_code"], re.M)[1]))
        for side in ("UP", "DOWN")
    }
    cells, triangles = [], []
    for j in range(13):
        for i in range(13 - j):
            for up in (True, False):
                if f"{i},{j}" in removed["UP" if up else "DOWN"] or not up and i + j > 11:
                    continue
                x = (i + j / 2 + (.5 if up else 1) - 1) * unit
                y = (11 - j - (1 if up else 2) / 3) * altitude
                cells.append({"x": round(x, 3), "y": round(y, 3), "up": up})
                sign = 1 if up else -1
                points = (f"{x:.3f},{y - sign * altitude * 2 / 3:.3f} "
                          f"{x - unit / 2:.3f},{y + sign * altitude / 3:.3f} "
                          f"{x + unit / 2:.3f},{y + sign * altitude / 3:.3f}")
                color = "#9aafba" if up else "#f2d8ab"
                triangles.append(f'<polygon points="{points}" fill="{color}" stroke="#435963" stroke-width="1.2"/>')
    if len(cells) != 157:
        raise ValueError("Unexpected Bizingo board size")
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}">'
           + "".join(triangles) + "</svg>")
    spec = package["declarative_ui"]
    spec["viewport"] = {"width": 494, "height": 558, "camera_controls": True}
    spec["boards"] = [
        {"id": "background", "kind": "free", "x": 0, "y": 0,
         "width": 494, "height": 558, "color": "#22313a"},
        {"id": "board_0", "kind": "free", "x": 16, "y": 94,
         "width": width, "height": height, "color": "#22313a", "background_asset": "triangles"},
    ]
    spec["assets"] = {"triangles": {
        "media_type": "image/svg+xml",
        "uri": "data:image/svg+xml;base64," + base64.b64encode(svg.encode()).decode(),
        "width": width, "height": height,
    }}
    spec["piece_types"] = {
        side: {"shape": "circle", "width": 25, "height": 25, "color": color,
               "border_color": border, "font_size": 17, "text_color": star}
        for side, color, border, star in (
            ("light_man", "#fff4dc", "#6f492c", "#735019"),
            ("dark_man", "#243e50", "#d3e8f4", "#ffdd8a"),
        )
    }
    reducer = (PACKAGES / "bizingo_ui.js").read_text(encoding="utf-8")
    spec["ui_code"] = (f"const CELLS = {json.dumps(cells, separators=(',', ':'))};\n"
                       f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False)};\n\n" + reducer)


def rebuild_extinction_chess(package):
    presentation = package["declarative_ui"]
    presentation["viewport"]["height"] = 736
    presentation["boards"][0]["height"] = 736
    presentation["boards"][1]["y"] = 122
    types = presentation["piece_types"]
    presentation["piece_types"] = {
        "chess_piece": types["chess_piece"],
        "selected": piece("rect", 67, "#f2ce76"),
        "movable": piece("rect", 65, "#75bdae"),
        "last_square": piece("rect", 65, "#cc9d52"),
        "capture": piece("rect", 67, "#a63b39"),
        "hint": piece("circle", 23, "#203a35"),
    }
    words = json.dumps(presentation["strings"], ensure_ascii=False, sort_keys=True)
    source = (PACKAGES / "extinction_chess_ui.js").read_text(encoding="utf-8")
    presentation["ui_code"] = f"const WORDS = {words};\n\n" + source


def rebuild_fox_and_geese_orthogonal(package):
    kind = "fox_and_geese_orthogonal"
    package["server_code"] = (PACKAGES / f"{kind}_server.js").read_text(encoding="utf-8")
    spec = package["declarative_ui"]
    points = re.search(r"^const POINTS = (\[.*?^\]);", package["server_code"], re.MULTILINE | re.DOTALL)[1]
    locations = json.loads(re.sub(r",\s*]", "]", points))
    links = [(a, b) for a, (r, c) in enumerate(locations)
             for b, (t, f) in enumerate(locations) if a < b and abs(t - r) + abs(f - c) == 1]
    board = next(board for board in spec["boards"] if board["id"] == "board_0")
    settings = {"x": board["x"], "y": board["y"], "locations": locations, "links": links}
    reducer = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
    spec["ui_code"] = (f"const BOARD = {json.dumps(settings)};\n"
                       f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False)};\n\n" + reducer)


def rebuild_yote(package):
    locales = json.loads((PACKAGES / "locales/yote.json").read_text(encoding="utf-8"))
    ui = package["declarative_ui"]
    original_strings = ui["strings"]
    retained = {
        "title", "board_wins", "board_draw", "board_finished", "chess_origin",
        "chess_destination", "chess_reset", "place_at", "remove_at", "remove_prompt",
    }
    for locale, words in locales.items():
        translation = package["translations"].get(locale)
        previous = original_strings if locale == "en" else translation["client_strings"]
        strings = {key: value for key, value in previous.items() if key in retained or key.startswith("server_")}
        strings.update({key: value for key, value in words.items() if key != "game_ui_rules"})
        if locale == "en":
            ui["strings"] = strings
            package["ui_instructions"] = words["game_ui_rules"]
        else:
            translation.update(client_strings=strings, game_ui_rules=words["game_ui_rules"])

    ui["viewport"] = {"width": 420, "height": 460, "camera_enabled": False}
    background, board = ui["boards"]
    background.update(width=420, height=460, color="#172d2b", line_color="#172d2b")
    board.update(x=18, y=98, width=384, height=320, color="#b49971",
                 alternate_color="#746950", line_color="#443e32")
    ui["piece_types"] = {
        "light_man": piece("circle", 47, "#f7dba2"),
        "dark_man": piece("circle", 47, "#2c3041"),
        "source": piece("circle", 58, "#8ae6d4"),
        "selected": piece("circle", 60, "#ffdb83"),
        "place": piece("circle", 12, "#f9edcd"),
        "step": piece("circle", 32, "#8ae6d4"),
        "jump": piece("circle", 40, "#ffdb83"),
        "remove": piece("circle", 38, "#ffad91"),
        "last": piece("rect", 61, "#5a9285"),
        "captured": piece("circle", 29, "#ffc5a8"),
    }
    ui["piece_types"]["dark_man"].update(text_color="#f4dbab", font_size=23)
    ui["piece_types"]["jump"].update(font_size=23)
    ui["piece_types"]["remove"].update(font_size=24)
    ui["ui_code"] = "const WORDS = " + json.dumps(ui["strings"], ensure_ascii=False) + ";\n\n" + (
        PACKAGES / "yote_ui.js").read_text(encoding="utf-8")
    package["server_code"] = (PACKAGES / "yote_server.js").read_text(encoding="utf-8")
    tests = package["unit_tests"]
    for schema in ("state_schema", "view_schema"):
        tests[schema]["properties"]["last_move"] = tests["move_schema"]
    for case in tests["cases"]:
        for field in ("expected_state", "expected_view_of_mover", "expected_view_of_other"):
            case[field]["last_move"] = case["move"]


def rebuild(kind, package, source, assets):
    if kind == "omega_chess":
        rebuild_omega_chess(package)
        return
    if kind == "yote":
        rebuild_yote(package)
        return
    if kind == "fox_and_geese_orthogonal":
        rebuild_fox_and_geese_orthogonal(package)
        return
    if kind == "extinction_chess":
        rebuild_extinction_chess(package)
        return
    if kind in {"atomic_chess", "chess960", "capablanca_chess", "chancellor_chess", "cylinder_chess", "italian_draughts", "malaysian_checkers", "marseillais_chess", "progressive_chess", "russian_draughts"}:
        spec = package["declarative_ui"]
        package["server_code"] = (PACKAGES / f"{kind}_server.js").read_text(encoding="utf-8")
        reducer = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
        spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False)};\n\n" + reducer
        return
    if kind in {"canadian_checkers", "czech_draughts"}:
        spec = package["declarative_ui"]
        reducer = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
        spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False)};\n\n" + reducer
        return
    if kind == "terrace":
        spec = package["declarative_ui"]
        reducer = (PACKAGES / "terrace_ui.js").read_text(encoding="utf-8")
        spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False, sort_keys=True)};\n\n" + reducer
        return
    if kind == "embassy_chess":
        spec = package["declarative_ui"]
        reducer = (PACKAGES / "embassy_chess_ui.js").read_text(encoding="utf-8")
        spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False)};\n\n" + reducer
        return
    if kind == "bizingo":
        rebuild_bizingo(package)
        return
    if kind in {"armenian_draughts", "circe_chess", "maharajah_and_the_sepoys"}:
        package["server_code"] = (PACKAGES / f"{kind}_server.js").read_text(encoding="utf-8")
    if kind in {"armenian_draughts", "bagh_bandi", "game_of_the_amazons", "khet", "kharbaga", "circe_chess", "losing_chess", "seirawan_chess", "los_alamos_chess", "ploy", "turkish_draughts", "monochromatic_chess", "kriegspiel", "maharajah_and_the_sepoys"}:
        spec = package["declarative_ui"]
        reducer = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
        spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False)};\n\n" + reducer
        return
    if kind == "epaminondas":
        spec = package["declarative_ui"]
        reducer = (PACKAGES / "epaminondas_ui.js").read_text(encoding="utf-8")
        spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False)};\n\n" + reducer
        return
    if kind == "kamisado":
        spec = package["declarative_ui"]
        reducer = (PACKAGES / "kamisado_ui.js").read_text(encoding="utf-8")
        spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False, sort_keys=True)};\n\n" + reducer
        return
    columns, rows = GAMES[kind]
    mode = ("draughts" if kind in DRAUGHTS else "numeric" if kind in NUMERIC_CHESS else
            "amazons" if kind == "game_of_the_amazons" else "tower" if kind == "bashni" else "letters")
    if kind in {"gess", "focus", "yote", "ploy", "agon", "bagh_bandi", "fox_and_geese", "kamisado", "bizingo", "khet"}:
        mode = kind
    geometry = GEOMETRY.get(kind)
    unit = 39 if geometry == "ring" else min(72, 552 // columns)
    board_width = 552 if geometry == "ring" else columns * unit
    board_height = 552 if geometry == "ring" else rows * unit
    width = board_width + 48
    tables = [{"x": 25, "y": 95}]
    if kind == "three_check_chess":
        tables[0]["y"] = 118
    if kind == "alice_chess":
        tables.append({"x": 25, "y": 95 + rows * unit + 57})
    height = tables[-1]["y"] + board_height + (80 if kind in {"focus", "yote", "agon", "kamisado", "bagh_bandi", "fox_and_geese", "bizingo", "khet"} else 56)
    colors = ("#e1be91", "#73515b") if mode == "draughts" else ("#dbc6a4", "#526c6b")
    if mode == "ploy":
        colors = ("#d8c8a1", "#7d826a")
    if mode == "amazons":
        colors = ("#dccaa2", "#527767")
    boards = [
        {"id": "background", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
         "color": "#26313b", "line_color": "#26313b"},
        *({"id": f"board_{i}", "kind": "free" if geometry or mode in {"lattice", "focus", "fox_and_geese", "bagh_bandi", "bizingo"} else "grid", **table,
           "width": board_width, "height": board_height,
           **({"color": "#26313b", "line_color": "#26313b"} if geometry or mode in {"focus", "bizingo"} else
              {"color": "#c6ab83", "line_color": "#735e54"} if mode in {"lattice", "fox_and_geese", "bagh_bandi"} else
              {"rows": rows, "columns": columns, "color": colors[0], "alternate_color": colors[1],
               "line_color": "#405150"})} for i, table in enumerate(tables)),
    ]
    types = {
        "selected": piece("rect", unit - 2, "#f2ce76"),
        "hint": piece("circle", unit * 0.72, "#adcab8"),
        **({"arrow_block": piece("rect", unit * 0.68, "#4e3331", "#f2bc79")} if mode == "amazons" else {}),
        "void": piece("rect", unit, "#26313b"),
        "light_man": piece("circle", unit * 0.73, "#f7dba2", "#3d2d2e"),
        "dark_man": piece("circle", unit * 0.73, "#352e42", "#f7e1ad"),
        "white_fairy": piece("circle", unit * 0.72, "#f5e8c8", "#292b35"),
        "black_fairy": piece("circle", unit * 0.72, "#2d3042", "#f8e3b2"),
        "chess_piece": {"shape": "image", "width": unit * 0.92, "height": unit * 0.92},
    }
    if kind == "three_check_chess":
        types.update({
            "recent_square": piece("rect", unit - 2, "#dbbb69"),
            "checked_square": piece("rect", unit - 2, "#fa9087"),
            "source_dot": piece("circle", unit * .21, "#f6c65b"),
            "target_dot": piece("circle", unit * .24, "#fdf8df"),
            "target_outline": piece("circle", unit * .36, "#11323e"),
        })
    if mode == "khet":
        types.update({
            "silver_edge": piece("rect", unit, "#98b3b5"), "red_edge": piece("rect", unit, "#a47471"),
            "silver_piece": piece("rect", unit * .68, "#ced7cc", "#3b484a"),
            "red_piece": piece("rect", unit * .68, "#a95355", "#f8dc9f"),
            "facing": {**piece("circle", unit * .28, "#f2d58f", "#343043"), "font_size": 15},
            "hit": piece("circle", unit * .45, "#e88b7b", "#ffe5b0"),
        })
    if mode == "bizingo":
        types.update({
            "light_man": piece("circle", unit * .54, "#eed194", "#342e3a"),
            "dark_man": piece("circle", unit * .54, "#526874", "#eed194"),
            "selected": piece("circle", unit * .70, "#f1ce79"),
            "hint": piece("circle", unit * .43, "#a4e1be"),
        })
    if mode == "kamisado":
        colors = ("#a18168", "#81956a", "#b96a69", "#d2b870", "#c78f9b", "#977aaf", "#7296b6", "#bf9368")
        types.update({f"tower_tile_{i}": piece("rect", unit, color) for i, color in enumerate(colors)})
        types.update({f"tower_dot_{i}": piece("circle", unit * .38, color, "#efe4cc")
                      for i, color in enumerate(colors)})
    if mode == "agon":
        types["throne"] = piece("hex", unit, "#d8a967", "#775f57")
    if mode == "ploy":
        types.update({"ploy_green": piece("circle", unit * .73, "#366f5b", "#e8d7a7"),
                      "ploy_red": piece("circle", unit * .73, "#a45154", "#f5d7ab"),
                      "ploy_needle": piece("circle", unit * .11, "#f9dc9b", "#3b5148")})
    if mode == "gess":
        types.update({
            "footprint": piece("rect", unit - 1, "#c4ce96"),
            "margin": piece("rect", unit, "#43545a"),
        })
    if mode == "focus":
        types.update({"focus_light": piece("rect", unit, "#d8bf99"), "focus_dark": piece("rect", unit, "#778973")})
    selector = package["declarative_ui"]["strings"]
    retained = sorted(key for key in selector if kind in DRAW_CONTROLS or kind == "three_minute_chess" or mode in {"ploy", "kamisado", "bagh_bandi", "fox_and_geese", "bizingo", "khet"} or key.startswith("server_") or key == "title")
    if kind == "three_check_chess":
        retained = [key for key in retained if key not in THREE_CHECK_TEXT]
    instructions = DRAUGHTS_INSTRUCTIONS if mode in {"draughts", "tower"} else CHESS_INSTRUCTIONS
    if mode == "amazons":
        instructions = AMAZON_INSTRUCTIONS
    for i, loc in enumerate(LOCALES):
        previous = selector if loc == "en" else package["translations"][loc]["client_strings"]
        strings = {key: previous[key] for key in retained}
        strings.update({key: variants[i] for key, variants in TEXT.items()})
        if kind in DRAW_CONTROLS:
            strings["chess_resign_confirm"] = RESIGN[i]
        if kind == "three_check_chess":
            strings.update({key: variants[i] for key, variants in THREE_CHECK_TEXT.items()})
        if mode == "amazons":
            strings.update(arrow_target=ARROW_LABEL[i], arrow_prompt=ARROW_PROMPT[i])
        if mode == "ploy":
            strings.update({key: words[i] for key, words in ROTATION_TEXT.items()})
        if mode == "agon":
            strings.update({key: words[i] for key, words in AGON_TEXT.items()})
        if mode in {"focus", "yote", "agon"}:
            strings.update({key: words[i] for key, words in PLACEMENT_TEXT.items()})
        if loc == "en":
            source_strings = strings
        else:
            package["translations"][loc]["client_strings"] = strings
            if mode not in {"ploy", "kamisado", "bagh_bandi", "fox_and_geese", "bizingo", "khet"}:
                package["translations"][loc]["game_ui_rules"] = instructions[i]
    if mode not in {"ploy", "kamisado", "bagh_bandi", "fox_and_geese", "bizingo", "khet"}:
        package["ui_instructions"] = instructions[0]
    settings = {"mode": mode, "columns": columns, "rows": rows, "unit": unit,
                "reverseRanks": mode in {"letters", "ploy"}, "tables": tables, "height": height}
    if kind == "three_minute_chess":
        settings["clock"] = True
    if mode == "khet":
        settings["rotations"] = True
    if mode == "ploy":
        settings["rotations"] = True
        settings["directions"] = {
            "C": [[0, 2, 4, 6]], "L": [[0, 1, 7], [0, 2, 6], [1, 4, 7]],
            "P": [[0, 1], [1, 7], [0, 4]], "S": [[0]],
        }
    if mode == "fox_and_geese":
        points = re.search(r"^const POINTS = (\[.*?^\]);", package["server_code"], re.MULTILINE | re.DOTALL)[1]
        settings["locations"] = json.loads(re.sub(r",\s*]", "]", points))
    if mode in {"fox_and_geese", "bagh_bandi"}:
        coords = settings.get("locations", [(r, c) for r in range(rows) for c in range(columns)])
        links = []
        for a, (r, c) in enumerate(coords):
            for b in range(a + 1, len(coords)):
                t, f = coords[b]
                orthogonal = abs(t - r) + abs(f - c) == 1
                diagonal = abs(t - r) == abs(f - c) == 1
                diagonal_links = (r + c) % 2 == 0 if mode == "bagh_bandi" else all(2 <= x <= 4 for x in (r, c, t, f))
                if orthogonal or diagonal and diagonal_links:
                    links.append((a, b))
        settings["links"] = links
    if mode == "focus":
        settings["locations"] = json.loads(re.search(r"^const SQ_RC = (\[.*?^\]);",
                                                         package["server_code"], re.MULTILINE | re.DOTALL)[1])
    if mode in {"focus", "yote", "agon"}:
        settings["placement"] = True
    if geometry:
        settings["geometry"] = geometry
        shape = "circle" if geometry == "ring" else "hex"
        types.update({f"surface_{i}": piece(shape, unit, color)
                      for i, color in enumerate(("#d6c2a0", "#637872", "#9a715f"))})
    if kind in DRAW_CONTROLS:
        settings["drawControls"] = DRAW_CONTROLS[kind]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": columns >= 10 or len(tables) > 1},
        "boards": boards, "piece_types": types,
        "assets": assets if mode in {"amazons", "numeric", "letters"} else {},
        "strings": source_strings,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(source_strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 240, "turn_pause_ms": 0},
    }


def rebuild_omega_chess(package):
    ui = package["declarative_ui"]
    ui["viewport"].update(height=694)
    background, board = ui["boards"]
    background.update(height=694)
    board.update(y=113, color="#55716b", alternate_color="#dbc6a4")
    types = ui["piece_types"]
    for unused in ("light_man", "dark_man"):
        types.pop(unused, None)
    types.update(
        selected=piece("rect", 46, "#f6d77c"),
        hint={**piece("circle", 15, "#123b37"), "border_color": "#f0faec"},
        capture={**piece("rect", 43, "#00000000"), "border_color": "#073b32"},
        source={**piece("circle", 11, "#b5f6d7"), "border_color": "#15342d"},
        last=piece("rect", 46, "#96b3ac"),
        check=piece("rect", 46, "#e18d7d"),
    )
    ui["ui_code"] = "const WORDS = " + json.dumps(ui["strings"], ensure_ascii=False) + ";\n\n" + (
        PACKAGES / "omega_chess_ui.js").read_text(encoding="utf-8")
    package["server_code"] = (PACKAGES / "omega_chess_server.js").read_text(encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    assets = json.loads((PACKAGES / "chess.json").read_text(encoding="utf-8"))["declarative_ui"]["assets"]
    source = (PACKAGES / "archived_chess_family_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source, assets)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
