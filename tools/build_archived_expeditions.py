"""Build the two Lost Cities editions and the Cinch partnership table."""
import argparse
import json

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"lost_cities": ("#35453d", "#4f6853", 799),
         "lost_cities_single_round": ("#394750", "#566777", 799),
         "cinch": ("#3d3340", "#624b50", 844)}
COLORS = {"yellow": "#f4d689", "white": "#e4ded0", "red": "#eea89b", "green": "#a2cdb1", "blue": "#a8cbe3"}


def lost_cities_board(strings, color, field):
    height = 698
    types = {name: tile(69, 74, fill, 31) for name, fill in COLORS.items()}
    types.update({f"pane_{name}": tile(126, 82, fill, 20) for name, fill in COLORS.items()})
    types.update({f"rank_{name}": tile(20, 22, fill, 17) for name, fill in COLORS.items()})
    types.update({
        "available": tile(77, 82, "#91d4b7", 18),
        "selected": tile(77, 82, "#ffd279", 18),
        "destination": tile(134, 90, "#91d4b7", 18),
        "empty_card": {**tile(69, 74, "#657b72", 31), "text_color": "#fff0d8"},
    })
    source = (PACKAGES / "lost_cities_ui.js").read_text(encoding="utf-8")
    return {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 680, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": height,
             "color": color, "line_color": color},
            {"id": "table", "kind": "zone", "x": 0, "y": 139, "width": 680, "height": 211,
             "color": field, "line_color": field},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def single_round_board(strings):
    width, height = 480, 438
    types = {name: tile(49, 48, fill, 25) for name, fill in COLORS.items()}
    types.update({f"route_{name}": tile(68, 50, fill, 16) for name, fill in COLORS.items()})
    types.update({f"rank_{name}": tile(14, 14, fill, 14) for name, fill in COLORS.items()})
    types.update({
        "hand_hint": tile(53, 52, "#e3eddf", 18),
        "card_hint": tile(59, 54, "#93e1ae", 18),
        "selected": tile(57, 56, "#ffd279", 18),
        "route_hint": tile(74, 56, "#93e1ae", 18),
        "empty": {**tile(49, 48, "#445b52", 24), "text_color": "#ecf1e7"},
        "deck": {**tile(49, 48, "#2b4267", 24), "text_color": "#ecf1e7"},
        "blocked": {**tile(17, 17, "#813932", 16, "circle"), "text_color": "#fff3da"},
    })
    source = (PACKAGES / "lost_cities_single_round_ui.js").read_text(encoding="utf-8")
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#20342d", "line_color": "#20342d"},
            {"id": "table", "kind": "zone", "x": 5, "y": 168, "width": 470, "height": 97,
             "color": "#374d41", "line_color": "#849d8d"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def rebuild(package, kind, source):
    color, field, height = GAMES[kind]
    strings = package["declarative_ui"]["strings"]
    if kind == "lost_cities_single_round":
        additions = json.loads((PACKAGES / "locales" / "lost_cities_single_round.json").read_text(encoding="utf-8"))
        for locale, translated in package["translations"].items():
            translated["client_strings"].update(additions[locale])
        return single_round_board({**strings, **additions["en"]})
    if kind == "lost_cities":
        return lost_cities_board(strings, color, field)
    types = {name: tile(53, 62, value, 25) for name, value in COLORS.items()}
    types.update({f"pane_{name}": tile(122, 77, value, 16) for name, value in COLORS.items()})
    types.update({
        "dark_card": tile(53, 62, "#f9eed8", 24),
        "red_card": {**tile(53, 62, "#f9eed8", 24), "text_color": "#a64758"},
        "available": tile(59, 68, "#91d4b7", 18),
        "selected": tile(63, 72, "#f5d080", 18),
        "empty_card": {**tile(53, 62, "#789088", 22), "text_color": "#f4e3c4"},
    })
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 680, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": height,
             "color": color, "line_color": color},
            {"id": "table", "kind": "zone", "x": 10, "y": 138, "width": 660, "height": 399,
             "color": field, "line_color": "#9b8d72"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'kind': kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("game", nargs="?", choices=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_expedition_ui.js").read_text(encoding="utf-8")
    for kind in (args.game,) if args.game else GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
