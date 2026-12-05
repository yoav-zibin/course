"""Rebuild declarative presentations for archived shedding games."""
import argparse
import json

from build_archived_abstract_games import PACKAGES

GAMES = ("crazy_eights_two_player", "paskahousu", "makao", "vandtia", "daifugo",
         "tien_len", "president_duel", "president_rounds")


def card_type(width, height, color, **text):
    return {"shape": "rect", "width": width, "height": height, "color": color, **text}


def rebuild(package, kind, source):
    height = 528
    field_y = 148
    field_height = 155
    if kind == "president_rounds":
        height = 622
        field_y = 289
        field_height = 143
    width = 624
    if kind == "president_duel":
        width, height = 400, 480
        field_y, field_height = 101, 133
    if kind == "crazy_eights_two_player":
        width, height = 400, 473
        field_y, field_height = 114, 120
    strings = package["declarative_ui"]["strings"]
    card_width, card_height, font_size = (48, 50, 22) if kind == "president_duel" else (68, 72, 25)
    package["declarative_ui"] = {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#203c3b", "line_color": "#355c58"},
            {"id": "field", "kind": "zone", "x": 12, "y": field_y, "width": width - 24, "height": field_height,
             "color": "#294b47", "line_color": "#41655c"},
        ],
        "piece_types": {
            "quiet": card_type(card_width, card_height, "#54736b"),
            "available": card_type(card_width, card_height, "#9adacd"),
            "selected": card_type(card_width, card_height, "#ffca6d"),
            "red": card_type(card_width - 7, card_height - 7, "#f5ead7", font_size=font_size, text_color="#ab394a"),
            "dark": card_type(card_width - 7, card_height - 7, "#f5ead7", font_size=font_size, text_color="#253d43"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=GAMES)
    args = parser.parse_args()
    reducer = (PACKAGES / "archived_shedding_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if kind in {"daifugo", "paskahousu", "tien_len", "vandtia"}:
            ui = package["declarative_ui"]
            strings = json.dumps(ui["strings"], ensure_ascii=False)
            source = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
            ui["ui_code"] = f"const WORDS = {strings};\n\n" + source
        else:
            source = reducer
            if kind in {"crazy_eights_two_player", "president_duel", "president_rounds"}:
                source = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
            rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
