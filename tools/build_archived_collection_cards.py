"""Assemble portable card collection tables for the archived variants."""
import argparse
import json

from build_archived_abstract_games import PACKAGES

GAMES = {"sleeping_queens": "queens", "monopoly_deal": "properties", "unstable_unicorns": "unicorns"}
PALETTE = ("#b99479", "#9bcbd5", "#d99cae", "#ead0a5", "#dd9492", "#f1d58b", "#a8c7a0", "#9da9ce")


def queens_table(strings, source):
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 390, "height": 408},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 390, "height": 408,
             "color": "#273945", "line_color": "#4b6271"},
        ],
        "piece_types": {
            "selected": {"shape": "rect", "width": 68, "height": 58, "color": "#ffd479"},
            "available": {"shape": "rect", "width": 68, "height": 58, "color": "#a4c7cf"},
            "caption": {"shape": "rect", "width": 70, "height": 15, "color": "#00000000",
                        "font_size": 12, "text_color": "#f8ead6"},
            **{f"card_{i}": {"shape": "rect", "width": 60, "height": 50, "color": hue,
                            "font_size": 27, "text_color": "#273843"}
               for i, hue in enumerate(PALETTE[:6])},
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def rebuild_monopoly_deal(package):
    strings = package["declarative_ui"]["strings"]
    text = json.loads((PACKAGES / "locales" / "monopoly_deal.json").read_text(encoding="utf-8"))
    used = {"collect_draw", "collect_more", "collect_previous", "collect_sets", "collect_take",
            "collect_turn", "collect_wait", "collect_wins", "color_names", "money_label",
            "pass_word", "rent_word", "steal_word"}
    for locale, phrases in text.items():
        existing = strings if locale == "en" else package["translations"][locale]["client_strings"]
        localized = {key: value for key, value in existing.items()
                     if key in used or key.startswith("server_")}
        localized.update((key, value) for key, value in phrases.items() if key != "ui")
        if locale == "en":
            strings = localized
            package["ui_instructions"] = phrases["ui"]
        else:
            package["translations"][locale].update(client_strings=localized, game_ui_rules=phrases["ui"])

    types = {
        "selected": {"shape": "rect", "width": 68, "height": 50, "color": "#ffd486"},
        "playable": {"shape": "rect", "width": 68, "height": 50, "color": "#b9dfd5"},
        "complete": {"shape": "rect", "width": 42, "height": 34, "color": "#e7cf91"},
        "available": {"shape": "rect", "width": 42, "height": 34, "color": "#93e5dc"},
        "money": {"shape": "rect", "width": 62, "height": 44, "color": "#e5ead9",
                  "font_size": 15, "text_color": "#1b352f"},
        "action": {"shape": "rect", "width": 62, "height": 44, "color": "#f5dca2",
                   "font_size": 24, "text_color": "#1b352f"},
    }
    for i, hue in enumerate(PALETTE):
        types[f"card_{i}"] = {"shape": "rect", "width": 62, "height": 44, "color": hue,
                              "font_size": 22, "text_color": "#273843"}
        types[f"dot_{i}"] = {"shape": "rect", "width": 36, "height": 28, "color": hue,
                             "font_size": 13, "text_color": "#253740"}
    width, height = 390, 565
    package["declarative_ui"] = {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
                    "color": "#223d38", "line_color": "#223d38"}],
        "piece_types": types,
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False, sort_keys=True)};\n\n"
                   + (PACKAGES / "monopoly_deal_ui.js").read_text(encoding="utf-8"),
    }
    package["server_code"] = (PACKAGES / "monopoly_deal_server.js").read_text(encoding="utf-8")


def rebuild(package, kind, source):
    strings = package["declarative_ui"]["strings"]
    types = {"selected": {"shape": "rect", "width": 88, "height": 86, "color": "#ffde8e"}}
    for i, hue in enumerate(PALETTE):
        types[f"card_{i}"] = {"shape": "rect", "width": 80, "height": 78, "color": hue,
                              "font_size": 35, "text_color": "#273843"}
        types[f"dot_{i}"] = {"shape": "circle", "width": 25, "height": 25, "color": hue,
                             "font_size": 15, "text_color": "#253740"}
    return {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 620, "height": 608},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 620, "height": 608,
             "color": "#273945", "line_color": "#4b6271"},
            {"id": "collections", "kind": "zone", "x": 12, "y": 110, "width": 596, "height": 243,
             "color": "#394f5b", "line_color": "#627a84"},
        ],
        "piece_types": types,
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'kind': kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_collection_cards_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if kind == "sleeping_queens":
            queens_source = (PACKAGES / "sleeping_queens_ui.js").read_text(encoding="utf-8")
            package["declarative_ui"] = queens_table(package["declarative_ui"]["strings"], queens_source)
        elif kind == "monopoly_deal":
            rebuild_monopoly_deal(package)
        else:
            package["declarative_ui"] = rebuild(package, GAMES[kind], source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
