"""Rebuild the checker-race board for archived backgammon relatives."""
import argparse
import json

from build_archived_abstract_games import PACKAGES, piece

GAMES = {"acey_deucey": 24, "nard": 24, "sugoroku": 24, "tabula": 24, "trictrac": 24, "duodecim_scripta": 36}


def rebuild(kind, package, source):
    if kind == "acey_deucey":
        ui = package["declarative_ui"]
        board = (PACKAGES / "acey_deucey_ui.js").read_text(encoding="utf-8")
        ui["ui_code"] = f"const WORDS = {json.dumps(ui['strings'], ensure_ascii=False)};\n\n" + board
        return
    if kind == "tabula":
        ui = package["declarative_ui"]
        tabula_source = (PACKAGES / "tabula_ui.js").read_text(encoding="utf-8")
        ui["ui_code"] = f"const WORDS = {json.dumps(ui['strings'], ensure_ascii=False)};\n\n" + tabula_source
        return
    points = GAMES[kind]
    bottom = 180 + 96 * (points // 12)
    height = bottom + 99
    settings = {"points": points, "bottom": bottom}
    if kind == "sugoroku":
        settings["absolute"] = True
    english = package["declarative_ui"]["strings"]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 626, "height": height},
        "boards": [
            {"id": "frame", "kind": "free", "x": 0, "y": 0, "width": 626, "height": height,
             "color": "#39262a", "line_color": "#39262a"},
            {"id": "inlay", "kind": "zone", "x": 19, "y": 162, "width": 587,
             "height": bottom - 176, "color": "#5e3b37", "line_color": "#ad7856"},
        ],
        "piece_types": {
            "checker_0": piece("circle", 34, "#ffe1ab", "#402526"),
            "checker_1": piece("circle", 34, "#7cc5bd", "#182c33"),
            "felt_dark": {**piece("rect", 45, "#6b4843"), "height": 79},
            "felt_light": {**piece("rect", 45, "#80584b"), "height": 79},
            "well": piece("rect", 42, "#664840", "#fff5de"),
            "die": {"shape": "dice", "width": 39, "height": 39, "color": "#fff0d1"},
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 200, "turn_pause_ms": 0},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=sorted(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_race_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
