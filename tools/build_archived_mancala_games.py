"""Rebuild the portable boards for the archived two- and four-row sowing games."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS as BOARD_STRINGS, piece

GAMES = {
    "alemungula": (5, 2, 76, "#4e302b", "#633f35"),
    "endodoi": (6, 1, 72, "#452e36", "#623e48"),
    "igisoro": (8, 2, 61, "#333e37", "#465a4e"),
    "katro": (6, 2, 72, "#493536", "#644947"),
    "lamlameta": (12, 1, 49, "#3a342e", "#5b4e40"),
}
STRINGS = {
    **{key: BOARD_STRINGS[key] for key in ("board_turn", "board_wait", "board_wins", "board_draw", "board_finished")},
    "pit_player": ("Player {n}", "Jugador {n}", "Joueur {n}", "Spieler {n}", "Jogador {n}", "玩家 {n}", "खिलाड़ी {n}", "اللاعب {n}"),
    "pit_score": ("{name} · {count} seeds scored", "{name} · {count} semillas ganadas",
                  "{name} · {count} graines marquées", "{name} · {count} erzielte Samen",
                  "{name} · {count} sementes ganhas", "{name} · 得分种子 {count}",
                  "{name} · जीते हुए बीज {count}", "{name} · {count} بذور محتسبة"),
    "pit_sow": ("Sow pit {n} with {count} seeds", "Siembra {count} semillas del hoyo {n}",
                "Semez les {count} graines de la case {n}", "Säe {count} Samen aus Mulde {n}",
                "Semeie {count} sementes da casa {n}", "播下坑 {n} 中的 {count} 粒种子",
                "गड्ढे {n} के {count} बीज बोएँ", "ازرع {count} بذور من الحفرة {n}"),
}
INSTRUCTIONS = ("Tap one of your highlighted pits to sow its seeds. Each pit shows its current seed count.",
                "Toca uno de tus hoyos resaltados para sembrar sus semillas. Cada hoyo indica cuántas contiene.",
                "Touchez une de vos cases en surbrillance pour semer ses graines. Chaque case indique son nombre de graines.",
                "Tippe auf eine deiner markierten Mulden, um ihre Samen zu säen. Jede Mulde zeigt die Anzahl ihrer Samen.",
                "Toque numa das suas casas destacadas para semear. Cada casa mostra a quantidade atual de sementes.",
                "点击属于你的高亮种子坑进行播种。每个坑显示当前的种子数量。",
                "बीज बोने के लिए अपने किसी चमकते गड्ढे पर टैप करें। हर गड्ढा बीजों की मौजूदा गिनती दिखाता है।",
                "اضغط على إحدى حفرك المميزة لزرع بذورها. تعرض كل حفرة عدد البذور فيها.")

LAMLAMETA_STRINGS = {
    "pit_turn": ("{name} to move", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug",
                 "Vez de {name}", "轮到{name}", "{name} की बारी", "دور {name}"),
    "pit_choose": ("Tap a gold-rimmed pit to sow", "Toca un hoyo con borde dorado para sembrar",
                   "Touchez une case au bord doré pour semer", "Tippe zum Säen auf eine goldumrandete Mulde",
                   "Toque numa casa com borda dourada para semear", "点击金边坑播种",
                   "बोने के लिए सुनहरे किनारे वाला गड्ढा चुनें", "اضغط على حفرة بإطار ذهبي للبذر"),
    "pit_read": ("{name}, pit {n}, {count} seeds", "{name}, hoyo {n}, {count} semillas",
                 "{name}, case {n}, {count} graines", "{name}, Mulde {n}, {count} Samen",
                 "{name}, casa {n}, {count} sementes", "{name}，第 {n} 坑，{count} 粒种子",
                 "{name}, गड्ढा {n}, {count} बीज", "{name}، الحفرة {n}، {count} بذرة"),
    "pit_last": ("Last sowing · blue start, white finish", "Última siembra · inicio azul, final blanco",
                 "Dernier semis · départ bleu, arrivée blanche", "Letzte Aussaat · Start blau, Ziel weiß",
                 "Última semeadura · início azul, fim branco", "上次播种 · 蓝点起始，白点落子",
                 "पिछली बुवाई · नीला आरंभ, सफ़ेद अंत", "آخر بذر · البداية بالأزرق والنهاية بالأبيض"),
}


def rebuild(kind, package, source):
    columns, rows, unit, background, frame = GAMES[kind]
    width, height = max(460, columns * unit + 42), round(182 + (2 * rows - 0.5) * unit)
    if kind == "lamlameta":
        height = 324
        source = (PACKAGES / "lamlameta_ui.js").read_text()
    settings = {"columns": columns, "rowsPerSeat": rows, "unit": unit, "width": width, "height": height}
    selector = package["declarative_ui"]["strings"]
    retained = sorted(key for key in selector if key.startswith("server_") or key == "title")
    for i, loc in enumerate(LOCALES):
        previous = selector if loc == "en" else package["translations"][loc]["client_strings"]
        strings = {key: previous[key] for key in retained}
        strings.update({key: variants[i] for key, variants in STRINGS.items()})
        if kind == "lamlameta":
            strings.update({key: variants[i] for key, variants in LAMLAMETA_STRINGS.items()})
            strings["pit_score_gain"] = strings["pit_score"] + " (+{gain})"
        if loc == "en":
            source_strings = strings
        else:
            package["translations"][loc]["client_strings"] = strings
            package["translations"][loc]["game_ui_rules"] = INSTRUCTIONS[i]
    package["ui_instructions"] = INSTRUCTIONS[0]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": columns > 8},
        "boards": [
            {"id": "board", "kind": "free", "width": width, "height": height,
             "x": 0, "y": 0, "color": background, "line_color": background},
            {"id": "frame", "kind": "zone", "width": columns * unit + 12, "height": rows * 2 * unit + 24,
             "x": (width - columns * unit - 12) / 2, "y": 126 - unit / 2,
             "color": frame, "line_color": "#9a7759"},
        ],
        "piece_types": {
            "available": piece("circle", unit - 4, "#dfc074"),
            "rim_0": piece("circle", unit - 6, "#73948b"),
            "rim_1": piece("circle", unit - 6, "#a7836e"),
            "pit": piece("circle", unit - 14, "#35282b", "#fff0cf"),
            "empty": piece("circle", unit - 14, "#412f32", "#b5a5a0"),
        },
        "strings": source_strings,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(source_strings, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 220, "turn_pause_ms": 0},
    }
    if kind == "lamlameta":
        spec = package["declarative_ui"]
        spec["boards"][1].update(y=116, height=136)
        spec["piece_types"].update(start=piece("circle", 10, "#8edcff"),
                                   landing=piece("circle", 10, "#ffffff"))
        spec["piece_types"]["pit"].update(font_size=25)
        spec["piece_types"]["empty"].update(font_size=23)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_mancala_ui.js").read_text()
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text())
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
