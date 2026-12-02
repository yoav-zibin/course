"""Compile the atlas, castle, and chronicle game presentations."""
import json

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

TABLES = {
    "a_few_acres_of_snow": ("acres", "Acres", "#273e43", (12, 135, 656, 420), "#d8e1c7", 770),
    "dragon_castle": ("dragon_castle", "Dragon", "#203d39", (12, 156, 656, 344), "#456c5e", 710),
    "oath": ("oath", "Oath", "#303e49", (12, 155, 656, 430), "#4c5958", 770),
}


def pieces():
    result = {
        "atlas_focus": tile(22, 22, "#ffdf83", 13, "circle"),
        "atlas_neutral": tile(17, 17, "#f7edc9", 11, "circle"),
        "atlas_side_0": tile(20, 20, "#dd9b87", 12, "circle"),
        "atlas_side_1": tile(20, 20, "#98c6d7", 12, "circle"),
        "atlas_fort": tile(25, 25, "#b89249", 11, "circle"),
        "atlas_card": tile(74, 39, "#dce8cb", 15),
        "atlas_unusable": tile(74, 39, "#b8c6bc", 15),
        "void": tile(26, 28, "#6a8575", 15),
        "down": tile(27, 29, "#b0ab91", 14),
        "tile_stack": tile(29, 30, "#9ea286", 15),
        "dragon_selected": tile(28, 31, "#ffdd84", 17),
        "oath_site": tile(202, 108, "#e4d7b7", 15),
        "oath_hidden": tile(202, 108, "#a8aaa0", 15),
        "oath_focused": tile(202, 108, "#eed69a", 15),
        "oath_marker": tile(18, 18, "#eccb81", 11, "circle"),
    }
    for i, color in enumerate(("#c7dca3", "#e0a89b", "#a7c9de", "#c9b8dc", "#ead094", "#9bd0bc")):
        result[f"dragon_{i}"] = tile(27, 30, color, 16)
        result[f"oath_{i}"] = tile(20, 20, color, 13, "circle")
    return result


def rebuild(package, kind):
    source, renderer, color, (x, y, width, height), field, viewport = TABLES[kind]
    code = package["server_code"]
    if kind == "a_few_acres_of_snow":
        common = code[code.index("const AF_DATA"):code.index("function afOpening")]
        # The renderer needs move validation, and receives only its viewer's projected hand.
        common = common[:common.index("function afRng")]
    elif kind == "dragon_castle":
        public_rules = code.split("'use strict';", 1)[1].split("// Report the game's outcome", 1)[0]
        definitions = public_rules[:public_rules.index("function dview")]
        legality = public_rules[public_rules.index("function dcanonical"):public_rules.index(" newMatch(ctx)")]
        apply_move = public_rules[public_rules.index(" applyMove(state"):public_rules.index(" viewFor(s,id,ctx)")]
        policy = public_rules[public_rules.index("// All policies operate"):public_rules.index("function dragonSpiritMoves")]
        common = "class InvalidMove extends Error {}\n" + definitions + legality + apply_move + "};\n" + policy
    else:
        common = (PACKAGES / "archived_oath_data.js").read_text(encoding="utf-8")
    strings = package["declarative_ui"]["strings"]
    ui = (PACKAGES / f"archived_{source}_ui.js").read_text(encoding="utf-8")
    base = (PACKAGES / "archived_closing_table_ui.js").read_text(encoding="utf-8")
    all_types = pieces()
    prefixes = {"acres": ("atlas_",), "dragon_castle": ("dragon_", "tile_stack", "void", "down"),
                "oath": ("oath_",)}
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 680, "height": viewport},
        "boards": [
            {"id":"main","kind":"free","x":0,"y":0,"width":680,"height":viewport,"color":color,"line_color":color},
            {"id":"field","kind":"zone","x":x,"y":y,"width":width,"height":height,"color":field,"line_color":"#948976"},
        ],
        "piece_types": {key: value for key, value in all_types.items() if key.startswith(prefixes[source])},
        "strings": strings,
        "ui_code": common + "\n" + ui +
                   f"\nconst renderTable=render{renderer};\n" + base,
    }


if __name__ == "__main__":
    for kind in TABLES:
        path = PACKAGES / f"{kind}.json"
        if path.exists():
            package = json.loads(path.read_text(encoding="utf-8"))
            package["declarative_ui"] = rebuild(package, kind)
            path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
