"""Rebuild the virtual dealer tables and Truco scenes."""
import json

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {"blackjack_table": ("#2a3940", "#375a51", 784),
         "brazilian_truco": ("#2e343c", "#3f5c4c", 670)}


def rebuild(package, kind, source):
    color, felt, height = GAMES[kind]
    strings = package["declarative_ui"]["strings"]
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 680, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": height,
             "color": color, "line_color": color},
            {"id": "felt", "kind": "zone", "x": 13, "y": 142, "width": 654, "height": height - 157,
             "color": felt, "line_color": "#a68f72"},
        ],
        "piece_types": {
            "back": {**tile(51, 69, "#687393", 27), "text_color": "#f3ddaa"},
            "dark": tile(51, 69, "#f7eddb", 24),
            "red": {**tile(51, 69, "#f7eddb", 24), "text_color": "#a64358"},
            "available": tile(60, 76, "#efc77f", 22),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps({'kind': kind})};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    template = (PACKAGES / "archived_dealer_variants_ui.js").read_text(encoding="utf-8")
    for kind in GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, template)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
