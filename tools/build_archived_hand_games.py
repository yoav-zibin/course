"""Rebuild the tile and card hands for Qin, Keltis, Pit, and Comet."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = {"qin":"qin","keltis":"keltis","pit":"pit","comet":"comet"}
TEXT = {
    "board_draw": STRINGS["board_draw"],
    "card_choice": ("Choose {card}", "Elegir {card}", "Choisir {card}", "{card} wählen", "Escolher {card}", "选择 {card}", "{card} चुनें", "اختر {card}"),
    "play_card": ("Play {card}", "Jugar {card}", "Jouer {card}", "{card} spielen", "Jogar {card}", "打出 {card}", "{card} खेलें", "العب {card}"),
    "play_group": ("Play the group of {rank}", "Jugar el grupo de {rank}", "Jouer le groupe de {rank}",
                   "Gruppe mit {rank} spielen", "Jogar o grupo de {rank}", "打出 {rank} 组合", "{rank} का समूह खेलें", "العب مجموعة {rank}"),
    "follow_rank": ("Next rank · {rank}", "Siguiente rango · {rank}", "Rang suivant · {rank}",
                    "Nächster Rang · {rank}", "Próximo valor · {rank}", "下一个点数 · {rank}", "अगला रैंक · {rank}", "الرتبة التالية · {rank}"),
    "offer_count": ("Offer {n} cards", "Ofrecer {n} cartas", "Offrir {n} cartes",
                    "{n} Karten anbieten", "Oferecer {n} cartas", "报价 {n} 张", "{n} पत्ते पेश करें", "اعرض {n} بطاقات"),
    "accept_offer": ("Trade {n} with {name}", "Cambiar {n} con {name}", "Échanger {n} avec {name}",
                     "{n} mit {name} tauschen", "Trocar {n} com {name}", "与 {name} 交换 {n} 张", "{name} से {n} बदलें", "بادل {n} مع {name}"),
    "commodity": ("Commodity {n} · {count} in hand", "Producto {n} · {count} en mano", "Marchandise {n} · {count} en main",
                  "Ware {n} · {count} auf der Hand", "Mercadoria {n} · {count} na mão", "商品 {n} · 手中 {count} 张",
                  "माल {n} · हाथ में {count}", "السلعة {n} · {count} في اليد"),
}


def rebuild(package,mode,source):
    if mode == "keltis":
        presentation = package["declarative_ui"]
        strings = json.dumps(presentation["strings"], ensure_ascii=False)
        reducer = (PACKAGES / "keltis_ui.js").read_text(encoding="utf-8")
        presentation["ui_code"] = f"const WORDS = {strings};\n\n{reducer}"
        return
    if mode == "qin":
        presentation = package["declarative_ui"]
        strings = json.dumps(presentation["strings"], ensure_ascii=False)
        reducer = (PACKAGES / "qin_ui.js").read_text(encoding="utf-8")
        presentation["ui_code"] = f"const WORDS = {strings};\n\n{reducer}"
        return
    height={"pit":398,"comet":484}[mode]
    english=package["declarative_ui"]["strings"]
    for i,locale in enumerate(LOCALES):
        strings=english if i==0 else package["translations"][locale]["client_strings"]
        strings.update({key:values[i] for key,values in TEXT.items()})
    regions=("#cb7d76","#ddbf74","#8dbdce")
    palette=("#edb588","#a7d8c8","#b4b6e9","#e5a7ab","#b7d6a1","#efdb95","#8fbdd2","#cea7d0")
    types={f"color_{i}":{**piece("rect",59,color),"height":63} for i,color in enumerate(palette)}
    types.update({f"region_{i}":{**piece("rect",45,color),"height":43} for i,color in enumerate(regions)})
    types.update(
        field={**piece("rect",45,"#638379"),"height":43},
        village={**piece("rect",45,"#d0bb93"),"height":43},
        owner_0=piece("circle",13,"#fbde99"),
        owner_1=piece("circle",13,"#20384b"),
        standard={**piece("rect",51,"#f5e7d4","#2d4041"),"height":62,"font_size":17},
        red={**piece("rect",51,"#f5e7d4","#944251"),"height":62,"font_size":17},
        special={**piece("rect",51,"#d9b4d9","#3c3241"),"height":62},
    )
    settings={"mode":mode,"ink":("#f9d690","#b4dce4"),"regions":regions,
              "villages":((14,),(21,),(17,18),(49,),(70,),(101,102),(98,),(105,)),
              "colors":((0,0),(1,1),(2,2),(0,1),(0,2),(1,2)),
              "codes":("rr","yy","bb","ry","rb","yb")}
    package["declarative_ui"]={
        "format":"buildplay-ui","version":1,"viewport":{"width":640,"height":height},
        "boards":[{"id":"main","kind":"free","x":0,"y":0,"width":640,"height":height,
                   "color":"#294942","line_color":"#698b7b"}],
        "piece_types":types,"strings":english,
        "ui_code":f"const BOARD = {json.dumps(settings,ensure_ascii=False)};\n"
                  f"const WORDS = {json.dumps(english,ensure_ascii=False)};\n\n"+source,
    }


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games",nargs="*",default=list(GAMES))
    args=parser.parse_args()
    reducer=(PACKAGES/"archived_hand_games_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path=PACKAGES/f"{kind}.json"
        package=json.loads(path.read_text(encoding="utf-8"))
        rebuild(package,GAMES[kind],reducer)
        path.write_text(json.dumps(package,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
