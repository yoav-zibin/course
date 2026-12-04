"""Rebuild the serpentine trail for the archived Carrot Dash rules."""
import json

from build_archived_abstract_games import PACKAGES, piece

TILES = {
    "B": ("#446350", "#f1d998"), "F": ("#ad6748", "#fff0c9"), "C": ("#af774b", "#fff1ce"),
    "H": ("#78615a", "#fff1ce"), "T": ("#5d8375", "#fff1ce"), "S": ("#546849", "#fff1ce"),
    "N": ("#7d6755", "#fff1ce"),
}
HARE_COLORS = ("#e9c67f", "#aad5bc", "#f0a497", "#bfc4ea", "#f5dbb5", "#9dccdc")


def rebuild(package, source):
    strings = package["declarative_ui"]["strings"]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 532, "height": 788, "camera_controls": True},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": 532, "height": 788,
             "color": "#293a36", "line_color": "#293a36"},
            {"id": "track", "kind": "free", "x": 14, "y": 119, "width": 504, "height": 448,
             "color": "#49564a", "line_color": "#ba9b69"},
        ],
        "piece_types": {
            **{f"tile_{k}": {**piece("rect", 49, color, "#2e4039"), "text_color": text, "font_size": 20}
               for k, (color, text) in TILES.items()},
            **{f"tile_{k}_legal": piece("rect", 50, "#ffe69c")
               for k in TILES},
            "kind": {**piece("rect", 36, "#293a36", "#293a36"), "height": 16,
                     "text_color": "#f7ead3", "font_size": 15},
            "turn_ring": piece("circle", 22, "#ffe69c", "#ffe69c"),
            **{f"hare_{i}": {**piece("circle", 15, color, "#303633"), "font_size": 10}
               for i, color in enumerate(HARE_COLORS)},
            "cost": {**piece("rect", 43, "#f3df9a", "#433f2e"), "height": 22, "font_size": 18},
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220},
    }


if __name__ == "__main__":
    path = PACKAGES / "carrot_dash.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    rebuild(package, (PACKAGES / "carrot_dash_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
