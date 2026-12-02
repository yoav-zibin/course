"""Build the Casino, Koi-Koi, and Go-Stop tabletop scenes."""
import json
import re

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"casino": ("#284440", "#3c6055", 644),
         "koi_koi": ("#42404e", "#605668", 754),
         "go_stop": ("#3e393b", "#62534b", 754)}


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
    source = (PACKAGES / "archived_capture_tables_ui.js").read_text(encoding="utf-8")
    for kind in GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
