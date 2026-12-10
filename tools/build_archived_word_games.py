"""Rebuild the portable word ladder, elimination, and anagram interfaces."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = {
    "anagrams": "anagrams", "categories_elimination": "elimination",
    "categories_two_player": "categories", "geography": "elimination", "shiritori": "elimination", "word_ladder": "ladder",
}
CATEGORY_VOCABULARY = (
    "aardvark", "abalone", "adder", "albatross", "alligator", "alpaca", "anaconda",
    "anchovy", "angelfish", "ant", "anteater", "antelope", "ape", "aphid", "armadillo", "auk", "axolotl",
)
TEXT = {
    **{key: STRINGS[key] for key in ("board_turn", "board_wait", "board_wins", "board_draw")},
    "word_topic": ("Category · {topic}", "Categoría · {topic}", "Catégorie · {topic}", "Kategorie · {topic}", "Categoria · {topic}", "类别 · {topic}", "श्रेणी · {topic}", "الفئة · {topic}"),
    "word_starts": ("Starts with {letter}", "Empieza por {letter}", "Commence par {letter}", "Beginnt mit {letter}", "Começa com {letter}", "以 {letter} 开头", "{letter} से शुरू", "يبدأ بـ {letter}"),
    "word_goal": ("Reach {word}", "Llega a {word}", "Atteignez {word}", "Erreiche {word}", "Chegue a {word}", "到达 {word}", "{word} तक पहुँचें", "صل إلى {word}"),
    "word_recent": ("Recent words", "Palabras recientes", "Mots récents", "Letzte Wörter", "Palavras recentes", "最近的词", "हाल के शब्द", "الكلمات الأخيرة"),
    "word_input": ("Type a word", "Escribe una palabra", "Saisissez un mot", "Gib ein Wort ein", "Digite uma palavra", "输入一个词", "एक शब्द लिखें", "اكتب كلمة"),
    "word_submit": ("Play word", "Jugar palabra", "Jouer le mot", "Wort spielen", "Jogar palavra", "提交词语", "शब्द खेलें", "العب الكلمة"),
    "word_prev": ("Previous words", "Palabras anteriores", "Mots précédents", "Vorherige Wörter", "Palavras anteriores", "上一组词", "पिछले शब्द", "الكلمات السابقة"),
    "word_next": ("More words", "Más palabras", "Plus de mots", "Weitere Wörter", "Mais palavras", "更多词语", "और शब्द", "المزيد من الكلمات"),
    "word_pass": ("Pass", "Pasar", "Passer", "Passen", "Passar", "跳过", "पास", "مرّر"),
}


def build_anagrams_ui(package, source):
    strings = json.dumps(package["declarative_ui"]["strings"], ensure_ascii=False, sort_keys=True)
    server = package["server_code"]
    # Reuse the authoritative dictionary and its license for local word feedback.
    start = server.index("const DICT =")
    end = server.index("const PREFIXES =", start)
    return f"const WORDS = {strings};\n\n" + server[start:end] + "\n" + source


def rebuild(kind, package, source):
    mode = GAMES[kind]
    height = 590 if mode == "categories" else 436
    config = {"mode": mode}
    if mode == "categories":
        config["vocabulary"] = CATEGORY_VOCABULARY
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: localized[i] for key, localized in TEXT.items()})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 620, "height": height,
             "color": "#1a3039", "line_color": "#1a3039"},
            {"id": "prompt", "kind": "zone", "x": 15, "y": 91, "width": 590,
             "height": 171, "color": "#304952", "line_color": "#587680"},
            {"id": "recent", "kind": "zone", "x": 15, "y": 267, "width": 590,
             "height": height - 280, "color": "#284049", "line_color": "#284049"},
        ],
        "piece_types": {"letter": piece("rect", 50, "#f0cf92", "#202937")},
        "strings": english,
        "ui_code": f'const BOARD = {json.dumps(config)};\n'
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_word_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if kind == "anagrams":
            anagrams_source = (PACKAGES / "anagrams_ui.js").read_text(encoding="utf-8")
            package["declarative_ui"]["ui_code"] = build_anagrams_ui(package, anagrams_source)
        elif kind == "categories_elimination":
            spec = package["declarative_ui"]
            ui_source = (PACKAGES / "categories_elimination_ui.js").read_text(encoding="utf-8")
            words = json.dumps(spec["strings"], ensure_ascii=False, sort_keys=True)
            spec["ui_code"] = f"const SOURCE_STRINGS = {words};\n\n" + ui_source
        elif kind in ("geography", "word_ladder"):
            spec = package["declarative_ui"]
            game_source = (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8")
            words = json.dumps(spec["strings"], ensure_ascii=False, sort_keys=True)
            spec["ui_code"] = f"const WORDS = {words};\n\n" + game_source
            if kind == "word_ladder":
                package["server_code"] = (PACKAGES / "word_ladder_server.js").read_text(encoding="utf-8")
        else:
            rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
