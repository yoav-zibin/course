"""Rebuild the Tower of Hanoi presentation from its reviewed package."""
import json

from build_archived_abstract_games import PACKAGES, piece


def main():
    path = PACKAGES / "tower_of_hanoi.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    source = (PACKAGES / "archived_hanoi_ui.js").read_text(encoding="utf-8")
    words = package["declarative_ui"]["strings"]
    types = {
        "pole": {**piece("rect", 13, "#cba887"), "height": 158},
        "base": {**piece("rect", 138, "#ad8e70"), "height": 11},
        "base_goal": {**piece("rect", 138, "#e8c47f"), "height": 11},
    }
    colors = ("#dd987f", "#efc47f", "#a8cd8f", "#80bfb5", "#a6aed9")
    for number, color in enumerate(colors, start=1):
        types[f"disk_{number}"] = {
            **piece("rect", 27 + 21 * number, color, "#273341"),
            "height": 26, "font_size": 19,
        }
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 480, "height": 344},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 480, "height": 344,
             "color": "#273541", "line_color": "#273541"},
            {"id": "table", "kind": "zone", "x": 8, "y": 81, "width": 464, "height": 213,
             "color": "#374b54", "line_color": "#688083"},
        ],
        "piece_types": types,
        "strings": words,
        "ui_code": f"const WORDS = {json.dumps(words, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 250, "turn_pause_ms": 0},
    }
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
