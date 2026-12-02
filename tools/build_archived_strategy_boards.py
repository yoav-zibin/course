"""Compile the geometry and scenes for Rithmomachy and PÜNCT."""
import json

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"rithmomachy": ("#3e3447", 799),
         "punct": ("#293c46", 851)}


def rebuild(package, kind, source):
    color, height = GAMES[kind]
    strings = package["declarative_ui"]["strings"]
    geometry = ""
    if kind == "punct":
        rules = package["server_code"]
        geometry = rules[rules.index("const CELLS"):rules.index("// Does `seat`'s topmost dots")]
        types = {
            "base": tile(29, 29, "#55747a", 15, "circle"),
            "center": tile(29, 29, "#675d79", 15, "circle"),
            "outside": tile(31, 31, "#a28e6e", 15, "circle"),
            "destination": tile(34, 34, "#9fe7cc", 16, "circle"),
            "selected": tile(34, 34, "#f5d080", 16, "circle"),
            "faction_0": tile(27, 27, "#a8bbef", 15, "circle"),
            "faction_1": tile(27, 27, "#efbb8c", 15, "circle"),
        }
    else:
        types = {
            "square_light": tile(56, 48, "#c0a994", 16),
            "square_dark": tile(56, 48, "#887886", 16),
            "destination": tile(52, 44, "#b9cfa7", 16),
            "capture": tile(54, 46, "#e1a191", 16),
            "selected": tile(54, 46, "#ffe09c", 16),
            "faction_0": tile(38, 38, "#f8d4ab", 21, "circle"),
            "faction_1": tile(38, 38, "#b6c8f2", 21, "circle"),
        }
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 680, "height": height},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": height,
                    "color": color, "line_color": color}],
        "piece_types": types,
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'kind': kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + geometry + source,
    }


if __name__ == "__main__":
    source = (PACKAGES / "archived_strategy_board_ui.js").read_text(encoding="utf-8")
    for kind in GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
