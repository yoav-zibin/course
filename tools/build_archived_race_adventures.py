"""Build dungeon, chariot, island, and river boards for archived races."""
import argparse
import json

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"heroquest": ("#353340", "#524a58", 760),
         "laurel_chariots": ("#473c39", "#625044", 887),
         "smugglers_tide": ("#293f49", "#365e68", 784),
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
    presentation = {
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
    if kind == "laurel_chariots":
        height = 730
        presentation["viewport"].update(height=height, camera_controls=True)
        presentation["boards"][0]["height"] = height
        presentation["boards"][1].update(x=7, y=119, width=666, height=307)
        common = ("track_light", "track_dark", "track_active", "finish_line", "box")
        types = {key: types[key] for key in common + tuple(f"team_{i}" for i in range(6))}
        for key in common:
            types[key].update(width=44, height=38, font_size=19)
        for key in (f"team_{i}" for i in range(6)):
            types[key].update(width=29, height=29, font_size=17)
        types["track_active"].update(color="#ffe48e")
        types["grid"] = tile(40, 38, "#907a6d", 19)
        types["turn_marker"] = tile(11, 11, "#fff1b4", 10, "circle")
        presentation["piece_types"] = types
        game_source = (PACKAGES / "laurel_chariots_ui.js").read_text(encoding="utf-8")
        presentation["ui_code"] = f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + game_source
    if kind == "smugglers_tide":
        width = 600
        presentation["viewport"].update(width=width, camera_controls=True)
        presentation["boards"][0]["width"] = width
        presentation["boards"][1].update(x=6, y=152, width=588, height=519)
        common_types = ("track_light", "track_dark", "harbor", "card", "card_selected", "card_disabled")
        types = {key: types[key] for key in common_types + tuple(f"team_{i}" for i in range(5))}
        types.update({
            "origin": tile(88, 58, "#9fc7d8", 26),
            "origin_selected": tile(88, 58, "#7fbfe2", 26),
            "destination": tile(88, 58, "#ffe097", 26),
            "retreat": tile(88, 58, "#acd7b3", 26),
            "last_marker": tile(16, 16, "#ffc1ae", 10, "circle"),
        })
        for key in ("track_light", "track_dark", "harbor"):
            types[key].update(shape="rect", width=88, height=58, font_size=26)
        for key in ("card", "card_selected", "card_disabled"):
            types[key].update(width=88, height=60, font_size=26)
        presentation["piece_types"] = types
        game_source = (PACKAGES / "smugglers_tide_ui.js").read_text(encoding="utf-8")
        presentation["ui_code"] = f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + game_source
    if kind == "niagara":
        width, height = 600, 572
        presentation["viewport"].update(width=width, height=height, camera_controls=True)
        presentation["boards"][0].update(width=width, height=height)
        presentation["boards"][1].update(x=7, y=151, width=586, height=195)
        water = ("water", "water_active", "harbor", "falls")
        teams = tuple(f"team_{i}" for i in range(5))
        gems = tuple(f"gem_{i}" for i in range(5))
        types = {key: types[key] for key in water + teams + gems + ("card",)}
        for key in water:
            types[key].update(width=46, height=46)
        types["water_active"]["color"] = "#baf6c2"
        types["card"].update(width=64, height=52)
        types.update({
            "water_selected": tile(49, 49, "#ffe395", 24, "circle"),
            "boat_location": tile(35, 25, "#b5c9c9", 17),
            "boat_available": tile(39, 28, "#baf6c2", 19),
            "boat_selected": tile(41, 30, "#ffe395", 19),
            "paddle_small": tile(24, 25, "#e2d9b9", 17),
            "winner": tile(26, 26, "#ffe395", 17, "circle"),
        })
        for i, key in enumerate(teams):
            types[f"mini_{i}"] = tile(12, 12, types[key]["color"], 10, "circle")
        presentation["piece_types"] = types
        game_source = (PACKAGES / "niagara_ui.js").read_text(encoding="utf-8")
        presentation["ui_code"] = f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + game_source
    return presentation


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game", choices=tuple(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_race_adventures_ui.js").read_text(encoding="utf-8")
    for kind in (args.game,) if args.game else GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
