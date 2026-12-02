"""Build the portable meld editors for Tong-its, Indian Rummy, and Buraco."""
import json

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"tong_its": ("#344447", "#4c625b"), "indian_rummy": ("#423845", "#685368"),
         "buraco": ("#2e4240", "#45655b")}


def rebuild(package, kind, source):
    strings = package["declarative_ui"]["strings"]
    color, field = GAMES[kind]
    code = package["server_code"]
    if kind == "tong_its":
        spans = [("const RANKS", "function hashString"), ("function isValidMeld", "function minDeadwood")]
    elif kind == "buraco":
        spans = [("const RANKS", "function fullDeck"), ("function analyze(", "const teamOf")]
    else:
        spans = []
    shared = "\n".join(code[code.index(a):code.index(b)] for a, b in spans)
    types = {
        "plain": tile(56, 66, "#f8e9d1", 24),
        "red": {**tile(56, 66, "#f8e9d1", 24), "text_color": "#a8485a"},
        "back": {**tile(56, 66, "#6b7384", 24), "text_color": "#e4d6af"},
        "selected": tile(66, 76, "#f2cf78", 20),
        "accent": tile(66, 76, "#e6a5ab", 20),
        "available": tile(62, 72, "#8bbbab", 20),
    }
    types.update({f"group_{i}": tile(66, 76, tone, 20) for i, tone in enumerate(
        ("#8bc9b4", "#a8bee0", "#d2add3", "#eab298", "#dece8e"))})
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 680, "height": 739},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": 739,
             "color": color, "line_color": color},
            {"id": "table", "kind": "zone", "x": 12, "y": 132, "width": 656, "height": 303,
             "color": field, "line_color": "#a69375"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'kind': kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + shared + source,
    }


if __name__ == "__main__":
    source = (PACKAGES / "archived_meld_projects_ui.js").read_text(encoding="utf-8")
    for kind in GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
