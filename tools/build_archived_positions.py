"""Rebuild the Star and rolling-dice positions."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece
from build_star_presentation import rebuild_star

GAMES = {"star": "star", "duell": "duell"}
TEXT = {
    "board_cell": ("Square {cell}", "Casilla {cell}", "Case {cell}", "Feld {cell}",
                   "Casa {cell}", "格位 {cell}", "खाना {cell}", "المربع {cell}"),
    "board_cancel": ("Clear selection", "Borrar selección", "Effacer la sélection", "Auswahl aufheben",
                     "Limpar seleção", "取消选择", "चयन हटाएँ", "امسح التحديد"),
}


def rebuild(package, mode, source):
    if mode == "star":
        rebuild_star(package)
        return
    cells = [{"id":str(i),"x":52+(i%9)*68,"y":30.5+(7-i//9)*61} for i in range(72)]
    names = [chr(65+i%9)+str(i//9+1) for i in range(72)]
    top, height = 150, 488
    board = {"kind":"grid","rows":8,"columns":9,"alternate_color":"#46625d","x":18,"width":612}
    types = {"goal":{**piece("rect",51,"#9b855a"),"border_color":"#d3ba77"}}
    for i,color in enumerate(("#f7dec3","#a9cbd6")):
        types[f"die_{i}"] = {**piece("dice",46,color,"#263741"),"border_color":"#617a7d"}
        types[f"key_{i}"] = {**piece("dice",46,color,"#634a32"),"border_color":"#d8a759"}
    english = package["declarative_ui"]["strings"]
    for i,locale in enumerate(LOCALES):
        strings = english if i == 0 else package["translations"][locale]["client_strings"]
        strings.update({key:translated[i] for key,translated in TEXT.items()})
    settings = {"mode":mode,"names":names,"points":[{"x":p["x"],"y":p["y"]+top} for p in cells]}
    package["declarative_ui"] = {
        "format":"buildplay-ui","version":1,"viewport":{"width":648,"height":top+height},
        "boards":[
            {"id":"background","kind":"free","x":0,"y":0,"width":648,"height":top+height,
             "color":"#243c3a","line_color":"#3f605b"},
            {"id":"main","x":0,"y":top,"width":648,"height":height,"color":"#324c49",
             "line_color":"#729386",**board},
        ],
        "piece_types":types,"strings":english,
        "ui_code":f"const BOARD = {json.dumps(settings)};\n"
                  f"const WORDS = {json.dumps(english,ensure_ascii=False)};\n\n"+source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games",nargs="*",default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES/"archived_positions_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES/f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(package,GAMES[kind],source)
        path.write_text(json.dumps(package,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
