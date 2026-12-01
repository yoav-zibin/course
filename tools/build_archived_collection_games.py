"""Rebuild collection boards for archived spinner and dice games."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

GAMES = {
    "cootie": ("cootie", [1, 1, 2, 2, 1, 6]),
    "hi_ho_cherry_o": ("cherries", []),
    "pretty_pretty_princess": ("princess", [1, 2, 1, 1, 1, 1]),
}
PARTS = {
    "cootie": (
        ("Body", "Cuerpo", "Corps", "Körper", "Corpo", "身体", "शरीर", "الجسم"),
        ("Head", "Cabeza", "Tête", "Kopf", "Cabeça", "头", "सिर", "الرأس"),
        ("Antennae", "Antenas", "Antennes", "Fühler", "Antenas", "触角", "स्पर्शक", "قرون الاستشعار"),
        ("Eyes", "Ojos", "Yeux", "Augen", "Olhos", "眼睛", "आँखें", "العينان"),
        ("Snout", "Trompa", "Trompe", "Rüssel", "Tromba", "口器", "सूंड", "الخرطوم"),
        ("Legs", "Patas", "Pattes", "Beine", "Pernas", "腿", "पैर", "الأرجل"),
    ),
    "princess": (
        ("Ring", "Anillo", "Bague", "Ring", "Anel", "戒指", "अंगूठी", "الخاتم"),
        ("Earrings", "Pendientes", "Boucles", "Ohrringe", "Brincos", "耳环", "बालियाँ", "الأقراط"),
        ("Necklace", "Collar", "Collier", "Kette", "Colar", "项链", "हार", "العقد"),
        ("Bracelet", "Pulsera", "Bracelet", "Armband", "Pulseira", "手链", "कंगन", "السوار"),
        ("Crown", "Corona", "Couronne", "Krone", "Coroa", "王冠", "मुकुट", "التاج"),
        ("Black ring", "Anillo negro", "Bague noire", "Schwarzer Ring", "Anel preto", "黑戒指", "काली अंगूठी", "الخاتم الأسود"),
    ),
}
LAST = ("Last result · {name}", "Último resultado · {name}", "Dernier résultat · {name}", "Letztes Ergebnis · {name}",
        "Último resultado · {name}", "上次结果 · {name}", "पिछला नतीजा · {name}", "آخر نتيجة · {name}")


def rebuild(kind, package, source):
    mode, caps = GAMES[kind]
    settings = {"kind": mode, "caps": caps}
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings["collection_last"] = LAST[i]
        strings.update({f"collection_part_{j}": label[i] for j, label in enumerate(PARTS.get(mode, ()))})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": 577},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 620, "height": 577,
             "color": "#30374d", "line_color": "#30374d"},
        ],
        "piece_types": {
            "panel": {**piece("rect", 272, "#44536a"), "height": 197, "border_color": "#7c879a"},
            "filled": {**piece("circle", 40, "#f2cc81", "#352e42"), "font_size": 15},
            "partial": {**piece("circle", 40, "#8fd1b7", "#203c3b"), "font_size": 15},
            "blank": {**piece("circle", 40, "#606b84", "#f2e9d5"), "font_size": 15},
            "blocked": {**piece("circle", 40, "#231f2f", "#f5a9ac"), "font_size": 19},
            "rolled": {**piece("rect", 43, "#efd199", "#322c40"), "font_size": 22},
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_collection_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
