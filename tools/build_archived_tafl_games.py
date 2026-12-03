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
    text = TEXT
    if gwyddbwyll:
        source = (PACKAGES / "gwyddbwyll_ui.js").read_text(encoding="utf-8")
        additions = json.loads((PACKAGES / "gwyddbwyll_text.json").read_text(encoding="utf-8"))
        text = {**{key: TEXT[key] for key in ("board_draw", "board_finished", "tafl_from", "tafl_to")},
                **additions}
        width, height = size * unit + 56, size * unit + 174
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
            if not gwyddbwyll and mode not in {"dux", "knights"}:
                package["translations"][loc]["game_ui_rules"] = INSTRUCTIONS[i]
    if not gwyddbwyll and mode not in {"dux", "knights"}:
        package["ui_instructions"] = INSTRUCTIONS[0]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": size >= 11},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#332e32", "line_color": "#332e32"},
            {"id": "board", "kind": "grid", "x": 28 if gwyddbwyll else 22, "y": 109 if gwyddbwyll else 95, "width": size * unit, "height": size * unit,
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
    if gwyddbwyll:
        types = package["declarative_ui"]["piece_types"]
        types.update({
            "last": {**piece("rect", unit - 4, "#a9d8e680"), "border_color": "#244d64"},
            "ready": piece("circle", unit * 0.87, "#f5e4b2"),
            "focus": piece("circle", unit * 0.92, "#b4f1da"),
            "hint": {**piece("circle", unit * 0.27, "#124438"), "border_color": "#d8ffea"},
        })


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
