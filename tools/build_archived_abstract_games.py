"""Rebuild the portable presentation for this batch of archived abstract games.

The checked-in packages hold the rules, examples, and translated metadata.
"""
import argparse
import json
from pathlib import Path

PACKAGES = Path(__file__).resolve().parents[1] / "games" / "declarative"
LOCALES = ("en", "es", "fr", "de", "pt", "zh", "hi", "ar")
# Columns, rows, cell size, background, board, first player, second player.
GAMES = {
    "achi": (3, 3, 116, "#283735", "#344b43", "#f4cd83", "#8fddcc"),
    "chomp": (7, 5, 68, "#392628", "#4b3335", "#af6740", "#e7bc8c"),
    "cram": (6, 6, 72, "#242c43", "#303d54", "#9fc3ff", "#ffba96"),
    "hexapawn": (3, 3, 116, "#233544", "#304753", "#ffdfaa", "#8ccdda"),
    "snort": (5, 5, 82, "#243047", "#303e59", "#a4ccff", "#ffb3a5"),
    "tic_tac_toe_4x4": (4, 4, 98, "#302542", "#493750", "#ffd5a2", "#a6e2d9"),
    "toads_and_frogs": (8, 1, 60, "#213b35", "#305346", "#bce08a", "#eec18c"),
    "treblecross": (5, 4, 86, "#332846", "#473859", "#f5d292", "#c8bbef"),
    "wythoff": (8, 12, 49, "#233d41", "#2c5050", "#f7d083", "#a9decb"),
}
STRINGS = {
    "board_turn": ("Your move", "Tu turno", "À vous de jouer", "Du bist am Zug", "Sua vez", "轮到你了", "आपकी बारी", "دورك"),
    "board_wait": ("Waiting for {name}", "Esperando a {name}", "En attente de {name}", "{name} ist am Zug", "Aguardando {name}", "等待 {name}", "{name} की प्रतीक्षा", "في انتظار {name}"),
    "board_wins": ("{name} wins", "Gana {name}", "{name} gagne", "{name} gewinnt", "{name} venceu", "{name} 获胜", "{name} की जीत", "فاز {name}"),
    "board_draw": ("Draw", "Empate", "Match nul", "Unentschieden", "Empate", "平局", "बराबरी", "تعادل"),
    "board_finished": ("Game over", "Partida terminada", "Partie terminée", "Spiel beendet", "Fim da partida", "游戏结束", "खेल समाप्त", "انتهت اللعبة"),
    "board_position": ("Play at position {n}", "Juega en la posición {n}", "Jouer en position {n}", "Auf Feld {n} spielen", "Jogar na posição {n}", "在位置 {n} 落子", "स्थान {n} पर खेलें", "العب في الموضع {n}"),
    "board_select": ("Select position {n}", "Selecciona la posición {n}", "Choisir la position {n}", "Feld {n} auswählen", "Selecionar a posição {n}", "选择位置 {n}", "स्थान {n} चुनें", "حدد الموضع {n}"),
    "board_poison": ("×  Poison square", "×  Casilla envenenada", "×  Case empoisonnée", "×  Giftfeld", "×  Casa envenenada", "×  毒块", "×  ज़हरीला खाना", "×  خانة مسمومة"),
}
INSTRUCTIONS = {
    "cram": ("Tap either end of a domino, then tap a highlighted neighboring square.",
             "Toca un extremo de la ficha y luego una casilla vecina resaltada.",
             "Touchez une extrémité du domino, puis une case voisine en surbrillance.",
             "Tippe auf ein Ende des Dominos und dann auf ein markiertes Nachbarfeld.",
             "Toque numa ponta do dominó e depois numa casa vizinha destacada.",
             "点击多米诺骨牌的一端，再点击高亮的相邻方格。",
             "डोमिनो के एक सिरे पर टैप करें, फिर चमकते हुए बगल के खाने पर टैप करें।",
             "اضغط على أحد طرفي الدومينو ثم على مربع مجاور مميز."),
    "treblecross": ("Tap a highlighted cell to place a cross. Follow the connected strip as it folds around each row.",
                    "Toca una casilla resaltada para colocar una cruz. Sigue la línea que gira al final de cada fila.",
                    "Touchez une case en surbrillance pour poser une croix. Suivez la ligne qui tourne au bout de chaque rangée.",
                    "Tippe auf ein markiertes Feld, um ein Kreuz zu setzen. Folge der Linie, die am Ende jeder Reihe umkehrt.",
                    "Toque numa célula destacada para colocar uma cruz. Siga a linha que contorna cada fila.",
                    "点击高亮方格放置叉号。沿连接线查看每行末尾的转向。",
                    "क्रॉस रखने के लिए चमकते खाने पर टैप करें। हर पंक्ति के अंत में मुड़ती रेखा देखें।",
                    "اضغط على خانة مميزة لوضع علامة. اتبع الخط المتصل الذي ينعطف عند نهاية كل صف."),
    "wythoff": ("The diamond marks the current pile sizes. Tap a highlighted point to leave the number of counters shown on each axis.",
                "El rombo indica el tamaño de las pilas. Toca un punto resaltado para dejar las cantidades indicadas en los ejes.",
                "Le losange indique la taille des piles. Touchez un point en surbrillance pour conserver les quantités indiquées sur les axes.",
                "Die Raute zeigt die Stapelgrößen. Tippe auf einen markierten Punkt, um die an den Achsen angegebenen Mengen übrig zu lassen.",
                "O losango indica o tamanho dos montes. Toque num ponto destacado para deixar as quantidades indicadas nos eixos.",
                "菱形代表当前两堆的数量。点击高亮点，让两堆分别剩下坐标轴所示数量。",
                "हीरा दोनों ढेरों का मौजूदा आकार दिखाता है। अक्षों पर दिखी संख्या छोड़ने के लिए चमकते बिंदु पर टैप करें।",
                "تشير الماسة إلى حجمي الكومتين. اضغط على نقطة مميزة لإبقاء العدد الموضح على كل محور."),
}


def piece(shape, size, color, text_color="#231f27"):
    return {"shape": shape, "width": size, "height": size, "color": color,
            "font_size": round(size * 0.59), "text_color": text_color}


def build(kind, package, source):
    columns, rows, unit, background, board, first, second = GAMES[kind]
    width, height = max(460, columns * unit + 56), rows * unit + 161
    left, top = (width - (columns - 1) * unit) / 2, 91 + unit / 2
    config = dict(kind=kind, columns=columns, rows=rows, unit=unit, left=left,
                  top=top, height=height, line=second)
    translation_keys = {
        key for key in package["declarative_ui"]["strings"] if key.startswith("server_")
    } | {"title"}
    if kind == "wythoff":
        translation_keys.update(("take_a", "take_b", "take_both"))
    new_strings = {key: values for key, values in STRINGS.items()
                   if key != "board_poison" or kind == "chomp"}
    localizations = {"en": package["declarative_ui"]["strings"]}
    localizations.update({k: v["client_strings"] for k, v in package["translations"].items()})
    for index, language in enumerate(LOCALES):
        table = {key: localizations[language][key] for key in sorted(translation_keys)}
        table.update({key: values[index] for key, values in new_strings.items()})
        localizations[language] = table
        if language != "en":
            package["translations"][language]["client_strings"] = table
            if kind in INSTRUCTIONS:
                package["translations"][language]["game_ui_rules"] = INSTRUCTIONS[kind][index]
    if kind in INSTRUCTIONS:
        package["ui_instructions"] = INSTRUCTIONS[kind][0]

    strings = localizations["en"]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "board", "kind": "free", "width": width, "height": height,
             "x": 0, "y": 0, "color": background, "line_color": background},
            {"id": "panel", "kind": "zone", "width": columns * unit + 16, "height": rows * unit + 16,
             "x": left - unit / 2 - 8, "y": top - unit / 2 - 8, "color": board, "line_color": board},
        ],
        "piece_types": {
            "empty": piece("rect", unit - 16, background),
            "recess": piece("rect", unit - 16, "#2d2023"),
            "first": piece("rect" if kind in {"chomp", "cram"} else "circle", unit - 16, first,
                           "#f9ebdf" if kind == "chomp" else "#231f27"),
            "second": piece("rect" if kind == "cram" else "circle", unit - 16, second),
            "socket": piece("circle", 13, second),
            "poison": piece("rect", unit - 16, "#803f55", "#fff0db"),
            "legal": piece("rect", unit - 7, "#a0b99e"),
            "selected": piece("rect", unit - 7, "#fff1ad"),
        },
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(config)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_abstract_ui.js").read_text()
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text())
        build(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
