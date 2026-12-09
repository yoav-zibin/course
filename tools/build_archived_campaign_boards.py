"""Compile the board maps and available decision menus for four campaigns."""
import argparse
import json
import re

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {
    "commands_and_colors_ancients": ("#443b36", 752),
    "back_to_the_future_back_in_time": ("#3b364b", 777),
    "burgle_bros": ("#172832", 800),
}
COORDS = [(101, 244), (327, 232), (550, 245), (560, 372), (552, 515), (338, 548),
          (107, 537), (103, 401), (284, 374), (407, 382)]


def hill_valley(strings, code, color, height):
    data = json.loads(code.split("const BTT_DATA=", 1)[1].split(";\n", 1)[0])
    board = {
        "coords": [(307, 219), (470, 223), (538, 316), (538, 428), (389, 468),
                   (227, 468), (77, 428), (77, 316), (144, 223), (307, 343)],
        "adj": data["adjacency"],
        "route": data["delorean_route"],
        "trouble": [{key: card[key] for key in ("location", "requires")} for card in data["trouble"]],
        "opportunities": data["opportunity"],
        "parts": data["parts"],
        "movement": data["movement"],
        "track": data["turn_tracks"],
    }
    for key, constant in [("starter", "BASE"), ("advanced", "ADV"), ("dual", "DUAL")]:
        board[key] = json.loads(code.split(f"const BTT_{constant}=", 1)[1].split(";", 1)[0])
    source = (PACKAGES / "back_to_the_future_back_in_time_ui.js").read_text(encoding="utf-8")
    types = {
        "building": tile(116, 67, "#766c82", 18),
        "square": tile(116, 67, "#8c775f", 18),
        "highlight": tile(116, 67, "#e1cd83", 18),
        "marker": tile(25, 25, "#e7d8b6", 16),
        "danger": tile(25, 25, "#f3aaa3", 16),
        "car_marker": tile(25, 25, "#b8e4ed", 21),
    }
    types.update({f"banner_{i}": tile(25, 24, fill, 13)
                  for i, fill in enumerate(("#e9a69d", "#9cbbe7", "#edd093", "#a4cfb1"))})
    width = 614
    # The map and Power tile labels share the server game's rule data.
    conversion = code.split("const BTT_CONVERT=", 1)[1].split(";", 1)[0]
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": width,
                    "height": height, "color": color, "line_color": color}],
        "piece_types": types, "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(board, ensure_ascii=False)};\n"
                   f"BOARD.convert = {conversion};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def rebuild(package, kind, source):
    color, height = GAMES[kind]
    source_strings = package["declarative_ui"]["strings"]
    # The platform's localized rules panel already contains the complete rules.
    unused_rules = {key for key in source_strings if re.fullmatch(r"rule_?\d+", key)}
    strings = {key: value for key, value in source_strings.items() if key not in unused_rules}
    for translation in package["translations"].values():
        for key in unused_rules:
            translation["client_strings"].pop(key, None)
    code = package["server_code"]
    if kind == "back_to_the_future_back_in_time":
        return hill_valley(strings, code, color, height)
    if kind == "burgle_bros":
        width = 488
        specs = {
            "room": (102, 78, "#36535b", 20),
            "sealed": (102, 78, "#293e4b", 20),
            "safe": (102, 78, "#5c492e", 20),
            "stairs": (102, 78, "#41455e", 20),
            "tab": (146, 38, "#304955", 23),
            "tab_on": (146, 38, "#416c68", 23),
            "patrol": (22, 22, "#416373", 17),
            "danger": (22, 22, "#963c45", 17),
        }
        types = {key: {**tile(w, h, fill, size), "text_color": "#f3f6f8"}
                 for key, (w, h, fill, size) in specs.items()}
        types.update({f"crew_{i}": tile(19, 20, fill, 14)
                      for i, fill in enumerate(("#e9a69d", "#9cbbe7", "#edd093", "#a4cfb1"))})
        reducer = (PACKAGES / "burgle_bros_ui.js").read_text(encoding="utf-8")
        return {
            "format": "buildplay-ui", "version": 1,
            "viewport": {"width": width, "height": height, "camera_controls": True},
            "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": width,
                        "height": height, "color": color, "line_color": color}],
            "piece_types": types, "strings": strings,
            "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + reducer,
        }
    if kind == "commands_and_colors_ancients":
        raw = json.loads(code.split("const CC_DATA=", 1)[1].split(";\n", 1)[0])
        leaders = [item["name"] for item in raw["leaders"]]
        reducer = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
        width, height = 636, 596
        hex_colors = {
            "hex_0": "#a59075", "hex_1": "#c1ad8e", "hex_2": "#a8a78a",
            "hex_boundary": "#d5bd97", "hex_source": "#efd088",
            "hex_focus": "#f9edbc", "hex_destination": "#8de3b8",
        }
        shapes = {key: tile(42, 39, fill, 16, "hex") for key, fill in hex_colors.items()}
        for seat, fill in enumerate(("#ffb0a8", "#a1d3ff")):
            shapes[f"unit_{seat}"] = tile(40, 30, fill, 13)
            shapes[f"banner_{seat}"] = tile(25, 24, fill, 14)
        die_colors = ("#a4e1a0", "#a1d3ff", "#ffb0a8", "#f5d475", "#f6eddb", "#f6eddb")
        shapes.update({f"die_{i}": tile(25, 23, fill, 17) for i, fill in enumerate(die_colors)})
        return {
            "format": "buildplay-ui", "version": 1,
            "viewport": {"width": width, "height": height, "camera_controls": True},
            "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": width,
                        "height": height, "color": color, "line_color": color}],
            "piece_types": shapes, "strings": strings,
            "ui_code": f"const LEADERS = {json.dumps(leaders)};\n"
                       f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + reducer,
        }
    data = {"kind": kind}
    if kind == "domaine":
        data["cards"] = json.loads(code.split("const DC=", 1)[1].split(";\n", 1)[0])
        data["alphabet"] = re.search(r"const DA='([^']+)'", code)[1]
    specs = {
        "forest": (49, 41, "#6f986f", 21), "field": (49, 41, "#aeb388", 21),
        "village": (49, 41, "#c4ab8a", 21), "mine": (49, 41, "#b2a0ae", 20),
        "highlight": (52, 44, "#d7d998", 21), "road": (40, 4, "#fff0bf", 12),
        "building": (108, 65, "#c2adb0", 19), "square": (108, 65, "#c9c3a7", 19),
        "room": (48, 54, "#a8beb5", 21), "sealed": (48, 54, "#748291", 17),
        "lead": (48, 54, "#d3c083", 20), "floor_step": (48, 54, "#b3b7d8", 22),
        "marker": (24, 24, "#dccda0", 16), "tower": (25, 25, "#e6c899", 19),
        "danger": (24, 24, "#e5a3a0", 16), "hex_0": (42, 41, "#a59075", 16),
        "hex_1": (42, 41, "#c1ad8e", 16), "hex_2": (42, 41, "#a8a78a", 16),
        "hex_focus": (42, 41, "#b9d5ac", 16),
    }
    types = {key: tile(w, h, fill, size, "hex" if key.startswith("hex") else "rect")
             for key, (w, h, fill, size) in specs.items()}
    types.update({f"banner_{i}": tile(30, 25, fills, 13)
                  for i, fills in enumerate(("#e9a69d", "#9cbbe7", "#edd093", "#a4cfb1", "#d1aad8"))})
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 680, "height": height},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": height,
                    "color": color, "line_color": color}],
        "piece_types": types, "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(data)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kinds", nargs="*", metavar="game")
    args = parser.parse_args()
    if unknown := set(args.kinds) - GAMES.keys():
        parser.error(f"unknown games: {', '.join(sorted(unknown))}")
    source = (PACKAGES / "archived_campaign_boards_ui.js").read_text(encoding="utf-8")
    for kind in args.kinds or GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
