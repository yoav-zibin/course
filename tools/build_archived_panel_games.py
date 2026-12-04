"""Rebuild the portable renderer for the archived structured-panel games."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES

TEXT = {
    "panel_previous": ("Previous page", "Página anterior", "Page précédente", "Vorherige Seite", "Página anterior", "上一页", "पिछला पृष्ठ", "الصفحة السابقة"),
    "panel_next": ("Next page", "Página siguiente", "Page suivante", "Nächste Seite", "Página seguinte", "下一页", "अगला पृष्ठ", "الصفحة التالية"),
    "panel_select": ("Choose this option", "Elegir esta opción", "Choisir cette option", "Diese Option wählen", "Escolher esta opção", "选择此项", "यह विकल्प चुनें", "اختر هذا الخيار"),
    "panel_team_wins": ("{names} win together!", "¡{names} ganan juntos!", "{names} gagnent ensemble !", "{names} gewinnen gemeinsam!", "{names} vencem juntos!", "{names} 共同获胜！", "{names} एक साथ जीतते हैं!", "فاز {names} معًا!"),
}
PALETTES = {
    "indigo": ("#192038", "#343755"),
    "forest": ("#182d29", "#2b423c"),
    "berry": ("#322436", "#473649"),
    "slate": ("#22313c", "#324653"),
}
TILES = ("#f3ede1", "#fac1be", "#b8d5f2", "#b9e2cd",
         "#eed9a2", "#dfcbec", "#d4d5dc", "#3e445d", "#acb6c6")


def rebuild(package, source, settings):
    english = package["declarative_ui"]["strings"]
    for index, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: versions[index] for key, versions in TEXT.items()})
    background, panel = PALETTES[settings["palette"]]
    height = settings["height"]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": height},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 620, "height": height,
             "color": background, "line_color": background},
            {"id": "body", "kind": "zone", "x": 13, "y": 143, "width": 594, "height": height - 156,
             "color": panel, "line_color": panel},
        ],
        "piece_types": {
            f"tile_{cols}_{treatment}": {
                "shape": "rect", "width": round(572 / cols - 8, 3), "height": 67, "color": color,
            }
            for cols in range(1, settings["max_cols"] + 1)
            for treatment, color in enumerate(TILES)
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 190, "turn_pause_ms": 0},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="+")
    args = parser.parse_args()
    source = (PACKAGES / "archived_panel_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        ui = package["declarative_ui"]
        if kind in {"a_house_divided", "manhattan", "tikal"}:
            map_source = path.with_name(f"{kind}_ui.js").read_text(encoding="utf-8")
            ui["ui_code"] = f"const WORDS = {json.dumps(ui['strings'], ensure_ascii=False)};\n\n" + map_source
        else:
            settings = json.loads(ui["ui_code"].removeprefix("const BOARD = ").split(";\n", 1)[0])
            rebuild(package, source, settings)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
