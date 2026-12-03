"""Build the linked maps, market boards, and frontier track for eight archival games."""
import json
import re

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

COLORS = ("#a8c5e8", "#e7a9a1", "#edce88", "#a4ccb2", "#c9acdd", "#e5b08d")
GAMES = {
    "age_of_steam": ("#374448", "#4d625d", "city_", "chicago detroit cleveland pittsburgh cincinnati stlouis milwaukee toledo"),
    "brass_lancashire": ("#3f3d43", "#67564b", "town_", "0 1 2 3 4 5 6 7"),
    "railway_1830": ("#333e4c", "#4c5c64", "city_", "boston newyork philadelphia baltimore washington pittsburgh buffalo albany"),
    "imperial": ("#363e4b", "#536471", "region_", "vienna paris berlin london belgium spain italy balkans"),
    "pandemic_legacy": ("#30464a", "#536264", "city_", "atlanta chicago london paris madrid lagos cairo mumbai"),
    "frontier_rails": ("#35443f", "#5d704f", "", ""),
    "princes_of_florence": ("#413845", "#685368", "", ""),
    "through_the_ages": ("#3f3f4d", "#5c5d6f", "", ""),
}
COORDS = [(105, 283), (273, 277), (465, 230), (562, 377), (550, 554), (356, 510), (136, 516), (277, 392)]


def array(code, name):
    body = re.search(r"\b(?:const|var) " + name + r" = (.*?);", code, re.DOTALL)[1]
    clean = re.sub(r"//[^\n]*", "", body)
    return json.loads(re.sub(r",\s*]", "]", clean))


def frontier(code):
    rows = array(code, "ROWS")
    edges = []
    for row, line in enumerate(rows):
        for col, terrain in enumerate(line):
            if terrain == " ":
                continue
            next_cells = [(row, col + 1), (row + 1, col - 1), (row + 1, col)] if row % 2 == 0 else [
                (row, col + 1), (row + 1, col), (row + 1, col + 1)]
            for r, c in next_cells:
                if 0 <= r < len(rows) and 0 <= c < 15 and rows[r][c] != " ":
                    cost = 2 if terrain in "^~" or rows[r][c] in "^~" else 1
                    edges.append((row * 15 + col, r * 15 + c, cost))
    cities = [[r * 15 + c for r, c, _ in region] for region in array(code, "CITY_SPOTS")]
    return {"rows": rows, "edges": edges, "cities": cities}


def rebuild(package, kind, source):
    color, field, prefix, words = GAMES[kind]
    strings = package["declarative_ui"]["strings"]
    code = package["server_code"]
    data = {"kind": kind, "colors": COLORS}
    if prefix:
        data.update(nodes=[prefix + word for word in words.split()], coords=COORDS)
        if kind in {"imperial", "pandemic_legacy"}:
            data["edges"] = sorted({tuple(sorted((i, j))) for i, row in enumerate(array(code, "ADJ")) for j in row})
        else:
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
        data["companies"] = ["company_" + word for word in ("bo", "nyc", "prr", "co")]
    if kind == "imperial":
        data["companies"] = ["power_" + word for word in ("austria", "france", "germany", "britain")]
        data["bonds"] = array(code, "BOND_VALUES")
    if kind == "pandemic_legacy":
        data["diseases"] = array(code, "DISEASE_OF")
    if kind == "frontier_rails":
        data.update(frontier(code))
    if kind == "through_the_ages":
        cards = "farm mine granary irrigation writing chief theatre library market engineering philosophy king cathedral university palace steam printing pyramid"
        data.update(cards=["card_" + card for card in cards.split()],
                    food=array(code, "COST_FOOD"), stone=array(code, "COST_STONE"), points=array(code, "CARD_POINTS"))
    types = {
        "town": tile(74, 57, "#b1a18a", 18),
        "town_hot": tile(36 if kind=="frontier_rails" else 76, 36 if kind=="frontier_rails" else 60, "#a6d3b8", 20),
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
    cargo = ("#eda99e", "#abcce9", "#e9d187", "#aaa4b6") if kind=="pandemic_legacy" else COLORS
    types.update({f"cargo_{i}": tile(22, 22, c, 13) for i, c in enumerate(cargo)})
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
    source = (PACKAGES / "archived_economy_atlas_ui.js").read_text(encoding="utf-8")
    for kind in GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
