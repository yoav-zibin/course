"""Rebuild archived dice sheets and small hidden-hand table games."""
import argparse
import json

from build_archived_abstract_games import PACKAGES

GAMES = {"the_little_orchard": "orchard", "yahtzee": "yahtzee",
         "spellbinder": "spellbinder", "nain_jaune": "nain_jaune", "goita": "goita"}


def piece(shape, width, height, color, **text):
    return {"shape": shape, "width": width, "height": height, "color": color, **text}


def rebuild(package, kind, source):
    if kind == "orchard":
        return rebuild_orchard(package, source)
    if kind == "yahtzee":
        return rebuild_yahtzee(package, source)
    if kind == "spellbinder":
        return rebuild_spellbinder(package, source)
    height = {"nain_jaune": 640}.get(kind, 565)
    strings = package["declarative_ui"]["strings"]
    types = {
        "edge": piece("rect", 76, 84, "#89d0c2"),
        "selected": piece("rect", 72, 78, "#f5cd86", font_size=32, text_color="#333848"),
        "cool": piece("rect", 65, 74, "#ece8d7", font_size=28, text_color="#263b46"),
        "red": piece("rect", 65, 74, "#ece8d7", font_size=28, text_color="#a23947"),
        "die": piece("rect", 83, 83, "#f1e5cf", font_size=55, text_color="#38494f"),
        "die_hold": piece("rect", 83, 83, "#eacc86", font_size=55, text_color="#38494f"),
        "unrolled": piece("circle", 60, 60, "#536b63", font_size=26, text_color="#dddcbf"),
        "progress": piece("circle", 60, 60, "#d5bb83", font_size=26, text_color="#30474b"),
    }
    flowers = ("#da8c96", "#edcd7e", "#92bed7", "#b19bc7", "#e3e6d6")
    for i, color in enumerate(flowers):
        types[f"flower_{i}"] = piece("rect", 72, 76, color, font_size=35, text_color="#31414b")
    if kind == "nain_jaune":
        types = {
            "cool": piece("rect", 88, 66, "#e4e4dc", font_size=33, text_color="#263b46"),
            "red": piece("rect", 88, 66, "#e4e4dc", font_size=33, text_color="#963545"),
            "playable_black": piece("rect", 96, 72, "#b6efcf", font_size=34, text_color="#263b46"),
            "playable_red": piece("rect", 96, 72, "#b6efcf", font_size=34, text_color="#893241"),
            "pass_button": piece("rect", 154, 64, "#f4d58b", font_size=24, text_color="#263b46"),
            "prize": piece("rect", 108, 42, "#25443f", font_size=22, text_color="#f7e8d9"),
            "yellow_prize": piece("rect", 108, 42, "#f4d58b", font_size=22, text_color="#263b46"),
        }
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 620, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 620, "height": height,
             "color": "#293e43", "line_color": "#506760"},
            {"id": "felt", "kind": "zone", "x": 12, "y": 185 if kind == "nain_jaune" else 138,
             "width": 596, "height": {"nain_jaune": 441}.get(kind, 400),
             "color": "#3e5554", "line_color": "#627972"},
        ],
        "piece_types": types,
        "strings": strings,
        "ui_code": ("" if kind == "nain_jaune" else f"const BOARD = {json.dumps({'kind': kind})};\n")
                   + f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def rebuild_orchard(package, source):
    width, height = 390, 590
    strings = package["declarative_ui"]["strings"]
    types = {
        "edge": piece("rect", 66, 58, "#fff0a0"),
        "empty": piece("rect", 56, 48, "#314942"),
        "reveal": piece("rect", 66, 58, "#fff2cf", font_size=32, text_color="#1c372b"),
        "fruit": piece("circle", 33, 33, "#314942", font_size=21, text_color="#d5e7d2"),
        "track": piece("circle", 34, 34, "#314942", font_size=18, text_color="#f0efd9"),
        "track_active": piece("circle", 37, 37, "#ffe3a1", font_size=18, text_color="#1c372b"),
        "raven_marker": piece("circle", 33, 33, "#e4d7a9", font_size=24, text_color="#1c372b"),
    }
    for index, color in enumerate(("#f1a3a2", "#f9d879", "#a4d1f2", "#cab5ef", "#fffae8")):
        types[f"flower_{index}"] = piece("rect", 56, 48, color, font_size=32, text_color="#203b30")
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#203b30", "line_color": "#203b30"},
            {"id": "felt", "kind": "zone", "x": 10, "y": 164, "width": 370, "height": 185,
             "color": "#3e5b4c", "line_color": "#58806c"},
        ],
        "piece_types": types,
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def rebuild_spellbinder(package, source):
    width, height = 440, 630
    strings = package["declarative_ui"]["strings"]
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": width,
             "height": height, "color": "#1b3037", "line_color": "#1b3037"},
            {"id": "first_wizard", "kind": "zone", "x": 12, "y": 108,
             "width": 204, "height": 218, "color": "#29444b", "line_color": "#607374"},
            {"id": "second_wizard", "kind": "zone", "x": 224, "y": 108,
             "width": 204, "height": 218, "color": "#29444b", "line_color": "#607374"},
        ],
        "piece_types": {
            "gesture": piece("rect", 58, 58, "#e9e5d7", font_size=34, text_color="#263b46"),
            "selected": piece("rect", 58, 58, "#f5c370", font_size=34, text_color="#263b46"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def rebuild_yahtzee(package, source):
    width, height = 620, 678
    strings = package["declarative_ui"]["strings"]
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": width,
             "height": height, "color": "#213935", "line_color": "#213935"},
        ],
        "piece_types": {
            "die": piece("dice", 80, 80, "#f7efdf", text_color="#213935"),
            "empty_die": piece("rect", 80, 80, "#39554e"),
            "held": piece("rect", 94, 94, "#edbd63"),
            "roll_button": piece("rect", 196, 50, "#edbd63", font_size=23, text_color="#213935"),
            "open_score": piece("rect", 274, 46, "#d4e5d8", font_size=21, text_color="#213935"),
            "empty_score": piece("rect", 274, 46, "#39554e", font_size=21, text_color="#dfede4"),
            "filled_score": piece("rect", 274, 46, "#2c453f", font_size=21, text_color="#dfede4"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    for game in args.games:
        if game not in GAMES:
            parser.error(f"Unknown game: {game}")
        kind = GAMES[game]
        filename = {
            "orchard": "the_little_orchard_ui.js",
            "yahtzee": "yahtzee_ui.js",
            "spellbinder": "spellbinder_ui.js",
            "nain_jaune": "nain_jaune_ui.js",
        }.get(kind, "archived_hand_tables_ui.js")
        source = (PACKAGES / filename).read_text(encoding="utf-8")
        path = PACKAGES / f"{game}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        if kind == "yahtzee":
            package["server_code"] = (PACKAGES / "yahtzee_rules.js").read_text(encoding="utf-8")
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
