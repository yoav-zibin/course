"""Rebuild the archived star-counting and subtraction games."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = {
    "dragonimo": {"total": 10, "mode": "dragonimo"},
    "count_to_three": {"total": 3, "mode": "count"},
    "nine_stars_demo": {"total": 9, "maxTake": 2},
    "solo_countdown": {"total": 3, "maxTake": 1},
    "star_count": {"total": 5, "mode": "count"},
    "tap_to_10": {"total": 10, "mode": "tap"},
}
TEXT = {
    **{key: STRINGS[key] for key in ("board_turn", "board_wait", "board_wins")},
    "stars_progress": ("{count} of {total}", "{count} de {total}", "{count} sur {total}", "{count} von {total}", "{count} de {total}", "{count} / {total}", "{total} में से {count}", "{count} من {total}"),
    "stars_left": ("Stars left · {count}", "Estrellas restantes · {count}", "Étoiles restantes · {count}", "Übrige Sterne · {count}", "Estrelas restantes · {count}", "剩余星星 · {count}", "बचे तारे · {count}", "النجوم المتبقية · {count}"),
    "stars_add": ("Add one", "Añadir uno", "Ajouter un", "Einen hinzufügen", "Adicionar um", "增加一个", "एक जोड़ें", "أضف واحدًا"),
    "stars_add_count": ("Add {n}", "Añadir {n}", "Ajouter {n}", "{n} hinzufügen", "Adicionar {n}", "增加 {n} 个", "{n} जोड़ें", "أضف {n}"),
    "stars_take": ("Take {n}", "Tomar {n}", "Prendre {n}", "{n} nehmen", "Pegar {n}", "取走 {n} 个", "{n} लें", "خذ {n}"),
}


def rebuild(kind, package, source):
    game = GAMES[kind]
    height = 316 if game["total"] > 5 else 234
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: versions[i] for key, versions in TEXT.items()})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 520, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 520, "height": height,
             "color": "#242c48", "line_color": "#242c48"},
            {"id": "tray", "kind": "zone", "x": 15, "y": 134, "width": 490,
             "height": height - 148, "color": "#3d4968", "line_color": "#617191"},
        ],
        "piece_types": {
            "full": {**piece("circle", 64, "#eac275", "#312a47"), "font_size": 37},
            "empty": {**piece("circle", 64, "#566285", "#b2bbd0"), "font_size": 37},
        },
        "strings": english,
        "ui_code": f"const GAME = {json.dumps(game)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_stars_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
