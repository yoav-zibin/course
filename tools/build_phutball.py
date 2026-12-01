"""Rebuild the portable Phutball field and jump previews."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

CANCEL = ("Cancel kick", "Cancelar el tiro", "Annuler le tir", "Schuss abbrechen",
          "Cancelar o chute", "取消踢球", "किक रद्द करें", "ألغِ الركلة")


def rebuild(package, source):
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings["cancel_aim"] = CANCEL[i]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 598, "height": 929, "camera_controls": True},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": 598, "height": 929,
             "color": "#293d3d", "line_color": "#293d3d"},
            {"id": "field", "kind": "grid", "x": 29, "y": 136, "width": 540, "height": 684,
             "rows": 19, "columns": 15, "color": "#4b6b5c", "alternate_color": "#536f61", "line_color": "#6f8a76"},
        ],
        "piece_types": {
            "man": piece("circle", 26, "#d6b68a", "#504f56"),
            "ball": piece("circle", 31, "#eee6b0", "#263c40"),
            "landing": piece("circle", 22, "#8cdcbe", "#eaf3d7"),
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 180},
    }


if __name__ == "__main__":
    path = PACKAGES / "phutball.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    rebuild(package, (PACKAGES / "phutball_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
