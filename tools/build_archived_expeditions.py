"""Build the two Lost Cities editions and the Cinch partnership table."""
import json

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"lost_cities": ("#35453d", "#4f6853", 799),
         "lost_cities_single_round": ("#394750", "#566777", 799),
         "cinch": ("#3d3340", "#624b50", 844)}
COLORS = {"yellow": "#f4d689", "white": "#e4ded0", "red": "#eea89b", "green": "#a2cdb1", "blue": "#a8cbe3"}


def rebuild(package, kind, source):
    color, field, height = GAMES[kind]
    strings = package["declarative_ui"]["strings"]
    types = {name: tile(53, 62, value, 25) for name, value in COLORS.items()}
    types.update({f"pane_{name}": tile(122, 77, value, 16) for name, value in COLORS.items()})
    types.update({
        "dark_card": tile(53, 62, "#f9eed8", 24),
        "red_card": {**tile(53, 62, "#f9eed8", 24), "text_color": "#a64758"},
        "available": tile(59, 68, "#91d4b7", 18),
        "selected": tile(63, 72, "#f5d080", 18),
        "empty_card": {**tile(53, 62, "#789088", 22), "text_color": "#f4e3c4"},
    })
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 680, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": height,
             "color": color, "line_color": color},
            {"id": "table", "kind": "zone", "x": 10, "y": 138, "width": 660, "height": 399,
             "color": field, "line_color": "#9b8d72"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'kind': kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    source = (PACKAGES / "archived_expedition_ui.js").read_text(encoding="utf-8")
    for kind in GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
