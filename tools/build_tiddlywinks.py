"""Rebuild the Tiddlywinks board and its exact landing targets."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece
from build_carrom import UI_TEXT

TEXT = {
    "clear_aim": UI_TEXT["clear_aim"],
    "select_wink": ("Choose a wink to flick", "Elige una ficha", "Choisissez un jeton", "Wähle einen Spielstein",
                    "Escolha uma ficha", "选择要弹出的棋子", "उछालने के लिए गोटी चुनें", "اختر قرصًا لقذفه"),
    "select_landing": ("Choose where it lands", "Elige dónde cae", "Choisissez où il atterrit", "Wähle das Landefeld",
                       "Escolha onde ela cai", "选择落点", "उतरने का खाना चुनें", "اختر موقع الهبوط"),
    "cell_wink": ("Select the wink on {cell}", "Elige la ficha en {cell}", "Choisissez le jeton en {cell}",
                  "Wähle den Stein auf {cell}", "Escolha a ficha em {cell}", "选择 {cell} 上的棋子",
                  "{cell} पर गोटी चुनें", "اختر القرص على {cell}"),
    "potted": ("{name} · {score}/4",) * len(LOCALES),
}


def rebuild(package, source):
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: words[i] for key, words in TEXT.items()})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 600, "height": 716},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": 600, "height": 716,
             "color": "#293b40", "line_color": "#293b40"},
            {"id": "table", "kind": "grid", "x": 30, "y": 104, "width": 539, "height": 539, "rows": 7, "columns": 7,
             "color": "#537167", "alternate_color": "#618477", "line_color": "#809487"},
        ],
        "piece_types": {
            "cup": piece("circle", 60, "#263e42", "#ddbd83"), "selected": piece("circle", 66, "#e0bb77"),
            "first": piece("circle", 49, "#e5ad84", "#4c3d49"), "second": piece("circle", 49, "#89c8cb", "#2f4447"),
            "landing": piece("circle", 36, "#00000000", "#efd894"),
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220},
    }


if __name__ == "__main__":
    path = PACKAGES / "tiddlywinks.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    rebuild(package, (PACKAGES / "tiddlywinks_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
