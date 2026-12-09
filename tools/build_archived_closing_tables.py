"""Compile the atlas, castle, and chronicle game presentations."""
import json

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

TABLES = {
    "a_few_acres_of_snow": ("acres", "Acres", "#273e43", (12, 135, 656, 420), "#d8e1c7", 695),
    "dragon_castle": ("dragon_castle", "Dragon", "#203d39", (16, 175, 448, 253), "#34594f", 760),
    "oath": ("oath", "Oath", "#303e49", (12, 155, 656, 430), "#4c5958", 770),
}


def pieces():
    result = {
        "atlas_focus": tile(27, 27, "#ffbf45", 13, "circle"),
        "atlas_neutral": tile(17, 17, "#f7edc9", 11, "circle"),
        "atlas_side_0": tile(20, 20, "#dd9b87", 12, "circle"),
        "atlas_side_1": tile(20, 20, "#98c6d7", 12, "circle"),
        "atlas_village_0": tile(17, 17, "#dd9b87", 12),
        "atlas_village_1": tile(17, 17, "#98c6d7", 12),
        "atlas_fort": tile(25, 25, "#b89249", 11, "circle"),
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
    base = (PACKAGES / "archived_closing_table_ui.js").read_text(encoding="utf-8")
    if kind == "a_few_acres_of_snow":
        # The viewer's projected hand is enough to list and validate their moves.
        common = code[code.index("const AF_DATA"):code.index("function afRng")]
        common += code[code.index("function afCandidates"):code.index("function afRank")]
        base = base.replace("const context={v,", "const context={state,v,")
    elif kind == "dragon_castle":
        public_rules = code.split("'use strict';", 1)[1].split("// Report the game's outcome", 1)[0]
        definitions = public_rules[:public_rules.index("function dview")]
        legality = public_rules[public_rules.index("function dcanonical"):public_rules.index(" newMatch(ctx)")]
        apply_move = public_rules[public_rules.index(" applyMove(state"):public_rules.index(" viewFor(s,id,ctx)")]
        policy = public_rules[public_rules.index("// All policies operate"):public_rules.index("function dragonSpiritMoves")]
        common = "class InvalidMove extends Error {}\n" + definitions + legality + apply_move + "};\n" + policy
    else:
        common = (PACKAGES / "archived_oath_data.js").read_text(encoding="utf-8")
        base = base.replace("const context={v,", "const context={state,v,")
    strings = package["declarative_ui"]["strings"]
    ui = (PACKAGES / f"archived_{source}_ui.js").read_text(encoding="utf-8")
    if source == "acres":
        ui += "\n"
    all_types = pieces()
    prefixes = {"acres": ("atlas_",), "dragon_castle": ("dragon_", "tile_stack", "void", "down"),
                "oath": ("oath_",)}
    width = 480 if kind == "dragon_castle" else 680
    if kind == "dragon_castle":
        all_types["void"] = tile(28, 21, "#597a6d", 15)
        all_types["down"] = tile(28, 21, "#b0ab91", 14)
        all_types["dragon_selected"] = tile(34, 27, "#ffdd84", 17)
        all_types["dragon_legal"] = tile(34, 27, "#aef3cc", 17)
        for key in (f"dragon_{i}" for i in range(6)):
            all_types[key].update(width=28, height=21)
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": width, "height": viewport, **({"camera_controls": True} if kind == "dragon_castle" else {})},
        "boards": [
            {"id":"main","kind":"free","x":0,"y":0,"width":width,"height":viewport,"color":color,"line_color":color},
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
