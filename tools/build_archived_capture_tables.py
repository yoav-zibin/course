"""Build the Casino, Koi-Koi, and Go-Stop tabletop scenes."""
import argparse
import json
import re

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"casino": ("#284440", "#3c6055", 644),
         "koi_koi": ("#42404e", "#605668", 754),
         "go_stop": ("#362326", "#573335", 554)}


def rebuild_casino(strings, shared_rules, source):
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 420, "height": 522, "camera_controls": True},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 420, "height": 522,
             "color": "#213f39", "line_color": "#213f39"},
            {"id": "table", "kind": "zone", "x": 12, "y": 137, "width": 396, "height": 212,
             "color": "#32564a", "line_color": "#a39375"},
        ],
        "piece_types": {
            "plain": tile(43, 53, "#fff4df", 20),
            "red": {**tile(43, 53, "#fff4df", 20), "text_color": "#982f47"},
            "build": tile(43, 53, "#bfded6", 20),
            "available": tile(48, 58, "#95c8b3", 20),
            "selected": tile(51, 61, "#ffcb62", 20),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + shared_rules + source,
    }


def rebuild(package, kind, source):
    color, field, height = GAMES[kind]
    strings = package["declarative_ui"]["strings"]
    settings = {"kind": kind}
    shared_rules = ""
    code = package["server_code"]
    if kind == "koi_koi":
        settings["kinds"] = json.loads(re.search(r"^const KIND = (\[.*?\]);", code, re.MULTILINE)[1])
    if kind == "casino":
        spans = [("const VALUE =", "function sortHand"), ("const groupCache", "// Find one subset"),
                 ("function looseCards", "function scoreMatch"), ("function checkMove", "// --- move application")]
        shared_rules = "\n".join(code[code.index(a):code.index(b)] for a, b in spans)
        return rebuild_casino(strings, shared_rules, source)
    if kind == "go_stop":
        return {
            "format": "buildplay-ui", "version": 1,
            "viewport": {"width": 424, "height": height, "camera_controls": True},
            "boards": [
                {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 424, "height": height,
                 "color": color, "line_color": color},
                {"id": "table", "kind": "zone", "x": 8, "y": 149, "width": 408, "height": 180,
                 "color": field, "line_color": "#8a5c4d"},
            ],
            "piece_types": {
                "bright": tile(57, 49, "#efd391", 20),
                "animal": tile(57, 49, "#a8c9b1", 20),
                "ribbon": tile(57, 49, "#e3ada9", 20),
                "junk": tile(57, 49, "#dbcabf", 20),
                "available": tile(64, 56, "#83b6aa", 20),
                "selected": tile(64, 56, "#ffe19e", 20),
                "recent": {"shape": "rect", "width": 62, "height": 54, "color": "#ad8361"},
                "stack": {**tile(25, 17, "#74484b", 12), "text_color": "#fff3e5"},
            },
            "strings": strings,
            "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        }
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 680, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": height,
             "color": color, "line_color": color},
            {"id": "table", "kind": "zone", "x": 13, "y": 139, "width": 654,
             "height": 279 if kind == "casino" else 355, "color": field, "line_color": "#a39375"},
        ],
        "piece_types": {
            "plain": tile(55, 65, "#f3e6cc", 24),
            "red": {**tile(55, 65, "#f3e6cc", 24), "text_color": "#a74659"},
            "build": tile(55, 65, "#aacdc9", 24),
            "bright": tile(57, 65, "#efd391", 21),
            "animal": tile(57, 65, "#a8c9b1", 21),
            "ribbon": tile(57, 65, "#e3ada9", 21),
            "junk": tile(57, 65, "#dbcabf", 21),
            "available": tile(63, 70, "#83b6aa", 20),
            "selected": tile(66, 74, "#ffe19e", 20),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + shared_rules + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=sorted(GAMES))
    args = parser.parse_args()
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        source_file = "archived_capture_tables_ui.js" if kind == "koi_koi" else f"{kind}_ui.js"
        source = (PACKAGES / source_file).read_text(encoding="utf-8")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
