"""Build dungeon, chariot, island, and river boards for archived races."""
import json

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"heroquest": ("#353340", "#524a58", 760),
         "laurel_chariots": ("#473c39", "#625044", 887),
         "smugglers_tide": ("#293f49", "#365e68", 884),
         "niagara": ("#2d4345", "#426462", 738)}


def rebuild(package, kind, source):
    color, field, height = GAMES[kind]
    strings = package["declarative_ui"]["strings"]
    road_width = 46 if kind == "laurel_chariots" else 64
    road_height = 43 if kind == "laurel_chariots" else 56
    types = {
        "stone": tile(85, 76, "#554d5a", 18),
        "path_light": tile(85, 76, "#b99d8b", 18),
        "path_dark": tile(85, 76, "#958596", 18),
        "path_active": tile(85, 76, "#a2c3b3", 18),
        "loot": tile(28, 28, "#f5d686", 16, "circle"),
        "monster": tile(36, 36, "#bd8fa8", 22, "circle"),
        "track_light": tile(road_width, road_height, "#c0ac86", 23),
        "track_dark": tile(road_width, road_height, "#ad9278", 23),
        "track_active": tile(road_width, road_height, "#a8cfae", 23),
        "finish_line": tile(road_width, road_height, "#efd496", 20),
        "box": tile(road_width, road_height, "#c9add6", 20),
        "card": tile(60, 66, "#f4e8cd", 25),
        "card_selected": tile(64, 70, "#f6d690", 25),
        "card_disabled": tile(60, 66, "#9e9c9b", 23),
        "harbor": tile(58, 58, "#efce92", 24, "circle"),
        "water": tile(52, 52, "#9bc9d4", 24, "circle"),
        "water_active": tile(55, 55, "#b8dec2", 24, "circle"),
        "falls": tile(52, 52, "#d4e2d9", 23, "circle"),
    }
    types.update({f"team_{i}": tile(24, 24, accent, 14, "circle") for i, accent in enumerate(
        ("#a7bbeb", "#e09f94", "#eac979", "#a0ccb0", "#d1b2da", "#e8b892"))})
    types.update({f"gem_{i}": tile(14, 14, accent, 11, "circle") for i, accent in enumerate(
        ("#cca8e1", "#ebdfc9", "#ecd174", "#a4c5ea", "#e99e8f"))})
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 680, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": height,
             "color": color, "line_color": color},
            {"id": "field", "kind": "zone", "x": 13, "y": 151, "width": 654,
             "height": 505 if kind != "niagara" else 328, "color": field, "line_color": "#a38e72"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'kind': kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    source = (PACKAGES / "archived_race_adventures_ui.js").read_text(encoding="utf-8")
    for kind in GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
