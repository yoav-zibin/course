"""Rebuild portable set, dice, and expedition tables."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

GAMES = {"diamant":"diamant","bar_dice":"bar","cosmic_wimpout_cubes":"cosmic"}
TEXT = {
    "set_card": ("{n} symbols · shape {shape} · color {color} · shade {shade}",
                 "{n} símbolos · forma {shape} · color {color} · fondo {shade}",
                 "{n} symboles · forme {shape} · couleur {color} · fond {shade}",
                 "{n} Symbole · Form {shape} · Farbe {color} · Schattierung {shade}",
                 "{n} símbolos · forma {shape} · cor {color} · fundo {shade}",
                 "{n} 个符号 · 形状 {shape} · 颜色 {color} · 底色 {shade}",
                 "{n} चिह्न · आकार {shape} · रंग {color} · छाया {shade}",
                 "{n} رموز · الشكل {shape} · اللون {color} · الخلفية {shade}"),
    "claim": ("Claim the set", "Reclamar el trío", "Valider le trio", "Set beanspruchen",
              "Confirmar o trio", "确认组合", "सेट का दावा करें", "أعلن المجموعة"),
    "reset": ("Clear selection", "Borrar selección", "Effacer la sélection", "Auswahl aufheben",
              "Limpar seleção", "取消选择", "चयन हटाएँ", "امسح التحديد"),
    "stock": ("Cards remaining · {n}", "Cartas restantes · {n}", "Cartes restantes · {n}", "Übrige Karten · {n}",
              "Cartas restantes · {n}", "剩余牌数 · {n}", "बचे पत्ते · {n}", "البطاقات المتبقية · {n}"),
    "invalid_set": ("Each feature must match across all three cards or differ on every card.",
                    "Cada rasgo debe coincidir en las tres cartas o ser distinto en cada una.",
                    "Chaque attribut doit être identique sur les trois cartes ou différent sur chacune.",
                    "Jedes Merkmal muss auf allen drei Karten gleich oder auf jeder anders sein.",
                    "Cada característica deve ser igual nas três cartas ou diferente em cada uma.",
                    "每种特征必须在三张牌上全部相同或全部不同。",
                    "हर विशेषता तीनों पत्तों पर समान होनी चाहिए या हर पत्ते पर अलग।",
                    "يجب أن تتطابق كل سمة في البطاقات الثلاث أو تختلف في كل بطاقة."),
    "expedition": ("Expedition {n}", "Expedición {n}", "Expédition {n}", "Expedition {n}",
                   "Expedição {n}", "第 {n} 次探险", "अभियान {n}", "الرحلة {n}"),
    "loose": ("On the trail · {n} gems · {relics} relics", "En el camino · {n} gemas · {relics} reliquias",
              "Sur le chemin · {n} gemmes · {relics} reliques", "Auf dem Weg · {n} Edelsteine · {relics} Relikte",
              "Na trilha · {n} gemas · {relics} relíquias", "路径上 · {n} 宝石 · {relics} 遗物",
              "रास्ते पर · {n} रत्न · {relics} अवशेष", "على الطريق · {n} جواهر · {relics} آثار"),
    "keep": ("Keep die {n} showing {face}", "Guardar dado {n} con {face}", "Garder le dé {n} sur {face}",
             "Würfel {n} mit {face} behalten", "Guardar o dado {n} com {face}", "保留显示 {face} 的第 {n} 个骰子",
             "{face} दिखाने वाला पासा {n} रखें", "احتفظ بالنرد {n} الذي يعرض {face}"),
    "unbanked": ("Unbanked points · {n}", "Puntos pendientes · {n}", "Points à sécuriser · {n}", "Ungesicherte Punkte · {n}",
                 "Pontos pendentes · {n}", "未存分数 · {n}", "अभी जमा नहीं हुए अंक · {n}", "النقاط غير المثبتة · {n}"),
}


def rebuild_bar_dice(package):
    english = package["declarative_ui"]["strings"]
    viewport = {"width": 360, "height": 260 + 29 * ((max(package["allowed_player_counts"]) + 1) // 2),
                "camera_enabled": False}
    source = (PACKAGES / "bar_dice_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": viewport,
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0,
             "width": viewport["width"], "height": viewport["height"],
             "color": "#233c39", "line_color": "#233c39"},
            {"id": "tray", "kind": "zone", "x": 10, "y": 77, "width": 340, "height": 128,
             "color": "#304d46", "line_color": "#688b7a"},
        ],
        "piece_types": {
            "dice": piece("dice", 52, "#f6e8ce", "#263b37"),
            "ace": piece("dice", 52, "#f4ca7e", "#263b37"),
            "held_die": piece("dice", 52, "#9fd8b7", "#243a34"),
            "empty_die": dict(piece("rect", 52, "#385950"), border_color="#749283"),
            "score_card": dict(piece("rect", 164, "#2a4540"), height=25),
            "highlight": dict(piece("rect", 164, "#3c5d50"), height=25, border_color="#d9ad6d"),
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def rebuild(package, mode, source):
    if mode == "bar":
        rebuild_bar_dice(package)
        return
    height = {"set":608,"diamant":581,"cosmic":448}[mode]
    english = package["declarative_ui"]["strings"]
    for i,locale in enumerate(LOCALES):
        strings = english if i == 0 else package["translations"][locale]["client_strings"]
        strings.update({key:values[i] for key,values in TEXT.items()})
    types = {
        "dice": piece("dice",74,"#f1dcb6","#304548"),
        "cube": piece("rect",76,"#a8d7cc","#263845"),
        "relic": piece("rect",55,"#edcb8c","#3f3541"),
        "treasure": piece("rect",55,"#8ccab8","#29423c"),
    }
    for i,color in enumerate(("#c88479","#b4a0dc","#c69c71","#91bfd4","#adb58c"),1):
        types[f"hazard_{i}"] = piece("rect",55,color,"#263845")
    for ink,color in enumerate(("#863744","#226146","#534087")):
        for shade,bg in enumerate(("#fff2de","#d7dfd7","#cfb888")):
            types[f"set_{ink}_{shade}"] = {**piece("rect",86,bg,color),"height":62,"font_size":22}
    settings = {"mode":mode,"hazards":["✕","♠","▲","☠","✦"]}
    package["declarative_ui"] = {
        "format":"buildplay-ui","version":1,"viewport":{"width":636,"height":height},
        "boards":[
            {"id":"table","kind":"free","x":0,"y":0,"width":636,"height":height,
             "color":"#283d48","line_color":"#5d7781"},
            {"id":"scores","kind":"zone","x":13,"y":101,"width":610,"height":99,
             "color":"#354f59","line_color":"#5d7781"},
        ],
        "piece_types":types,"strings":english,
        "ui_code":f"const BOARD = {json.dumps(settings,ensure_ascii=False)};\n"
                  f"const WORDS = {json.dumps(english,ensure_ascii=False)};\n\n"+source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games",nargs="*",default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES/"archived_tabletop_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES/f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(package,GAMES[kind],source)
        path.write_text(json.dumps(package,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
