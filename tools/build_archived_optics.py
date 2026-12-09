"""Build private optics boards with clue rings and gem orientation assets."""
import argparse
import base64
import itertools
import json
import re

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = ("laser_reflection", "orapa_mine")
MINERALS = {
    "transparent": "#c6d8d2", "red": "#e99793", "yellow": "#f3d576", "blue": "#a3c4eb", "white": "#f0e5d1",
    "orange": "#efb07c", "purple": "#c7a9e6", "green": "#a3d9ac", "black": "#a9a5bb", "pink": "#e8bad1",
    "lemon": "#ecde99", "sky": "#a7dde7", "light_orange": "#f3ceb0", "light_purple": "#d9c9ed",
    "light_green": "#bfe5c6", "grey": "#bbc3c4",
}


def mineral_shapes(code):
    canonical = code.split("const CANON = {", 1)[1].split("};", 1)[0]
    types, assets = {}, {}
    for name, value in re.findall(r"\s*(\w+): (\[.*\])", canonical):
        original = json.loads(value)
        seen = set()
        for swap, sx, sy in itertools.product((False, True), (1, -1), (1, -1)):
            offsets = [(sx * (y if swap else x), sy * (x if swap else y)) for x, y in original]
            xmin, ymin = (min(a) for a in zip(*offsets))
            points = [(x - xmin, y - ymin) for x, y in offsets]
            key = tuple(sorted(points))
            if key in seen:
                continue
            identifier = f"{name}_{len(seen)}"
            seen.add(key)
            w, h = (max(a) * 44 for a in zip(*points))
            svg_points = " ".join(f"{x*44},{y*44}" for x, y in points)
            color = MINERALS[name.split("_")[0]]
            svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">'
                   f'<polygon points="{svg_points}" fill="{color}" fill-opacity="0.9" '
                   'stroke="#ffffff" stroke-opacity="0.82" stroke-width="2" stroke-linejoin="round"/></svg>')
            data = base64.b64encode(svg.encode()).decode()
            types[identifier] = tile(w, h, color, 18)
            assets[identifier] = {"media_type": "image/svg+xml", "width": w, "height": h,
                                  "uri": "data:image/svg+xml;base64," + data}
    return types, assets


def rebuild(package, kind, source):
    strings = package["declarative_ui"]["strings"]
    code = package["server_code"]
    if kind == "orapa_mine":
        geometry = code[code.index("const CANON"):code.index("function readPieces")]
        geometry = re.sub(r"^const CANNED = .*\n", "", geometry, flags=re.MULTILINE)
        types, assets = mineral_shapes(code)
        types.update({f"mineral_{key}": tile(36, 36, color, 18, "circle") for key, color in MINERALS.items()})
        types.update({
            "mine_even": tile(43, 43, "#456669", 17),
            "mine_odd": tile(43, 43, "#567574", 17),
            "corner": tile(13, 13, "#b8f0bd", 17, "circle"),
        })
        width, height, bg = 580, 726, "#263d3d"
    else:
        geometry = (code[code.index("const TYPE_IDX"):code.index("function traceArr")] +
                    code[code.index("function tracePathArr"):code.index("// A min-conflicts")])
        types = {
            "laser_even": tile(78, 75, "#455d69", 17),
            "laser_odd": tile(78, 75, "#536778", 17),
            "laser_available": tile(74, 71, "#5d9a89", 17),
            "laser_selected": tile(74, 71, "#f3cd87", 17),
            "laser_angled": tile(59, 59, "#c0dace", 42),
            "laser_double": tile(59, 59, "#b5cffa", 40),
            "laser_square": tile(59, 59, "#ebcfb0", 31),
            "laser_hole": {**tile(59, 59, "#4c465c", 30), "text_color": "#dbc7e4"},
            "clue": tile(49, 40, "#536a77", 20, "circle"),
            "matched": tile(49, 40, "#416e63", 20, "circle"),
        }
        assets = {}
        width, height, bg = 680, 721, "#2e3e4c"
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
                    "color": bg, "line_color": bg}],
        "piece_types": types, "assets": assets, "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'kind': kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + geometry + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*")
    games = parser.parse_args().games or GAMES
    if any(game not in GAMES for game in games):
        parser.error("choose from " + ", ".join(GAMES))
    source = (PACKAGES / "archived_optics_ui.js").read_text(encoding="utf-8")
    for kind in games:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
