"""Compile the linked maps and evidence boards for archived investigation games."""
import json
import re

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {
    "cluedo": ("#383440", "#51424a", 801, [
        (108, 246), (344, 237), (571, 246), (575, 380), (575, 526),
        (341, 555), (110, 530), (100, 388), (342, 393),
    ]),
    "mystery_of_the_abbey": ("#35433f", "#526758", 820, [
        (103, 251), (333, 218), (563, 251), (557, 406), (326, 427), (101, 396),
    ]),
    "fury_of_dracula": ("#353646", "#454f61", 782, [
        (102, 257), (138, 393), (93, 535), (255, 523), (320, 396),
        (258, 237), (494, 246), (477, 414), (399, 548), (588, 540),
    ]),
    "baker_street": ("#3e3835", "#5f5145", 917, [
        (344, 292), (140, 258), (509, 245), (569, 392), (568, 544),
        (132, 416), (445, 420), (108, 549), (290, 562), (385, 516),
    ]),
    "micromacro": ("#34434d", "#536576", 805, []),
}


def rebuild(package, kind, source):
    color, field, height, coords = GAMES[kind]
    strings = package["declarative_ui"]["strings"]
    if kind == "cluedo":
        adj = [[(i - 1) % 9, (i + 1) % 9] for i in range(9)]
    elif coords:
        code = package["server_code"]
        js = re.search(r"const ADJ = (.*?);", code, re.DOTALL)[1]
        without_comments = re.sub(r"//[^\n]*", "", js)
        adj = json.loads(re.sub(r",\s*]", "]", without_comments))
    else:
        adj = []
    links = sorted({tuple(sorted((i, j))) for i, row in enumerate(adj) for j in row})
    types = {
        "place": tile(104, 66, "#9c8877", 19),
        "place_active": tile(112, 71, "#9fceb5", 19),
        "place_flag": tile(104, 66, "#d6ad75", 19),
        "suspect": tile(150, 94, "#ddcfac", 19),
        "suspect_active": tile(150, 94, "#a7cfba", 19),
        "suspect_cleared": tile(150, 94, "#c5bab2", 19),
        "city_light": tile(87, 87, "#a4b5ad", 25),
        "city_dark": tile(87, 87, "#829ea7", 25),
        "area_hint": tile(87, 87, "#dae4b5", 25),
        "empty": tile(87, 87, "#7d8a91", 25),
        "evidence_0": tile(87, 87, "#d9cc9f", 28),
        "evidence_1": tile(87, 87, "#bacbe0", 28),
        "evidence_2": tile(87, 87, "#eac59f", 28),
    }
    types.update({f"seat_{i}": tile(27, 27, accent, 17, "circle") for i, accent in enumerate(
        ("#eda8ab", "#b5c9f0", "#f6d68c", "#add6be"))})
    settings = {"kind": kind, "coords": coords, "adj": adj, "links": links}
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 680, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": height,
             "color": color, "line_color": color},
            {"id": "paper", "kind": "zone", "x": 13, "y": 193 if coords else 143, "width": 654,
             "height": 395 if coords else 525, "color": field, "line_color": "#a69477"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    source = (PACKAGES / "archived_investigation_ui.js").read_text(encoding="utf-8")
    for kind in GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
