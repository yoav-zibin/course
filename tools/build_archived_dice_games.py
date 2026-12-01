"""Build portable dice tables using the archived roll and legal-choice views."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

GAMES = {
    "barbut", "bau_cua", "beetle", "cho_han", "choboichi", "chuck_a_luck", "cosmic_wimpout",
    "crown_and_anchor", "dreidel", "hazard", "keno", "kitsune_bakuchi", "macao", "mexico",
    "pass_the_pigs", "poker_dice", "sic_bo",
}
FACES = {
    "bau_cua": ["🎃", "🦀", "🐟", "🦌", "🐓", "🦐"],
    "crown_and_anchor": ["♛", "⚓", "♥", "♦", "♣", "♠"],
    "dreidel": ["נ", "ג", "ה", "ש"],
    "poker_dice": ["9", "10", "J", "Q", "K", "A"],
    "cosmic_wimpout": [None, "2", "3", "4", "5", None, None, None, None, "10"],
}
SPIN = ("Spin", "Girar", "Tourner", "Drehen", "Girar", "转动", "घुमाएँ", "أدر")
COPY = {
    "dice_add": ("Add one point to {face}", "Añadir un punto a {face}", "Ajouter un point à {face}", "Einen Punkt auf {face} setzen", "Adicionar um ponto a {face}", "为 {face} 加一点", "{face} पर एक अंक बढ़ाएँ", "أضف نقطة إلى {face}"),
    "dice_remove": ("Remove one point from {face}", "Quitar un punto de {face}", "Retirer un point de {face}", "Einen Punkt von {face} abziehen", "Retirar um ponto de {face}", "从 {face} 减一点", "{face} से एक अंक हटाएँ", "أزل نقطة من {face}"),
    "dice_confirm": ("Play these stakes", "Jugar estas apuestas", "Jouer ces mises", "Diese Einsätze spielen", "Jogar estas apostas", "确认这些点数", "इन दाँवों से खेलें", "العب بهذه الرهانات"),
}


def rebuild(kind, package, source):
    height = 601 if kind == "keno" else 503 if kind in {"beetle", "bau_cua"} else 440
    background, panel = (
        ("#253040", "#344953") if kind != "dreidel" else ("#302c4a", "#504569")
    )
    settings = {"kind": kind, "height": height, "faces": FACES.get(kind)}
    selector = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = dict(selector if locale == "en" else package["translations"][locale]["client_strings"])
        if kind == "bau_cua":
            strings.update({key: versions[i] for key, versions in COPY.items()})
        if kind == "dreidel":
            strings["dice_spin"] = SPIN[i]
        if locale == "en":
            english = strings
        else:
            package["translations"][locale]["client_strings"] = strings
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": height},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 620, "height": height,
             "color": background, "line_color": background},
            {"id": "tray", "kind": "zone", "x": 20, "y": 181, "width": 580,
             "height": 363 if kind == "keno" else 108, "color": panel, "line_color": "#83775e"},
        ],
        "piece_types": {
            "die": piece("rect", 76, "#f3e4c7", "#283540"),
            "picked": piece("rect", 76, "#edc978", "#283540"),
            "number": piece("rect", 40, "#617680", "#f5eddc"),
            "drawn_number": piece("rect", 40, "#a6d0c2", "#253540"),
            "selected_number": piece("rect", 40, "#f0cf79", "#382f36"),
            "body": piece("circle", 86, "#86c7b1"),
            "head": piece("circle", 44, "#eed59f"),
            "wing": piece("circle", 40, "#c6b8e8"),
            "eye": piece("circle", 9, "#282f3c"),
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings, ensure_ascii=False)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 250, "turn_pause_ms": 0},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=sorted(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_dice_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
