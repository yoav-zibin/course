"""Rebuild declarative Speed, Spit, and Elfer Raus tables."""
import argparse
import json

from build_archived_abstract_games import PACKAGES

GAMES = ("speed", "spit", "elfer_raus")


def type_for(width, height, color, **text):
    return {"shape": "rect", "width": width, "height": height, "color": color, **text}


def rebuild_spit(package):
    strings = package["declarative_ui"]["strings"]
    reducer = (PACKAGES / "spit_ui.js").read_text(encoding="utf-8")
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 400, "height": 394, "camera_enabled": False},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 400, "height": 394,
             "color": "#233744", "line_color": "#445e66"},
            {"id": "stage", "kind": "zone", "x": 8, "y": 119, "width": 384, "height": 151,
             "color": "#2d4d4c", "line_color": "#557872"},
        ],
        "piece_types": {
            "available": type_for(70, 80, "#86dbbc"),
            "recent": type_for(70, 80, "#91b7db"),
            "selected": type_for(70, 80, "#ffd885"),
            "empty": type_for(61, 70, "#3b515e", font_size=26, text_color="#bed1d6"),
            "card_warm": type_for(61, 70, "#fcf0dd", font_size=28, text_color="#9f3b55"),
            "card_cool": type_for(61, 70, "#fcf0dd", font_size=28, text_color="#293a4c"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + reducer,
    }


def rebuild_speed(package):
    presentation = package["declarative_ui"]
    strings = presentation["strings"]
    reducer = (PACKAGES / "speed_ui.js").read_text(encoding="utf-8")
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 400, "height": 365, "camera_enabled": False},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 400, "height": 365,
             "color": "#233744", "line_color": "#445e66"},
            {"id": "stage", "kind": "zone", "x": 8, "y": 97, "width": 384, "height": 149,
             "color": "#2d4d4c", "line_color": "#557872"},
        ],
        "piece_types": {
            "available": type_for(68, 78, "#86dbbc"),
            "recent": type_for(68, 78, "#91b7db"),
            "selected": type_for(68, 78, "#ffd885"),
            "card_warm": type_for(58, 68, "#fcf0dd", font_size=28, text_color="#9f3b55"),
            "card_cool": type_for(58, 68, "#fcf0dd", font_size=28, text_color="#293a4c"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + reducer,
    }


def rebuild_elfer_raus(package):
    strings = package["declarative_ui"]["strings"]
    reducer = (PACKAGES / "elfer_raus_ui.js").read_text(encoding="utf-8")
    colors = {
        "R": ("#8b3542", "#f1b4bc"),
        "Y": ("#79561b", "#ffe39e"),
        "G": ("#28634e", "#b0e4c5"),
        "B": ("#305b89", "#badbf8"),
    }
    types = {
        "next": type_for(47, 27, "#57717b", font_size=16, text_color="#f7efdb"),
        "recent": type_for(52, 33, "#ffe19c"),
        "legal": type_for(61, 58, "#ffe19c"),
    }
    for hue, (ink, paper) in colors.items():
        types[f"hand_{hue}"] = type_for(53, 50, paper, font_size=20, text_color="#202c37")
        types[f"row_{hue}"] = type_for(46, 27, ink, font_size=18, text_color="#fff5e4")
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 414, "height": 468, "camera_enabled": False},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 414, "height": 468,
             "color": "#233744", "line_color": "#465f6a"},
            {"id": "stage", "kind": "zone", "x": 8, "y": 99, "width": 398, "height": 155,
             "color": "#304954", "line_color": "#4a626e"},
        ],
        "piece_types": types,
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + reducer,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=GAMES)
    args = parser.parse_args()
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if kind == "speed":
            package["declarative_ui"] = rebuild_speed(package)
        elif kind == "elfer_raus":
            package["declarative_ui"] = rebuild_elfer_raus(package)
        else:
            package["declarative_ui"] = rebuild_spit(package)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
