"""Compile the scene descriptions for four archived tactical card games."""
import argparse
import json
import re

from build_archived_abstract_games import PACKAGES

GAMES = {
    "dead_mans_draw": ("#322925", "#4b3630", 678),
    "balloon_cup": ("#25374d", "#344e67", 692),
    "hanamikoji": ("#3c293a", "#543c51", 794),
    "sea_salt_and_paper": ("#203b49", "#335463", 665),
}

COLORS = {
    "parchment": "#eeddba",
    "gray": "#ccd1cf",
    "blue": "#9ac6eb",
    "green": "#a4d2b1",
    "yellow": "#f4d47d",
    "red": "#efa59a",
    "navy": "#91abd9",
    "sky": "#a8d7f3",
    "black": "#b0bbc3",
    "white": "#f4eadd",
    "purple": "#c7b3e6",
    "silver": "#d0dedb",
    "peach": "#f1c39f",
    "pink": "#eab3ca",
    "orange": "#eeb48e",
}


def tile(width, height, color, size, shape="rect"):
    return {"shape": shape, "width": width, "height": height, "color": color,
            "font_size": size, "text_color": "#2c3544"}


def rebuild(package, kind, source):
    bg, field, height = GAMES[kind]
    board = {"kind": kind}
    if kind == "sea_salt_and_paper":
        block = package["server_code"].split("const CARD_DEFS = [", 1)[1].split("];", 1)[0]
        board["cards"] = {card: [group, color] for card, group, color in re.findall(
            r'\["(\w+)", "(\w+)", "(\w+)"\]', block)}
    types = {name: tile(52, 66, color, 24) for name, color in COLORS.items()}
    types.update({"portrait_" + str(i): tile(52, 66, COLORS[color], 28) for i, color in enumerate(
        ("purple", "red", "yellow", "blue", "orange", "green", "pink"))})
    types.update({"chip_" + color: tile(27, 27, COLORS[color], 16)
                  for color in ("gray", "blue", "green", "yellow", "red")})
    types.update({
        "available": tile(58, 72, "#79beb0", 15),
        "selected": tile(62, 76, "#ffd279", 15),
        "placement": tile(150, 51, "#9ccfbe", 15),
        "mountain": tile(126, 67, "#bface0", 39),
        "plain": tile(126, 67, "#a2d7b7", 39),
        "favor_a": tile(34, 34, "#f0bb9e", 21, "circle"),
        "favor_b": tile(34, 34, "#abd6df", 21, "circle"),
        "favor_empty": tile(34, 34, "#d8ccba", 21, "circle"),
    })
    strings = package["declarative_ui"]["strings"]
    width = 680
    field_x, field_y, field_height = 12, 145, 304
    if kind == "dead_mans_draw":
        source = (PACKAGES / "dead_mans_draw_ui.js").read_text(encoding="utf-8")
        types.update({
            "bank_card": tile(52, 46, COLORS["parchment"], 25),
            "legal_choice": tile(118, 42, "#9ccfbe", 16),
            "bust_choice": tile(118, 42, "#f0bb9e", 16),
        })
        field_y, field_height = 229, 412
    if kind == "sea_salt_and_paper":
        width = 480
        field_x, field_y, field_height = 8, 187, 92
        types = {name: tile(106, 56, color, 20) for name, color in COLORS.items()}
        types.update({
            "available": tile(114, 64, "#79beb0", 20),
            "selected": tile(114, 64, "#ffd279", 20),
        })
        source = (PACKAGES / "sea_salt_and_paper_ui.js").read_text(encoding="utf-8")
    if kind == "hanamikoji":
        width = 470
        field_x, field_y, field_height = 10, 172, 168
        for i in range(7):
            portrait = types["portrait_" + str(i)]
            types["geisha_" + str(i)] = {**portrait, "width": 48, "height": 47}
        source = (PACKAGES / "hanamikoji_ui.js").read_text(encoding="utf-8")
    return {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": bg, "line_color": bg},
            {"id": "table", "kind": "zone", "x": field_x, "y": field_y, "width": width - 2 * field_x, "height": field_height,
             "color": field, "line_color": "#998776"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": ("" if kind == "dead_mans_draw" else f"const BOARD = {json.dumps(board)};\n")
                   + f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    source = (PACKAGES / "archived_tactical_cards_ui.js").read_text(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("game", nargs="?", choices=GAMES)
    args = parser.parse_args()
    for kind in ([args.game] if args.game else GAMES):
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
