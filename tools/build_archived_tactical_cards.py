"""Compile the scene descriptions for four archived tactical card games."""
import json
import re

from build_archived_abstract_games import PACKAGES

GAMES = {
    "dead_mans_draw": ("#322925", "#4b3630", 657),
    "balloon_cup": ("#25374d", "#344e67", 692),
    "hanamikoji": ("#3c293a", "#543c51", 689),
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
    return {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 680, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": height,
             "color": bg, "line_color": bg},
            {"id": "table", "kind": "zone", "x": 12, "y": 145, "width": 656, "height": 304,
             "color": field, "line_color": "#998776"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(board)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    source = (PACKAGES / "archived_tactical_cards_ui.js").read_text(encoding="utf-8")
    for kind in GAMES:
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        package["declarative_ui"] = rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
