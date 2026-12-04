"""Rebuild the shifting maze, spare tile, and entrance targets."""
import json

from build_archived_abstract_games import PACKAGES, piece

TEAM = ("#eec078", "#a2d4ab", "#b8b8ec", "#e89e92")
CORRIDORS = {
    "hall": ("#e0c8a3", 33),
    "walk": ("#c6efcf", 33),
    "goal": ("#f8dbaa", 33),
    "spare": ("#e0c8a3", 28),
}


def rebuild(package, source):
    strings = package["declarative_ui"]["strings"]
    width, height = 572, 762
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#30343f", "line_color": "#30343f"},
            {"id": "maze", "kind": "free", "x": 51, "y": 142, "width": 470, "height": 470,
             "color": "#3f4743", "line_color": "#917962"},
        ],
        "piece_types": {
            "tile": piece("rect", 64, "#596458", "#3d4943"),
            "fixed": piece("rect", 64, "#555260", "#413d4e"),
            "goal_tile": piece("rect", 64, "#957951", "#e9ca91"),
            "walk_tile": piece("rect", 64, "#557467", "#a0c5ae"),
            "treasure": {**piece("circle", 27, "#e1b395", "#322921"), "font_size": 17},
            "wanted": {**piece("circle", 30, "#f4cc80", "#53434a"), "font_size": 17},
            "entrance": {**piece("rect", 48, "#eacb92", "#332519"), "font_size": 30},
            "blocked": {**piece("rect", 44, "#51464b", "#f5c0b8"), "font_size": 28},
            "recent_entry": {**piece("rect", 44, "#9e6d45", "#ffffff"), "font_size": 28},
            "spare_tile": piece("rect", 56, "#596458", "#3d4943"),
            "spare_goal": piece("rect", 56, "#957951", "#e9ca91"),
            "rotate": {**piece("rect", 48, "#eacb92", "#332519"), "font_size": 33},
            "reachable": {**piece("circle", 11, "#d9ffe5", "#214437"), "border_color": "#214437"},
            "recent": {**piece("circle", 11, "#f3c88b", "#402720"), "border_color": "#402720"},
            **{
                f"{style}_{part}": dict(shape="rect", width=w, height=h, color=color, border_color=color)
                for style, (color, length) in CORRIDORS.items()
                for part, w, h in (("center", 16, 16), ("horizontal", length, 16), ("vertical", 16, length))
            },
            **{f"home_{i}": {**piece("circle", 26, "#34353b", color), "font_size": 17,
                           "border_color": color} for i, color in enumerate(TEAM)},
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
