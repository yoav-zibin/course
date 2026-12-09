"""Rebuild the Pai Gow and Tapp Tarock scenes from the checked-in packages."""
import json

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"pai_gow": ("#273d38", "#37564b", 446),
         "tapp_tarock": ("#302539", "#443452", 635)}


def rebuild(package, kind, source):
    color, table, height = GAMES[kind]
    configuration = {"kind": kind}
    if kind == "pai_gow":
        rules = package["server_code"]
        raw_tiles = rules.split("const PG_T=", 1)[1].split(";\n", 1)[0]
        configuration["faces"] = dict(zip("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef",
                                          (item["face"] for item in json.loads(raw_tiles)), strict=True))
    strings = package["declarative_ui"]["strings"]
    if kind == "tapp_tarock":
        return {
            "format": "buildplay-ui", "version": 1,
            "viewport": {"width": 456, "height": height},
            "boards": [
                {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 456, "height": height,
                 "color": color, "line_color": color},
                {"id": "field", "kind": "zone", "x": 8, "y": 136, "width": 440, "height": 199,
                 "color": table, "line_color": "#766089"},
            ],
            "piece_types": {
                "dark": tile(69, 48, "#fff1d9", 24),
                "red": {**tile(69, 48, "#fff1d9", 24), "text_color": "#a12e45"},
                "trump": tile(69, 48, "#e9cb9c", 23),
                "available": tile(77, 54, "#9be2c7", 19),
                "selected": tile(77, 54, "#ffbf5b", 19),
            },
            "strings": strings,
            "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        }
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 400, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 400, "height": height,
             "color": color, "line_color": color},
        ],
        "piece_types": {
            "domino": tile(39, 48, "#eadebe", 19),
            "low": tile(39, 48, "#b1cabe", 19),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(configuration)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    for kind in GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        template = f"{kind}_ui.js"
        package["declarative_ui"] = rebuild(package, kind, (PACKAGES / template).read_text(encoding="utf-8"))
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
