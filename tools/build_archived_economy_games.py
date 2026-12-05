"""Rebuild the portfolio tables and city boards."""
import argparse
from html import escape
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES = {"ra":"ra","medina":"medina","acquire":"acquire"}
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


RA_TEXT = {
    "scores": ("Scores", "Puntos", "Scores", "Punkte", "Pontos", "分数", "अंक", "النقاط"),
    "draw_turn": ("{name} · Build the lot", "{name} · Forma el lote", "{name} · Former le lot",
                  "{name} · Los bilden", "{name} · Monte o lote", "{name} · 组建竞拍品",
                  "{name} · लॉट बनाएँ", "{name} · كوّن المجموعة"),
    "bid_turn": ("{name} · Bid or pass", "{name} · Puja o pasa", "{name} · Enchérir ou passer",
                 "{name} · Bieten oder passen", "{name} · Dê um lance ou passe", "{name} · 出价或跳过",
                 "{name} · बोली लगाएँ या पास करें", "{name} · زايد أو مرّر"),
    "lot_number": ("Lot {n} of 4", "Lote {n} de 4", "Lot {n} sur 4", "Los {n} von 4",
                   "Lote {n} de 4", "第 {n} / 4 批", "लॉट {n} / 4", "المجموعة {n} من 4"),
    "hand_suns": ("Your suns: {suns}", "Tus soles: {suns}", "Vos soleils : {suns}", "Deine Sonnen: {suns}",
                  "Seus sóis: {suns}", "你的太阳牌：{suns}", "आपके सूरज: {suns}", "ألواح شمسك: {suns}"),
    "drew_tile": ("{name} drew {tile}", "{name} roba: {tile}", "{name} pioche : {tile}",
                  "{name} zieht: {tile}", "{name} comprou: {tile}", "{name} 抽到{tile}",
                  "{name} ने {tile} खींचा", "{name} سحب: {tile}"),
    "last_call": ("{name} called the auction", "{name} abre la subasta", "{name} lance l’enchère",
                  "{name} ruft die Auktion aus", "{name} abriu o leilão", "{name} 发起竞拍",
                  "{name} ने नीलामी बुलाई", "{name} بدأ المزاد"),
    "last_bid": ("{name} bid {n}", "{name} puja {n}", "{name} enchérit à {n}", "{name} bietet {n}",
                 "{name} ofertou {n}", "{name} 出价 {n}", "{name} ने {n} की बोली लगाई", "{name} زايد بـ{n}"),
    "last_pass": ("{name} passed", "{name} pasa", "{name} passe", "{name} passt",
                  "{name} passou", "{name} 跳过", "{name} ने पास किया", "{name} مرّر"),
    "leading_bid": ("Leading bid: {name} · {n}", "Mejor puja: {name} · {n}", "Meilleure offre : {name} · {n}",
                    "Höchstgebot: {name} · {n}", "Maior lance: {name} · {n}", "领先出价：{name} · {n}",
                    "सबसे ऊँची बोली: {name} · {n}", "أعلى مزايدة: {name} · {n}"),
    "no_bid": ("No bids yet", "Aún sin pujas", "Aucune offre", "Noch kein Gebot", "Sem lances",
               "暂无出价", "अभी कोई बोली नहीं", "لا مزايدات بعد"),
    "lot_won": ("{name} won the lot with {n}", "{name} gana el lote con {n}", "{name} remporte le lot à {n}",
                "{name} gewinnt das Los mit {n}", "{name} ganhou o lote com {n}", "{name} 以 {n} 赢得竞拍品",
                "{name} ने {n} से लॉट जीता", "{name} فاز بالمجموعة بـ{n}"),
    "lot_discarded": ("All passed · Lot discarded", "Todos pasan · Lote descartado", "Tous passent · Lot défaussé",
                      "Alle passen · Los verfällt", "Todos passaram · Lote descartado", "所有人跳过 · 竞拍品已弃置",
                      "सबने पास किया · लॉट हटाया गया", "مرّر الجميع · استُبعدت المجموعة"),
    "score_change": ("Epoch scored", "Época puntuada", "Époque décomptée", "Epoche gewertet",
                     "Época pontuada", "时代已计分", "युग के अंक जुड़ गए", "حُسبت نقاط العصر"),
}


def rebuild_ra(package):
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if i == 0 else package["translations"][locale]["client_strings"]
        strings.update({key: values[i] for key, values in RA_TEXT.items()})
        strings["offer_amount"] = TEXT["offer_amount"][i]
    palette = {"monument": "#eed09a", "pharaoh": "#eaa5aa", "flood": "#a9d2d9", "god": "#d9bde3"}
    package["declarative_ui"] = {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 420, "height": 438},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": 420, "height": 438,
                    "color": "#30434f", "line_color": "#778477"}],
        "piece_types": {
            kind: {**piece("rect", 50, color), "width": 108, "font_size": 29}
            for kind, color in palette.items()
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n"
                   + (PACKAGES / "ra_ui.js").read_text(encoding="utf-8"),
    }


def rebuild_medina(package):
    localized = json.loads((PACKAGES / "locales" / "medina.json").read_text(encoding="utf-8"))
    retained = ("title", "turn", "winners", "server_illegal", "board_draw", "board_cell")
    for locale, additions in localized.items():
        translation = package["translations"].get(locale)
        existing = package["declarative_ui"]["strings"] if locale == "en" else translation["client_strings"]
        strings = {key: existing[key] for key in retained}
        strings.update({key: value for key, value in additions.items() if key not in {"rules", "ui"}})
        if locale == "en":
            english = strings
            rules = additions["rules"]
            package.update(rules=rules, ui_instructions=additions["ui"], tutorial={
                "text": rules,
                "html": '<meta name="viewport" content="width=device-width"><p>' + escape(rules) + "</p>",
            })
        else:
            translation.update(client_strings=strings, game_logic_rules=additions["rules"],
                               game_ui_rules=additions["ui"],
                               tutorial_strings={localized["en"]["rules"]: additions["rules"]})
    types = {
        kind: {**piece("rect", 54, color, ink), "font_size": font}
        for kind, color, ink, font in (
            ("city_0", "#dfb87c", "#231f27", 24), ("city_1", "#86bbbc", "#231f27", 24),
            ("city_2", "#d4939d", "#231f27", 24), ("city_3", "#b6a3d7", "#231f27", 24),
            ("field", "#526b5d", "#f5eee0", 16), ("market", "#ddcb8c", "#231f27", 28),
            ("roof", "#d9e6d7", "#231f27", 28),
        )
    }
    package["server_code"] = (PACKAGES / "medina_server.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 360, "height": 594},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": 360, "height": 594,
                    "color": "#263e36", "line_color": "#849b88"}],
        "piece_types": types,
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n"
                   + (PACKAGES / "medina_ui.js").read_text(encoding="utf-8"),
    }


def rebuild(package,mode,reducer):
    if mode == "ra":
        rebuild_ra(package)
        return
    if mode == "medina":
        rebuild_medina(package)
        return
    height={"medina":631,"acquire":686}[mode]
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
