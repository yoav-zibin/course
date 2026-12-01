"""Rebuild memory, word-bluff, and hidden-information boards."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

GAMES = {"ghost": "ghost", "kims_game": "memory", "enchanted_forest": "forest", "black_box": "box"}
MEMORY = {
    "memorize": ("Study the eight objects", "Estudia los ocho objetos", "Mémorisez les huit objets",
                 "Präge dir die acht Gegenstände ein", "Memorize os oito objetos", "记住这八件物品",
                 "आठ वस्तुएँ याद करें", "احفظ الأشياء الثمانية"),
    "recall_prompt": ("Select the objects you remember", "Marca los objetos que recuerdes",
                      "Sélectionnez les objets dont vous vous souvenez", "Wähle die Gegenstände, an die du dich erinnerst",
                      "Selecione os objetos que lembra", "选出你记得的物品", "याद रही वस्तुएँ चुनें", "حدد الأشياء التي تتذكرها"),
    "memory_count": ("Selected · {n} of 8", "Elegidos · {n} de 8", "Sélection · {n} sur 8",
                     "Ausgewählt · {n} von 8", "Selecionados · {n} de 8", "已选 · {n}/8",
                     "चुने गए · {n}/8", "المحدد · {n} من 8"),
    "points": ("Points {n}", "Puntos {n}", "Points {n}", "Punkte {n}", "Pontos {n}",
               "分数 {n}", "अंक {n}", "النقاط {n}"),
}


def rebuild(package, mode, reducer):
    height = {"ghost":616, "memory":626, "forest":795, "box":677}[mode]
    english = package["declarative_ui"]["strings"]
    if mode == "memory":
        for i, locale in enumerate(LOCALES):
            strings = english if i == 0 else package["translations"][locale]["client_strings"]
            strings.update({key:entries[i] for key,entries in MEMORY.items()})
    settings = {"mode": mode,
                "items": list("🍎⚽🧤🔑📕") + ["✏️", "🧸", "☂️"] + list("🥄🧦🧢🪥🍋🍌🎸📎🧲🥕🔔🎲🪁🪮🧵🖍"),
                "treasures": list("♛♜◇⚿♫◉◆⚔♟▤♪✦")}
    types = {
        "glyph": piece("rect", 51, "#e4c89b", "#293548"),
        "keyboard": piece("rect", 47, "#b7cfe0", "#293548"),
        "object": piece("rect", 66, "#e4d4ab", "#293548"),
        "waypoint": piece("circle", 36, "#a8b7a4", "#263138"),
        "tree": piece("circle", 46, "#48755f", "#fce4b6"),
        "castle": piece("rect", 46, "#d3b384", "#293548"),
        "slot_a": piece("rect", 49, "#43596e"),
        "slot_b": piece("rect", 49, "#3a5065"),
        "atom": piece("rect", 49, "#dd917e", "#233140"),
        "mark": piece("rect", 49, "#efd1a0", "#233140"),
        "edge": piece("circle", 32, "#6d8a9f", "#202d38"),
        "observed": piece("circle", 33, "#e4cf99", "#233140"),
    }
    colors = ("#f5bd7c", "#92cbe2", "#b8aae0", "#d7908a")
    types.update({f"pawn_{i}": piece("circle", 21, color) for i,color in enumerate(colors)})
    base = "#29483e" if mode == "forest" else "#26394d"
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 635, "height": height},
        "boards": [{"id":"main","kind":"free","x":0,"y":0,"width":635,"height":height,
                    "color":base,"line_color":"#57778c"}],
        "piece_types": types, "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings, ensure_ascii=False)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + reducer,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    reducer = (PACKAGES / "archived_deduction_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(package, GAMES[kind], reducer)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
