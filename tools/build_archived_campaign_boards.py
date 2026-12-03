"""Compile the board maps and available decision menus for four campaigns."""
import json
import re

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {
    "domaine": ("#38443a", 775),
    "commands_and_colors_ancients": ("#443b36", 752),
    "back_to_the_future_back_in_time": ("#3b364b", 777),
    "burgle_bros": ("#34434b", 710),
}
COORDS = [(101, 244), (327, 232), (550, 245), (560, 372), (552, 515), (338, 548),
          (107, 537), (103, 401), (284, 374), (407, 382)]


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
    if kind == "back_to_the_future_back_in_time":
        raw = json.loads(code.split("const BTT_DATA=", 1)[1].split(";\n", 1)[0])
        data.update(coords=COORDS, adj=raw["adjacency"])
    if kind == "burgle_bros":
        raw = code.split("const B_KINDS=", 1)[1].split(";\n", 1)[0]
        data["rooms"] = list(range(len(json.loads(raw.replace("'", '"'))) + 2))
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
    if kind == "burgle_bros":
        types["highlight"] = tile(48, 54, "#d7d998", 21)
    if kind == "back_to_the_future_back_in_time":
        types["highlight"] = tile(108, 65, "#d7d998", 21)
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
    source = (PACKAGES / "archived_campaign_boards_ui.js").read_text(encoding="utf-8")
    for kind in GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
