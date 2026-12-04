"""Build the portable meld editors for Tong-its, Indian Rummy, and Buraco."""
import argparse
import json

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"tong_its": ("#344447", "#4c625b"), "indian_rummy": ("#423845", "#685368"),
         "buraco": ("#2e4240", "#45655b")}


def rebuild(package, kind, source):
    strings = package["declarative_ui"]["strings"]
    color, field = GAMES[kind]
    code = package["server_code"]
    if kind == "indian_rummy":
        return indian_rummy_presentation(strings, code)
    if kind == "tong_its":
        spans = [("const RANKS", "function hashString"), ("function isValidMeld", "function minDeadwood")]
    elif kind == "buraco":
        spans = [("const RANKS", "function fullDeck"), ("function analyze(", "const teamOf")]
    else:
        spans = []
    shared = "\n".join(code[code.index(a):code.index(b)] for a, b in spans)
    if kind == "buraco":
        return buraco_presentation(strings, shared)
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


def buraco_presentation(strings, shared):
    width, height = 480, 524
    cards = {}
    for name, face in [("plain", "#fff1d9"), ("selected", "#ffdb83"), ("staged", "#b4dbc8")]:
        cards[name] = {**tile(49, 52, face, 23), "text_color": "#22362e"}
        cards[name + "_red"] = {**cards[name], "text_color": "#93293e"}
    source = (PACKAGES / "buraco_ui.js").read_text(encoding="utf-8")
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#213d35", "line_color": "#213d35"},
            {"id": "discard_area", "kind": "zone", "x": 6, "y": 154, "width": 468, "height": 72,
             "color": "#2d4e43", "line_color": "#668778"},
            {"id": "team_a_area", "kind": "zone", "x": 6, "y": 226, "width": 232, "height": 74,
             "color": "#284a3e", "line_color": "#668778"},
            {"id": "team_b_area", "kind": "zone", "x": 242, "y": 226, "width": 232, "height": 74,
             "color": "#284a3e", "line_color": "#668778"},
        ],
        "piece_types": cards,
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + shared + source,
    }


def indian_rummy_presentation(strings, code):
    # Use the authoritative meld judge and computer arranger in the local editor.
    spans = [
        ("function cardKey(", "function isCardShape("),
        ("function isWild(", "function sortCards("),
        ("function tryRun(", "// Structural check"),
        ("function judgeDeclaration(", "// ---- scoring templates"),
        ("function tryDeclare14(", "// A structurally valid"),
    ]
    shared = "\n".join(code[code.index(start):code.index(end)] for start, end in spans)
    source = (PACKAGES / "indian_rummy_ui.js").read_text(encoding="utf-8")
    width, height = 560, 570
    types = {
        "plain": tile(64, 64, "#fff0d8", 28),
        "red": {**tile(64, 64, "#fff0d8", 28), "text_color": "#922d47"},
        "back": tile(64, 64, "#766780", 26),
    }
    borders = {
        "available": "#91c5ae", "wild": "#e6bb60", "selected": "#f7cd7a",
        "locked": "#c47888", "finish": "#ed9fa7", "group_0": "#80c7ac",
        "group_1": "#a5c5e5", "group_2": "#d4ade3", "group_3": "#e8a687",
    }
    types.update({name: tile(72, 72, color, 20) for name, color in borders.items()})
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#322637", "line_color": "#322637"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + shared + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", metavar="GAME", help="Rebuild only these game packages")
    args = parser.parse_args()
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"unknown game: {kind}")
    source = (PACKAGES / "archived_meld_projects_ui.js").read_text(encoding="utf-8")
    for kind in args.games or GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
