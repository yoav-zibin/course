"""Compile the geometry and scenes for Rithmomachy and PÜNCT."""
import argparse
import json

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"rithmomachy": ("#2c2234", 816),
         "punct": ("#142731", 805)}


def rebuild(package, kind, source):
    color, height = GAMES[kind]
    strings = package["declarative_ui"]["strings"]
    geometry = ""
    if kind == "punct":
        rules = package["server_code"]
        geometry = rules[rules.index("const CELLS"):rules.index("// Does `seat`'s topmost dots")]
        types = {
            "base": tile(29, 29, "#34515b", 15, "circle"),
            "center": tile(29, 29, "#655476", 15, "circle"),
            "edge_q": tile(30, 30, "#718dbc", 15, "circle"),
            "edge_r": tile(30, 30, "#bd8d63", 15, "circle"),
            "edge_s": tile(30, 30, "#719e83", 15, "circle"),
            "legal_ring": tile(38, 38, "#8ef0cf", 16, "circle"),
            "move_ring": tile(38, 38, "#82cdfb", 16, "circle"),
            "win_ring": tile(39, 39, "#ffe47b", 16, "circle"),
            "faction_0": tile(28, 28, "#fff1d7", 16, "circle"),
            "faction_1": {**tile(28, 28, "#080d16", 16, "circle"), "text_color": "#f9f5e9"},
            "mark": tile(9, 9, "#ffbf59", 12, "circle"),
            "tray": tile(102, 80, "#284652", 18),
        }
    else:
        types = {
            "square_light": tile(56, 48, "#ead6bd", 16),
            "square_dark": tile(56, 48, "#b69ba7", 16),
            "destination": tile(20, 20, "#1f6d5e", 16, "circle"),
            "capture": tile(54, 46, "#aa3d38", 16),
            "selected": tile(54, 46, "#16826d", 16),
            "last_square": tile(54, 46, "#edbf68", 16),
            "origin": tile(10, 10, "#694322", 16, "circle"),
            "turn_panel": tile(232, 62, "#4e3850", 16),
            "ready": tile(9, 9, "#196351", 16, "circle"),
            "faction_0": tile(42, 38, "#ffd292", 23, "circle"),
            "faction_1": {**tile(42, 38, "#c2daff", 23), "shape": "rect"},
        }
    viewport = {"width": 504 if kind == "rithmomachy" else 680, "height": height}
    if kind == "punct":
        viewport["camera_controls"] = True
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": viewport,
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": viewport["width"], "height": height,
                    "color": color, "line_color": color}],
        "piece_types": types,
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'kind': kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + geometry + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", nargs="?", choices=GAMES)
    args = parser.parse_args()
    for kind in (args.kind,) if args.kind else GAMES:
        filename = "punct_ui.js" if kind == "punct" else "archived_strategy_board_ui.js"
        source = (PACKAGES / filename).read_text(encoding="utf-8")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
