"""Regenerate Battle Cry's board presentation and localized scene strings."""

import json
from pathlib import Path

PACKAGES = Path(__file__).resolve().parents[1] / "games" / "declarative"
LOCALES = ("en", "es", "fr", "de", "pt", "zh", "hi", "ar")
PUBLIC_PROJECTION = "\n\n// Derive the viewer’s presentation from the public rules state.\n"
RETAINED_STRINGS = {
    "over_wins", "over_none", "pass", "waiting_platform",
    "server_it_is_not_your_turn", "server_that_move_is_not_allowed", "server_the_game_is_over",
}


def rebuild(package):
    localized = json.loads((PACKAGES / "locales" / "battle_cry_strings.json").read_text())
    for index, locale in enumerate(LOCALES):
        source = (package["declarative_ui"]["strings"] if locale == "en"
                  else package["translations"][locale]["client_strings"])
        bundle = {key: value for key, value in source.items() if key in RETAINED_STRINGS}
        bundle.update({key: values[index] for key, values in localized.items()})
        if locale == "en":
            strings = bundle
        else:
            package["translations"][locale]["client_strings"] = bundle

    tiles = {
        "dark": ("#304450", "#677a80"),
        "light": ("#394e5a", "#677a80"),
        "legal": ("#395a72", "#bbddff"),
        "selected": ("#6c532c", "#ffdb86"),
        "destination": ("#53472d", "#ffdb86"),
        "recent": ("#344e49", "#8bc5ad"),
    }
    piece_types = {
        key: {"shape": "rect", "width": 71, "height": 71, "color": color, "border_color": border}
        for key, (color, border) in tiles.items()
    }
    for seat, (shape, color) in enumerate((("circle", "#bbddff"), ("hex", "#ffd1b7"))):
        piece_types[f"army_{seat}"] = {
            "shape": shape, "width": 51, "height": 51, "color": color,
            "text_color": "#1b2c37", "font_size": 23,
        }
    viewport = {"width": 429, "height": 517}
    source = (PACKAGES / "battle_cry_ui.js").read_text()
    _, marker, projection = package["declarative_ui"]["ui_code"].partition(PUBLIC_PROJECTION)
    package["declarative_ui"] = {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": viewport,
        "boards": [{"id": "field", "kind": "free", "x": 0, "y": 0, **viewport,
                    "color": "#202f3b", "line_color": "#202f3b"}],
        "piece_types": piece_types,
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n{source}{marker}{projection}",
        "motion": {"move_ms": 500, "scene_transitions": True},
    }


if __name__ == "__main__":
    path = PACKAGES / "battle_cry.json"
    package = json.loads(path.read_text())
    rebuild(package)
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n")
