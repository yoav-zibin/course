"""Build the linked maps and market boards for archival games."""
import argparse
import json
import re

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile
from build_pandemic_legacy import rebuild as pandemic_board

COLORS = ("#a8c5e8", "#e7a9a1", "#edce88", "#a4ccb2", "#c9acdd", "#e5b08d")
GAMES = {
    "brass_lancashire": ("#3f3d43", "#67564b", "town_", "0 1 2 3 4 5 6 7"),
    "railway_1830": ("#333e4c", "#4c5c64", "city_", "boston newyork philadelphia baltimore washington pittsburgh buffalo albany"),
    "imperial": ("#363e4b", "#536471", "region_", "vienna paris berlin london belgium spain italy balkans"),
    "pandemic_legacy": ("#30464a", "#536264", "city_", "atlanta chicago london paris madrid lagos cairo mumbai"),
}
COORDS = [(105, 283), (273, 277), (465, 230), (562, 377), (550, 554), (356, 510), (136, 516), (277, 392)]


def array(code, name):
    body = re.search(r"\b(?:const|var) " + name + r" = (.*?);", code, re.DOTALL)[1]
    clean = re.sub(r"//[^\n]*", "", body)
    return json.loads(re.sub(r",\s*]", "]", clean))


def railway_board(strings, edges, link_cost, nodes):
    data = {
        "nodes": nodes,
        "edges": edges,
        "linkCost": link_cost,
        "colors": COLORS[:4],
        "companies": ["company_" + word for word in ("bo", "nyc", "prr", "co")],
        "coords": [(386, 178), (342, 252), (300, 316), (347, 366),
                   (268, 405), (120, 349), (61, 239), (225, 215)],
        "cityLabels": [(333, 153), (354, 244), (313, 306), (358, 357),
                       (282, 406), (47, 368), (23, 211), (178, 188)],
    }
    width, height = 440, 709
    background, map_color = "#263539", "#31454A"
    source = (PACKAGES / "railway_1830_ui.js").read_text(encoding="utf-8")
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": width,
             "height": height, "color": background, "line_color": background},
            {"id": "field", "kind": "zone", "x": 12, "y": 151, "width": 416,
             "height": 278, "color": map_color, "line_color": "#839590"},
        ],
        "piece_types": {
            "station": tile(14, 14, "#FFF4DF", 12, "circle"),
            "build": tile(45, 45, "#F7D382", 27, "circle"),
            **{f"rail_{i}": tile(42, 21, color, 13) for i, color in enumerate(COLORS[:4])},
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(data)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def imperial_board(strings, code):
    width, height = 400, 637
    background = "#202e34"
    source = (PACKAGES / "imperial_ui.js").read_text(encoding="utf-8")
    edges = [(a, b) for a, row in enumerate(array(code, "ADJ")) for b in row if a < b]

    def tile(width, height, color, text_color="#f6efdf", font_size=15):
        return dict(shape="rect", width=width, height=height, color=color,
                    text_color=text_color, font_size=font_size)

    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": width,
             "height": height, "color": background, "line_color": background},
            {"id": "field", "kind": "zone", "x": 8, "y": 178, "width": 384,
             "height": 188, "color": "#303f43", "line_color": "#80968e"},
        ],
        "piece_types": {
            "region": tile(90, 38, "#465b5d"),
            "source": tile(90, 38, "#efcc84", "#292515"),
            "chosen": tile(90, 38, "#ffe4a6", "#292515"),
            "destination": tile(90, 38, "#8ee2b7", "#132821"),
            **{f"army_{i}": tile(39, 21, color, "#202e34") for i, color in enumerate(COLORS[:4])},
            "power_card": tile(182, 49, "#35494f"),
            "power_chosen": tile(182, 49, "#4e646a"),
            "bond": tile(88, 42, "#8ee2b7"),
            "bond_off": tile(88, 42, "#384b50"),
            "button": tile(116, 42, "#8ee2b7", "#132821"),
            "button_off": tile(116, 42, "#384b50", "#c6cfca"),
        },
        "strings": strings,
        "ui_code": f"const EDGES = {json.dumps(edges)};\n"
                   f"const BONDS = {json.dumps(array(code, 'BOND_VALUES'))};\n"
                   f"const INTEREST = {json.dumps(array(code, 'BOND_INTEREST'))};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def rebuild(package, kind, source):
    if kind == "pandemic_legacy":
        return pandemic_board(package)
    color, field, prefix, words = GAMES[kind]
    strings = package["declarative_ui"]["strings"]
    code = package["server_code"]
    if kind == "imperial":
        return imperial_board(strings, code)
    data = {"kind": kind, "colors": COLORS}
    if prefix:
        data.update(nodes=[prefix + word for word in words.split()], coords=COORDS)
        data["edges"] = array(code, "LINKS" if kind != "brass_lancashire" else "EDGES")
    if kind == "brass_lancashire":
        data["industry"] = ["industry_" + word for word in ("coal", "iron", "cotton", "port")]
        data["coords"] = [(78, 244), (246, 232), (458, 221), (581, 345),
                          (515, 481), (248, 479), (72, 476), (402, 351)]
        data["costs"] = [int(value) for value in re.findall(r"\{ cost: (\d+), vp:", code)]
        data["linkCost"] = int(re.search(r"\bLINK_COST = (\d+);", code)[1])
        data["incomeCap"] = int(re.search(r"\bINCOME_CAP = (\d+);", code)[1])
        source = (PACKAGES / "brass_lancashire_ui.js").read_text(encoding="utf-8")
    if kind == "railway_1830":
        cost = int(re.search(r"\bLINK_COST = (\d+);", code)[1])
        return railway_board(strings, data["edges"], cost, data["nodes"])
    types = {
        "town": tile(74, 57, "#b1a18a", 18),
        "town_hot": tile(76, 60, "#a6d3b8", 20),
        "town_selected": tile(76, 60, "#e8c67d", 20),
        "edge_hot": tile(26, 26, "#dfcb94", 15, "circle"),
        "grass_light": tile(36, 36, "#9ba97a", 17, "hex"),
        "grass_dark": tile(36, 36, "#83946e", 17, "hex"),
        "ridge": tile(36, 36, "#c3a48c", 17, "hex"),
        "stream": tile(36, 36, "#8eafc3", 17, "hex"),
        "rail_open": tile(42, 4, "#dbe8b2", 15),
        "auction": tile(322, 227, "#ddd0b0", 64),
        "civic": tile(116, 133, "#d7c9b6", 30),
        "civic_hot": tile(116, 133, "#a6c8af", 30),
    }
    types.update({f"player_{i}": tile(26, 26, c, 15, "circle") for i, c in enumerate(COLORS)})
    types.update({f"rail_{i}": tile(42, 5, c, 15) for i, c in enumerate(COLORS)})
    types.update({f"cargo_{i}": tile(22, 22, c, 13) for i, c in enumerate(COLORS)})
    viewport = {"width": 680, "height": 761}
    field_top, field_height = 185, 450
    if kind == "brass_lancashire":
        viewport.update(height=585, camera_controls=True)
        field_top, field_height = 182, 352
        types = {
            "town": tile(106, 59, "#c4b49b", 20),
            "town_hot": tile(106, 59, "#a6d3b8", 20),
            "town_selected": tile(106, 59, "#f3c465", 20),
            "empty_slot": tile(35, 35, "#ece0c7", 18, "circle"),
            "edge_hot": tile(47, 44, "#f3dd9c", 19, "circle"),
            **{f"player_{i}": tile(40, 35, c, 16, "circle") for i, c in enumerate(COLORS[:4])},
        }
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": viewport,
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": viewport["height"],
             "color": color, "line_color": color},
            {"id": "field", "kind": "zone", "x": 13, "y": field_top, "width": 654,
             "height": field_height, "color": field, "line_color": "#a09079"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(data)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", nargs="?", choices=GAMES)
    args = parser.parse_args()
    source = (PACKAGES / "archived_economy_atlas_ui.js").read_text(encoding="utf-8")
    for kind in (args.kind,) if args.kind else GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if kind == "imperial":
            package["server_code"] = (PACKAGES / "imperial_server.js").read_text(encoding="utf-8")
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
