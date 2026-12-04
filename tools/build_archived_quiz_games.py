"""Rebuild the archived free-text trivia games' presentation."""
import argparse
import json

from build_archived_abstract_games import PACKAGES, piece

GAMES = {"history_trivia", "science_trivia", "geography_trivia", "general_knowledge_trivia", "movie_trivia"}


def rebuild(package, source):
    english = package["declarative_ui"]["strings"]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 600, "height": 458},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": 600, "height": 458,
             "color": "#19243a", "line_color": "#19243a"},
            {"id": "question_card", "kind": "zone", "x": 23, "y": 88, "width": 554, "height": 175,
             "color": "#2d3a59", "line_color": "#647597"},
            {"id": "score_card", "kind": "zone", "x": 23, "y": 278, "width": 554, "height": 82,
             "color": "#23324a", "line_color": "#465b77"},
        ],
        "piece_types": {
            "right": piece("circle", 26, "#9adec5", "#19352f"),
            "wrong": piece("circle", 26, "#ffc2aa", "#4e3030"),
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def rebuild_geography(package):
    strings = package["declarative_ui"]["strings"]
    source = (PACKAGES / "geography_trivia_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 480, "height": 369},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": 480, "height": 369,
             "color": "#19243a", "line_color": "#19243a"},
            {"id": "question_card", "kind": "zone", "x": 12, "y": 48, "width": 456, "height": 140,
             "color": "#2d3a59", "line_color": "#647597"},
            {"id": "score_card", "kind": "zone", "x": 12, "y": 196, "width": 456, "height": 73,
             "color": "#23324a", "line_color": "#465b77"},
        ],
        "piece_types": {
            "right": piece("circle", 23, "#9adec5", "#19352f"),
            "wrong": piece("circle", 23, "#ffc2aa", "#4e3030"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=sorted(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_quiz_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if kind == "geography_trivia":
            rebuild_geography(package)
        elif kind in {"general_knowledge_trivia", "history_trivia", "science_trivia", "movie_trivia"}:
            presentation = package["declarative_ui"]
            strings = json.dumps(presentation["strings"], ensure_ascii=False)
            source_name = "movie_trivia" if kind == "movie_trivia" else "general_knowledge_trivia"
            game_source = (PACKAGES / f"{source_name}_ui.js").read_text(encoding="utf-8")
            presentation["ui_code"] = f"const WORDS = {strings};\n\n" + game_source
        else:
            rebuild(package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
