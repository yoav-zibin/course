"""Rebuild the archived Dala and Morris family boards."""
import argparse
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


def rebuild(kind, package, source):
    points, links = graph(kind)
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
