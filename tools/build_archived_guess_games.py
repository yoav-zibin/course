"""Rebuild the portable deduction boards for archived code and word games."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

TEXT = {
    "guess_previous": ("Earlier guesses", "Intentos anteriores", "Essais précédents", "Frühere Versuche", "Tentativas anteriores", "较早的猜测", "पहले के अनुमान", "التخمينات السابقة"),
    "guess_next": ("Later guesses", "Intentos posteriores", "Essais suivants", "Spätere Versuche", "Tentativas posteriores", "较晚的猜测", "बाद के अनुमान", "التخمينات التالية"),
    "guess_set": ("Set code", "Fijar código", "Fixer le code", "Code festlegen", "Definir código", "设定密码", "कोड तय करें", "ثبّت الرمز"),
    "guess_send": ("Guess", "Adivinar", "Deviner", "Raten", "Adivinhar", "猜测", "अनुमान लगाएँ", "خمّن"),
    "guess_remove": ("Remove last peg", "Quitar la última ficha", "Retirer le dernier pion", "Letzten Stift entfernen", "Remover a última peça", "移除最后一枚钉", "आखिरी गोटी हटाएँ", "أزل القطعة الأخيرة"),
    "guess_color": ("Color {n}", "Color {n}", "Couleur {n}", "Farbe {n}", "Cor {n}", "颜色 {n}", "रंग {n}", "اللون {n}"),
    "guess_feedback": ("{exact} exact · {partial} misplaced", "{exact} exactos · {partial} desplazados", "{exact} exacts · {partial} déplacés", "{exact} richtig · {partial} versetzt", "{exact} exatos · {partial} deslocados", "{exact} 位置正确 · {partial} 位置不对", "{exact} सही जगह · {partial} गलत जगह", "{exact} في موضعها · {partial} في موضع آخر"),
    "guess_matches": ("{n} shared letters", "{n} letras en común", "{n} lettres en commun", "{n} gemeinsame Buchstaben", "{n} letras em comum", "{n} 个相同字母", "{n} साझा अक्षर", "{n} أحرف مشتركة"),
    "guess_pico": ("{exact} Fermi · {partial} Pico", "{exact} Fermi · {partial} Pico", "{exact} Fermi · {partial} Pico", "{exact} Fermi · {partial} Pico", "{exact} Fermi · {partial} Pico", "{exact} 位置正确 · {partial} 位置不对", "{exact} सही जगह · {partial} गलत जगह", "{exact} في موضعها · {partial} في موضع آخر"),
    "guess_solution": ("Solution", "Solución", "Solution", "Lösung", "Solução", "答案", "उत्तर", "الحل"),
    "guess_mark_0": ("{letter} is absent", "{letter} no aparece", "{letter} est absent", "{letter} fehlt", "{letter} está ausente", "没有字母 {letter}", "{letter} नहीं है", "{letter} غير موجود"),
    "guess_mark_1": ("{letter} is in another position", "{letter} está en otra posición", "{letter} est ailleurs", "{letter} ist an anderer Stelle", "{letter} está em outra posição", "字母 {letter} 位置不对", "{letter} दूसरी जगह है", "{letter} في موضع آخر"),
    "guess_mark_2": ("{letter} is in the right position", "{letter} está en la posición correcta", "{letter} est bien placé", "{letter} ist an der richtigen Stelle", "{letter} está na posição correta", "字母 {letter} 位置正确", "{letter} सही जगह है", "{letter} في موضعه الصحيح"),
    "reveal_two": ("The codes were {one} and {two}.", "Los códigos eran {one} y {two}.", "Les codes étaient {one} et {two}.", "Die Codes waren {one} und {two}.", "Os códigos eram {one} e {two}.", "密码是 {one} 和 {two}。", "कोड {one} और {two} थे।", "كان الرمزان {one} و{two}."),
}
PEG_COLORS = ("#f1a39c", "#94bfef", "#87ccac", "#f1d77c", "#f4b286", "#bbafeb", "#efacd1", "#cbb1a1")


def rebuild(package, source, settings):
    english = package["declarative_ui"]["strings"]
    for index, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        for key, versions in TEXT.items():
            strings.setdefault(key, versions[index])
    peg_game = settings["mode"] == "pegs"
    height = 574 if peg_game else 466
    types = {
        "mark_0": piece("rect", 34, "#4d586b", "#fff2dc"),
        "mark_1": piece("rect", 34, "#e8c67c", "#282733"),
        "mark_2": piece("rect", 34, "#92d8b3", "#203032"),
    }
    if peg_game:
        for number, color in enumerate(PEG_COLORS):
            types[f"peg_{number}"] = piece("circle", 32, color, "#23263a")
            types[f"pick_{number}"] = piece("circle", 42, color, "#23263a")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 620, "height": height,
             "color": "#213444", "line_color": "#213444"},
            {"id": "history", "kind": "zone", "x": 16, "y": 117, "width": 588, "height": 318,
             "color": "#2b4355", "line_color": "#597989"},
        ],
        "piece_types": types,
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="+")
    args = parser.parse_args()
    source = (PACKAGES / "archived_guess_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind in {"bagels", "bulls_and_cows_duel", "mini_mastermind", "super_mastermind", "ultimate_mastermind"}:
            print(f"{kind} uses the presentation in its own package.")
            continue
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if kind in {"dordle", "mastermind_shared_code", "mini_bulls_and_cows"}:
            ui = package["declarative_ui"]
            reducer = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
            if kind == "mini_bulls_and_cows":
                ui["ui_code"] = reducer
            else:
                constant = "WORDS" if kind == "dordle" else "SOURCE_STRINGS"
                ui["ui_code"] = f"const {constant} = {json.dumps(ui['strings'], ensure_ascii=False)};\n\n" + reducer
            path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            continue
        ui_code = package["declarative_ui"]["ui_code"]
        settings = json.loads(ui_code.removeprefix("const BOARD = ").split(";\n", 1)[0])
        rebuild(package, source, settings)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
