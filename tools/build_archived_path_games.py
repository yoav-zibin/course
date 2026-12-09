"""Rebuild the board tracks and clue panels for archived family games."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

GAMES = {"careers":"careers","mall_madness":"mall","mystery_date":"date",
         "pay_day":"payday","clue_jr":"clue"}
TEXT = {
    "deck_left": ("Deck · {n}", "Mazo · {n}", "Pioche · {n}", "Stapel · {n}",
                  "Baralho · {n}", "牌堆 · {n}", "गड्डी · {n}", "الرزمة · {n}"),
    "items_count": ("{n} to buy", "Faltan {n}", "{n} à acheter", "{n} zu kaufen",
                    "{n} para comprar", "还需买 {n} 件", "{n} खरीदने हैं", "تبقّى {n} للشراء"),
    "shopping_list": ("Your shopping list · {items}", "Tu lista de compras · {items}",
                      "Votre liste d’achats · {items}", "Deine Einkaufsliste · {items}",
                      "Sua lista de compras · {items}", "购物清单 · {items}", "खरीदारी सूची · {items}", "قائمة مشترياتك · {items}"),
    "eliminated": ("Out", "Fuera", "Éliminé", "Ausgeschieden", "Eliminado", "出局", "बाहर", "خارج اللعب"),
}


def rebuild_careers(package):
    strings = package["declarative_ui"]["strings"]
    reducer = (PACKAGES / "careers_ui.js").read_text(encoding="utf-8")
    width, height = 480, 588
    reward_colors = {"fame": "#ffdc91", "hearts": "#ffbfb2", "money": "#abe1bd", "mixed": "#e0d7c5"}
    types = {
        reward: {**piece("rect", 64, color), "height": 32, "font_size": 20}
        for reward, color in reward_colors.items()
    }
    for seat, color in enumerate(("#ffdc91", "#abe1ff", "#dfc8fa", "#ffbfb2")):
        types[f"pawn_{seat}"] = {**piece("circle", 18, color), "font_size": 14}
    types["landing"] = {**piece("rect", 72, "#ffffff"), "height": 40}
    types["die"] = piece("dice", 42, "#fff8e7")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#294840", "line_color": "#64827d"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + reducer,
    }


def rebuild_mall(package):
    strings = package["declarative_ui"]["strings"]
    reducer = (PACKAGES / "mall_madness_ui.js").read_text(encoding="utf-8")
    width, height = 420, 536
    types = {
        "store": {**piece("rect", 59, "#547b71", "#ffffff"), "height": 33, "font_size": 23},
        "listed": {**piece("rect", 59, "#ffd993", "#253a36"), "height": 33, "font_size": 23},
        "entrance": {**piece("rect", 59, "#e1ece7", "#253a36"), "height": 33, "font_size": 23},
        "die": piece("dice", 35, "#fff4e3"),
    }
    for seat, color in enumerate(("#ffd993", "#a6d5ef", "#d9c4f5", "#ffc3b6")):
        types[f"pawn_{seat}"] = {**piece("circle", 17, color, "#253a36"), "font_size": 13}
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": width, "height": height},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
                    "color": "#253f39", "line_color": "#8da79f"}],
        "piece_types": types, "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + reducer,
    }


def rebuild_payday(package):
    strings = package["declarative_ui"]["strings"]
    reducer = (PACKAGES / "pay_day_ui.js").read_text(encoding="utf-8")
    width, height = 423, 502
    day_colors = {
        "quiet": "#e4e9da", "bill": "#ffc3b6", "windfall": "#aee4c2",
        "deal": "#ffd993", "endpoint": "#a6d5ef",
    }
    types = {
        kind: {**piece("rect", 48, color), "height": 45, "font_size": 21}
        for kind, color in day_colors.items()
    }
    for kind in ("bill", "windfall", "deal", "endpoint"):
        types[f"{kind}_key"] = piece("rect", 12, day_colors[kind])
    for seat, color in enumerate(("#ffd993", "#a6d5ef", "#dfc8fa", "#ffc3b6")):
        types[f"pawn_{seat}"] = {**piece("circle", 13, "#253f39", color), "font_size": 11}
        types[f"seat_{seat}"] = {**piece("circle", 20, color), "font_size": 15}
    types["die"] = piece("dice", 35, "#fff4e3")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": width, "height": height},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
                    "color": "#253f39", "line_color": "#8da79f"}],
        "piece_types": types, "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + reducer,
    }


def rebuild(package, mode, reducer):
    if mode == "careers":
        rebuild_careers(package)
        return
    if mode == "mall":
        rebuild_mall(package)
        return
    if mode == "payday":
        rebuild_payday(package)
        return
    height = {"date":540,"clue":698}[mode]
    english = package["declarative_ui"]["strings"]
    for i,locale in enumerate(LOCALES):
        strings = english if i == 0 else package["translations"][locale]["client_strings"]
        strings.update({key:localized[i] for key,localized in TEXT.items()})
    settings = {"mode":mode,"icons":["☀","♫","❄","●","","","","","","×"]}
    types = {
        "step": piece("circle",47,"#74968e","#193843"),
        "highlight": piece("circle",53,"#edcb8e","#3d3a32"),
        "guess": {**piece("rect",69,"#547a78","#eadfc4"),"height":42,"font_size":16},
    }
    palette = ("#efcc8a","#a6d5ef","#d0bced","#e6a89b")
    types.update({f"pawn_{i}":piece("circle",23,color,"#243949") for i,color in enumerate(palette)})
    types.update({f"card_{i}":{**piece("rect",64,color,"#34394b"),"height":73}
                  for i,color in enumerate(palette)})
    types["card_9"] = {**piece("rect",64,"#747e8f","#ece4d2"),"height":73}
    package["declarative_ui"] = {
        "format":"buildplay-ui","version":1,"viewport":{"width":640,"height":height},
        "boards":[
            {"id":"main","kind":"free","x":0,"y":0,"width":640,"height":height,
             "color":"#2e4050" if mode=="date" else "#294840","line_color":"#64827d"},
            {"id":"status","kind":"zone","x":13,"y":96,"width":614,"height":96,
             "color":"#39584f" if mode!="date" else "#40556c","line_color":"#69827a"},
        ],
        "piece_types":types,"strings":english,
        "ui_code":f"const BOARD = {json.dumps(settings,ensure_ascii=False)};\n"
                  f"const WORDS = {json.dumps(english,ensure_ascii=False)};\n\n"+reducer,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games",nargs="*",default=list(GAMES))
    args=parser.parse_args()
    source=(PACKAGES/"archived_path_games_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path=PACKAGES/f"{kind}.json"
        package=json.loads(path.read_text(encoding="utf-8"))
        rebuild(package,GAMES[kind],source)
        path.write_text(json.dumps(package,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
