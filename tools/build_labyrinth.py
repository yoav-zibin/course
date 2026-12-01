"""Rebuild the shifting maze, spare tile, and entrance targets."""
import json

from build_archived_abstract_games import PACKAGES, piece

TEAM = ("#eec078", "#a2d4ab", "#b8b8ec", "#e89e92")


def rebuild(package, source):
    strings = package["declarative_ui"]["strings"]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": 809, "camera_controls": True},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": 620, "height": 809,
             "color": "#30343f", "line_color": "#30343f"},
            {"id": "maze", "kind": "free", "x": 71, "y": 158, "width": 478, "height": 478,
             "color": "#3f4743", "line_color": "#917962"},
        ],
        "piece_types": {
            "tile": piece("rect", 64, "#596458", "#3d4943"),
            "fixed": piece("rect", 64, "#555260", "#413d4e"),
            "goal_tile": piece("rect", 64, "#957951", "#e9ca91"),
            "walk_tile": piece("rect", 64, "#557467", "#a0c5ae"),
            "treasure": {**piece("circle", 27, "#c29270", "#5c514e"), "font_size": 16},
            "wanted": {**piece("circle", 30, "#f4cc80", "#53434a"), "font_size": 17},
            "entrance": {**piece("rect", 38, "#eacb92", "#7c6a64"), "font_size": 20},
            **{f"pawn_{i}": {**piece("circle", 23, color, "#3b4147"), "font_size": 14}
               for i, color in enumerate(TEAM)},
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 180},
    }


if __name__ == "__main__":
    path = PACKAGES / "labyrinth.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    rebuild(package, (PACKAGES / "labyrinth_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
