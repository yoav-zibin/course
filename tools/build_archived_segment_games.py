"""Rebuild the field geometry for archived games that draw segments."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

GAMES = ("join_five", "bridg_it")
CLEAR = ("Clear selection", "Borrar selección", "Effacer la sélection", "Auswahl aufheben",
         "Limpar seleção", "清除选择", "चयन हटाएँ", "امسح التحديد")


def bridg_it_edges():
    # Preserve the archived edge IDs, grouped by owner and orientation.
    return [
        *[(i, j + .5, i + 1, j + .5) for j in range(5) for i in range(5)],
        *[(i, j + .5, i, j + 1.5) for j in range(4) for i in range(6)],
        *[(i + .5, j, i + .5, j + 1) for j in range(5) for i in range(5)],
        *[(i + .5, j, i + 1.5, j) for j in range(6) for i in range(4)],
    ]


def rebuild(kind, package, source):
    join = kind == "join_five"
    width, height, side = 602, 735 if join else 677, 528 if join else 538
    settings = {"kind": kind, "left": 37 if join else 32, "top": 112 if join else 122, "unit": 22 if join else 95,
                "margin": 11 if join else 31}
    if not join:
        settings["edges"] = bridg_it_edges()
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings["clear_line"] = CLEAR[i]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": join},
        "boards": [
            {"id": "backdrop", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#293743", "line_color": "#293743"},
            {"id": "field", "kind": "grid" if join else "free",
             **({"rows": 24, "columns": 24} if join else {}), "x": settings["left"], "y": settings["top"], "width": side,
             "height": side, "color": "#1e303a" if join else "#344954", "line_color": "#52636c" if join else "#997e70"},
        ],
        "piece_types": {
            "dot": piece("circle", 10, "#f4e4b9", "#302b37"),
            "new_dot": piece("circle", 13, "#f9c78b", "#302b37"),
            "selected": piece("circle", 19, "#f9d487", "#463b45"),
            "preview": piece("circle", 12, "#8fd6a8", "#354440"),
            "red": piece("circle", 29, "#f5ad91", "#663d42"),
            "blue": piece("circle", 29, "#a3d6df", "#374e63"),
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }
    if join:
        package["declarative_ui"]["piece_types"] = {
            "dot": piece("circle", 10, "#f4e4b9", "#302b37"),
            "new_dot": {"shape": "circle", "width": 15, "height": 15, "color": "#fff0cc", "border_color": "#f5ae59"},
            "selected": {"shape": "circle", "width": 19, "height": 19, "color": "#00000000", "border_color": "#ffd37f"},
            "endpoint": {"shape": "circle", "width": 17, "height": 17, "color": "#00000000", "border_color": "#bff0d0"},
            "preview": piece("rect", 9, "#bff0d0", "#354440"),
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    for kind in args.games:
        path = PACKAGES / (kind + ".json")
        source_name = "join_five_ui.js" if kind == "join_five" else "archived_segment_ui.js"
        source = (PACKAGES / source_name).read_text(encoding="utf-8")
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
