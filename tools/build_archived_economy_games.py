"""Rebuild the portfolio tables and city boards."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = {"ra":"ra","modern_art_painting_auction":"art","medina":"medina","acquire":"acquire"}
TEXT = {
    "board_draw": STRINGS["board_draw"],
    "board_cell": ("Square {cell}", "Casilla {cell}", "Case {cell}", "Feld {cell}",
                   "Casa {cell}", "格位 {cell}", "खाना {cell}", "المربع {cell}"),
    "clear": ("Clear selection", "Borrar selección", "Effacer la sélection", "Auswahl aufheben",
              "Limpar seleção", "取消选择", "चयन हटाएँ", "امسح التحديد"),
    "offer_amount": ("Bid {n}", "Puja {n}", "Offre {n}", "Gebot {n}", "Lance {n}", "出价 {n}", "बोली {n}", "المزايدة {n}"),
    "pass": ("Pass", "Pasar", "Passer", "Passen", "Passar", "跳过", "पास", "مرّر"),
    "catalog_value": ("Sold {played} · value {value}", "Vendidas {played} · valor {value}",
                      "Vendus {played} · valeur {value}", "Verkauft {played} · Wert {value}",
                      "Vendidos {played} · valor {value}", "售出 {played} · 价值 {value}",
                      "बिकी {played} · मूल्य {value}", "المباع {played} · القيمة {value}"),
    "claim_roof": ("Claim a palace", "Reclamar palacio", "Revendiquer un palais",
                   "Palast beanspruchen", "Reivindicar palácio", "认领宫殿", "महल का दावा करें", "اطلب ملكية قصر"),
    "market": ("Place a market stall", "Colocar puesto", "Poser un étal", "Marktstand setzen",
               "Colocar banca", "放置摊位", "बाज़ार की दुकान रखें", "ضع كشكًا في السوق"),
    "palace": ("Palace {n}", "Palacio {n}", "Palais {n}", "Palast {n}", "Palácio {n}", "宫殿 {n}", "महल {n}", "القصر {n}"),
}


def rebuild(package,mode,reducer):
    height={"ra":580,"art":540,"medina":631,"acquire":686}[mode]
    english=package["declarative_ui"]["strings"]
    for i,locale in enumerate(LOCALES):
        strings=english if i==0 else package["translations"][locale]["client_strings"]
        strings.update({key:values[i] for key,values in TEXT.items()})
    colors=("#dfb87c","#86bbbc","#d4939d","#b6a3d7","#b4c581")
    types={f"city_{i}":piece("rect",59,color) for i,color in enumerate(colors)}
    types.update({f"color_{i}":{**piece("rect",86,color),"height":63} for i,color in enumerate(colors)})
    types.update(
        field=piece("rect",61,"#6c8375","#34463a"),
        lone=piece("rect",59,"#d3c2a3","#36453e"),
        market=piece("rect",58,"#ddcb8c","#524d3b"),
        sun=piece("circle",49,"#e9cd85","#564a37"),
        gold=piece("rect",73,"#eed09a","#66513c"),
        coral=piece("rect",73,"#dda18d","#524351"),
        blue=piece("rect",73,"#a9d2d9","#344451"),
        lilac=piece("rect",73,"#caacd3","#5e435d"),
    )
    values={"mode":mode,"icons":list("▲✦◉◆■")}
    package["declarative_ui"]={
        "format":"buildplay-ui","version":1,"viewport":{"width":642,"height":height},
        "boards":[
            {"id":"main","kind":"free","x":0,"y":0,"width":642,"height":height,
             "color":"#344b41" if mode in {"medina","acquire"} else "#354653","line_color":"#778477"},
            {"id":"scores","kind":"zone","x":13,"y":94,"width":615,"height":79,
             "color":"#415a50","line_color":"#698477"},
        ],
        "piece_types":types,"strings":english,
        "ui_code":f"const BOARD = {json.dumps(values,ensure_ascii=False)};\n"
                  f"const WORDS = {json.dumps(english,ensure_ascii=False)};\n\n"+reducer,
    }


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games",nargs="*",default=list(GAMES))
    args=parser.parse_args()
    reducer=(PACKAGES/"archived_economy_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path=PACKAGES/f"{kind}.json"
        package=json.loads(path.read_text(encoding="utf-8"))
        rebuild(package,GAMES[kind],reducer)
        path.write_text(json.dumps(package,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
