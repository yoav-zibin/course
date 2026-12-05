"""Rebuild the private role, voting, and clue-game presentations."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

GAMES={"mafia":"mafia","spyfall":"spyfall","the_resistance":"resistance"}
TEXT={
    "board_draw":STRINGS["board_draw"],
    "night_wait":("Night phase", "Fase nocturna", "Phase nocturne", "Nachtphase",
                  "Fase noturna", "夜晚阶段", "रात का चरण", "مرحلة الليل"),
    "name_mafia":("Mafia","Mafia","Mafia","Mafia","Máfia","黑手党","माफ़िया","المافيا"),
    "name_detective":("Detective","Detective","Détective","Detektiv","Detetive","侦探","जासूस","المحقق"),
    "name_villager":("Villager","Aldeano","Villageois","Dorfbewohner","Aldeão","村民","गाँववाला","قروي"),
}


def rebuild(package,mode,source):
    if mode == "mafia":
        spec = package["declarative_ui"]
        reducer = (PACKAGES / "mafia_ui.js").read_text(encoding="utf-8")
        spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False)};\n\n" + reducer
        return
    if mode == "spyfall":
        rebuild_spyfall(package)
        return
    if mode == "resistance":
        rebuild_resistance(package)
        return
    height=582 if mode=="codenames" else 528
    english=package["declarative_ui"]["strings"]
    for i,locale in enumerate(LOCALES):
        strings=english if i==0 else package["translations"][locale]["client_strings"]
        strings.update({key:entry[i] for key,entry in TEXT.items()})
    types={
        "badge":piece("circle",64,"#a4c7c0","#283e43"),
        "selected":piece("circle",64,"#edca8a","#3c3b41"),
        "dim":piece("circle",64,"#74838a","#293e43"),
        "seal":piece("circle",24,"#e6dfa7","#243d43"),
    }
    for tone,color in (("", "#ddd2be"),("_0","#e5a096"),("_1","#a3c8df"),("_2","#c7c0aa"),("_3","#8396a4")):
        types["word"+tone]={**piece("rect",110,color,"#253a46"),"height":53,"font_size":15}
    package["declarative_ui"]={
        "format":"buildplay-ui","version":1,"viewport":{"width":642,"height":height},
        "boards":[
            {"id":"main","kind":"free","x":0,"y":0,"width":642,"height":height,
             "color":"#2c3d4d","line_color":"#5d7890"},
            {"id":"field","kind":"zone","x":13,"y":184 if mode=="codenames" else 143,
             "width":616,"height":357 if mode=="codenames" else 120,"color":"#394f60","line_color":"#657c8c"},
        ],
        "piece_types":types,"strings":english,
        "ui_code":f"const BOARD = {json.dumps({'mode':mode})};\n"
                  f"const WORDS = {json.dumps(english,ensure_ascii=False)};\n\n"+source,
    }


def rebuild_spyfall(package):
    spec = package["declarative_ui"]
    location_line = next(line for line in package["server_code"].splitlines()
                         if line.startswith("const LOCATIONS = "))
    spec.update(
        viewport={"width": 460, "height": 474, "camera_enabled": False},
        boards=[{"id": "main", "kind": "free", "x": 0, "y": 0,
                 "width": 460, "height": 474, "color": "#182839"}],
        piece_types={
            "row": resistance_piece(424, 63, "#253a4e"),
            "current": resistance_piece(424, 63, "#394e62"),
            "chosen": resistance_piece(424, 63, "#26564f"),
            "place": resistance_piece(206, 52, "#314c65"),
            "place_selected": resistance_piece(206, 52, "#265d53"),
        },
        ui_code=f"{location_line}\nconst WORDS = {json.dumps(spec['strings'], ensure_ascii=False)};\n\n"
                + (PACKAGES / "spyfall_ui.js").read_text(encoding="utf-8"),
    )


def rebuild_resistance(package):
    spec = package["declarative_ui"]
    spec.update(
        viewport={"width": 460, "height": 430, "camera_enabled": False},
        boards=[{"id": "main", "kind": "free", "x": 0, "y": 0,
                 "width": 460, "height": 430, "color": "#1c2e40"}],
        piece_types={
            "seat": resistance_piece(200, 51, "#263d52"),
            "eligible": resistance_piece(200, 51, "#345b72"),
            "team": resistance_piece(200, 51, "#28574f"),
            "passed": resistance_piece(68, 36, "#28574f"),
            "failed": resistance_piece(68, 36, "#793c43"),
            "current": resistance_piece(68, 36, "#795329"),
            "pending": resistance_piece(68, 36, "#263d52"),
        },
        ui_code=f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False)};\n\n"
                + (PACKAGES / "the_resistance_ui.js").read_text(encoding="utf-8"),
    )


def resistance_piece(width, height, color):
    return {**piece("rect", width, color, "#edf2f6"), "height": height, "font_size": 20}


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games",nargs="*",default=list(GAMES))
    args=parser.parse_args()
    reducer=(PACKAGES/"archived_roles_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path=PACKAGES/f"{kind}.json"
        package=json.loads(path.read_text(encoding="utf-8"))
        rebuild(package,GAMES[kind],reducer)
        path.write_text(json.dumps(package,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
