"""Rebuild the portable wall map and Ricochet Robots controls."""
import json
import re

from build_archived_abstract_games import PACKAGES, piece

COLORS = ("#da8e7e", "#8eaed4", "#8abc9f", "#e7c377")


def rebuild(package, source):
    english = package["declarative_ui"]["strings"]
    code = package["server_code"]
    # Share only the static walls and pure position helpers with the presentation.
    walls = re.search(r"^const WALLS = \{.*?^\};", code, re.MULTILINE | re.DOTALL)[0]
    movement = re.search(r"^function slideTo\(.*?^function manhattan\(", code, re.MULTILINE | re.DOTALL)[0]
    movement = movement.removesuffix("function manhattan(")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 568, "height": 780},
        "boards": [
            {"id": "backdrop", "kind": "free", "x": 0, "y": 0, "width": 568, "height": 780,
             "color": "#2d3b4b", "line_color": "#2d3b4b"},
            {"id": "floor", "kind": "grid", "x": 20, "y": 140, "width": 528, "height": 528, "rows": 8, "columns": 8,
             "color": "#d6c29c", "alternate_color": "#bead96", "line_color": "#687575"},
        ],
        "piece_types": {
            **{f"robot_{index}": {**piece("rect", 43, color, "#202a32"), "font_size": 20}
               for index, color in enumerate(COLORS)},
            **{f"goal_{index}": {**piece("circle", 61, color, "#202a32"), "font_size": 26} for index, color in enumerate(COLORS)},
            "available": piece("rect", 51, "#f9ebcc", "#45545e"),
            "selected": piece("rect", 55, "#fff2af", "#473d17"),
            "landing": {**piece("circle", 42, "#a7d7bb", "#1e614a"), "font_size": 26},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\nconst SIZE = 8;\n"
                   f"{walls}\n{movement}\n" + source,
        "motion": {"move_ms": 260},
    }


if __name__ == "__main__":
    path = PACKAGES / "ricochet_robots.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    rebuild(package, (PACKAGES / "ricochet_robots_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
