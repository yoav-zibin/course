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

SOWING_FEEDBACK_STRINGS = {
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


IGISORO_STRINGS = {
    **SOWING_FEEDBACK_STRINGS,
    "pit_captured": ("Captured seeds: {count}", "Semillas capturadas: {count}",
                     "Graines capturées : {count}", "Erbeutete Samen: {count}",
                     "Sementes capturadas: {count}", "捕获的种子：{count}",
                     "कब्ज़े में लिए गए बीज: {count}", "البذور المأسورة: {count}"),
    "pit_final": ("Final scores include seeds left in pits", "El total incluye las semillas de los hoyos",
                  "Le total inclut les graines restées en jeu", "Endstand mit Samen aus den Mulden",
                  "O total inclui as sementes nas casas", "最终得分包括坑中剩余的种子",
                  "अंतिम स्कोर में गड्ढों के बचे बीज भी हैं", "تشمل النتيجة النهائية البذور المتبقية في الحفر"),
    "pit_relay_limit": ("Relay limit reached", "Límite de relevos alcanzado",
                        "Limite de relais atteinte", "Aussaatlimit erreicht",
                        "Limite de relances atingido", "已达到接力播种上限",
                        "लगातार बुवाई की सीमा पूरी हुई", "بلغ البذر المتتابع حده"),
}

ALEMUNGULA_STRINGS = {
    **SOWING_FEEDBACK_STRINGS,
    **{key: IGISORO_STRINGS[key] for key in ("pit_final", "pit_captured", "pit_relay_limit")},
    "pit_no_capture": ("No seeds captured", "Sin capturas", "Aucune capture", "Keine Samen erbeutet",
                       "Nenhuma semente capturada", "未捕获种子", "कोई बीज नहीं जीता", "لم تُؤسر بذور"),
    "pit_final_score": ("{name} · {count} total", "{name} · {count} en total",
                        "{name} · {count} au total", "{name} · {count} insgesamt",
                        "{name} · {count} no total", "{name} · 总计 {count}",
                        "{name} · कुल {count}", "{name} · المجموع {count}"),
}

ENDODOI_STRINGS = {
    **{key: ALEMUNGULA_STRINGS[key] for key in
       ("pit_turn", "pit_choose", "pit_read", "pit_captured", "pit_no_capture", "pit_final_score")},
    "pit_last": ("Blue: start · White: finish · Pink: capture",
                 "Azul: inicio · Blanco: final · Rosa: captura",
                 "Bleu : départ · Blanc : arrivée · Rose : prise",
                 "Blau: Start · Weiß: Ziel · Rosa: Fang",
                 "Azul: início · Branco: fim · Rosa: captura",
                 "蓝色：起点 · 白色：终点 · 粉色：吃子",
                 "नीला: शुरुआत · सफ़ेद: अंत · गुलाबी: कब्ज़ा",
                 "الأزرق: البداية · الأبيض: النهاية · الوردي: الأسر"),
    "pit_relay_stopped": ("Repeated relay stopped", "El relevo repetido terminó",
                          "Le relais répétitif s’est arrêté", "Wiederholte Aussaat beendet",
                          "O ciclo de semeadura foi interrompido", "循环接力已停止",
                          "दोहराती बुवाई रोक दी गई", "توقف البذر المتكرر"),
    "pit_final": ("An empty row ended the game", "Una fila vacía terminó la partida",
                  "Une rangée vide a mis fin à la partie", "Eine leere Reihe beendete das Spiel",
                  "Uma fileira vazia encerrou a partida", "一排种子用尽，对局结束",
                  "एक पंक्ति खाली होने पर खेल समाप्त हुआ", "انتهت اللعبة عندما فرغ أحد الصفين"),
}

ALEMUNGULA_DESCRIPTIONS = (
    "Play BuildPlay's four-row relay variant of Alemungula, inspired by the traditional Ethiopian mancala.",
    "Juega a la variante de cuatro filas con relevos de BuildPlay, inspirada en el mancala tradicional etíope.",
    "Jouez à la variante BuildPlay à quatre rangées et semis en relais, inspirée du mancala éthiopien traditionnel.",
    "Spiele die vierreihige BuildPlay-Variante von Alemungula mit Aussaat in Ketten, inspiriert vom traditionellen äthiopischen Mancala.",
    "Jogue a variante BuildPlay de quatro fileiras com semeadura em cadeia, inspirada no mancala tradicional etíope.",
    "来玩 BuildPlay 的四排接力播种版 Alemungula，灵感源自埃塞俄比亚传统播棋。",
    "पारंपरिक इथियोपियाई मनकाला से प्रेरित अलेमुंगुला का चार पंक्तियों वाला BuildPlay रूप खेलें।",
    "العب نسخة BuildPlay من أليمونغولا بأربعة صفوف وبذر متتابع، مستوحاة من المنقلة الإثيوبية التقليدية.",
)

ALEMUNGULA_SETUP = (
    "This BuildPlay variant starts with three seeds in each pit. You control the two rows nearest your seat.",
    "Esta variante de BuildPlay empieza con tres semillas por hoyo. Controlas las dos filas más cercanas a tu asiento.",
    "Cette variante BuildPlay commence avec trois graines par case. Vous contrôlez les deux rangées les plus proches de votre place.",
    "In dieser BuildPlay-Variante liegen anfangs drei Samen in jeder Mulde. Du spielst die beiden Reihen an deinem Platz.",
    "Esta variante da BuildPlay começa com três sementes por casa. Você controla as duas fileiras mais próximas do seu lugar.",
    "此 BuildPlay 变体中，每个坑起初有三粒种子。你控制离自己座位最近的两排。",
    "इस BuildPlay रूप में हर गड्ढे में शुरू में तीन बीज होते हैं। अपनी सीट के पास की दो पंक्तियाँ आपकी हैं।",
    "تبدأ نسخة BuildPlay هذه بثلاث بذور في كل حفرة. تتحكم في الصفين الأقرب إلى مقعدك.",
)


IGISORO_SETUP = (
    "In this BuildPlay variant, all 32 pits start with four seeds. Sow around the shared ring through both sides.",
    "En esta variante de BuildPlay, los 32 hoyos empiezan con cuatro semillas. Siembra por el recorrido común que cruza ambos lados.",
    "Dans cette variante BuildPlay, les 32 cases commencent avec quatre graines. Semez sur le circuit commun qui traverse les deux camps.",
    "In dieser BuildPlay-Variante liegen anfangs vier Samen in jeder der 32 Mulden. Säe im gemeinsamen Ring über beide Seiten.",
    "Nesta variante do BuildPlay, as 32 casas começam com quatro sementes. Semeie pelo circuito comum que atravessa os dois lados.",
    "在此 BuildPlay 变体中，32 个坑起初各有四粒种子。沿经过双方区域的同一环路播种。",
    "BuildPlay के इस रूप में सभी 32 गड्ढों में शुरू में चार बीज होते हैं। दोनों पक्षों से गुज़रने वाले साझा चक्र में बीज बोएँ।",
    "في هذه النسخة من BuildPlay، تبدأ الحفر الـ32 بأربع بذور لكل حفرة. ازرع على المسار المشترك الذي يمر بجانبي اللوح.",
)


def rebuild(kind, package, source):
    columns, rows, unit, background, frame = GAMES[kind]
    width, height = max(460, columns * unit + 42), round(182 + (2 * rows - 0.5) * unit)
    if kind == "alemungula":
        width, height, unit = 420, 446, 67
        source = (PACKAGES / "alemungula_ui.js").read_text()
    if kind == "lamlameta":
        height = 324
        source = (PACKAGES / "lamlameta_ui.js").read_text()
    if kind == "endodoi":
        height = 347
        source = (PACKAGES / "endodoi_ui.js").read_text()
    if kind == "igisoro":
        height = 449
        source = (PACKAGES / "igisoro_ui.js").read_text()
    settings = {"columns": columns, "rowsPerSeat": rows, "unit": unit, "width": width, "height": height}
    selector = package["declarative_ui"]["strings"]
    retained = sorted(key for key in selector if key.startswith("server_") or key == "title")
    for i, loc in enumerate(LOCALES):
        previous = selector if loc == "en" else package["translations"][loc]["client_strings"]
        strings = {key: previous[key] for key in retained}
        strings.update({key: variants[i] for key, variants in STRINGS.items()})
        if kind == "alemungula":
            strings.update({key: variants[i] for key, variants in ALEMUNGULA_STRINGS.items()})
            strings.pop("board_turn")
            strings.pop("board_wait")
            bundle = package if loc == "en" else package["translations"][loc]
            bundle["description" if loc == "en" else "short_description"] = ALEMUNGULA_DESCRIPTIONS[i]
            rule_key = "rules" if loc == "en" else "game_logic_rules"
            if not bundle[rule_key].startswith(ALEMUNGULA_SETUP[i]):
                bundle[rule_key] = f"{ALEMUNGULA_SETUP[i]}\n\n{bundle[rule_key]}"
        if kind == "lamlameta":
            strings.update({key: variants[i] for key, variants in SOWING_FEEDBACK_STRINGS.items()})
            strings["pit_score_gain"] = strings["pit_score"] + " (+{gain})"
        if kind == "endodoi":
            strings.update({key: variants[i] for key, variants in ENDODOI_STRINGS.items()})
            strings.pop("board_turn")
            strings.pop("board_wait")
        if kind == "igisoro":
            strings.update({key: variants[i] for key, variants in IGISORO_STRINGS.items()})
            rule_key = "rules" if loc == "en" else "game_logic_rules"
            rule_bundle = package if loc == "en" else package["translations"][loc]
            if not rule_bundle[rule_key].startswith(IGISORO_SETUP[i]):
                rule_bundle[rule_key] = f"{IGISORO_SETUP[i]}\n\n{rule_bundle[rule_key]}"
        if loc == "en":
            source_strings = strings
        else:
            package["translations"][loc]["client_strings"] = strings
            package["translations"][loc]["game_ui_rules"] = INSTRUCTIONS[i]
    package["ui_instructions"] = INSTRUCTIONS[0]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": columns > 8 or kind == "igisoro"},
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
    if kind == "alemungula":
        spec = package["declarative_ui"]
        spec["boards"][1].update(y=94, height=133)
        spec["boards"].append({**spec["boards"][1], "id": "lower_frame", "y": 226})
        spec["piece_types"].update(start=piece("circle", 10, "#8edcff"),
                                   landing=piece("circle", 10, "#ffffff"))
        spec["piece_types"]["pit"].update(font_size=27)
        spec["piece_types"]["empty"].update(font_size=24)

    if kind == "lamlameta":
        spec = package["declarative_ui"]
        spec["boards"][1].update(y=116, height=136)
        spec["piece_types"].update(start=piece("circle", 10, "#8edcff"),
                                   landing=piece("circle", 10, "#ffffff"))
        spec["piece_types"]["pit"].update(font_size=25)
        spec["piece_types"]["empty"].update(font_size=23)

    if kind == "endodoi":
        spec = package["declarative_ui"]
        spec["boards"][1].update(y=94, height=164)
        spec["piece_types"].update(start=piece("circle", 11, "#8edcff"),
                                   landing=piece("circle", 11, "#ffffff"),
                                   capture=piece("circle", 11, "#ff91b5"))

    if kind == "igisoro":
        spec = package["declarative_ui"]
        spec["boards"][1].update(y=102, height=123)
        spec["boards"].append({**spec["boards"][1], "id": "lower_frame", "y": 235})
        spec["piece_types"].update(start=piece("circle", 11, "#8edcff"),
                                   landing=piece("circle", 11, "#ffffff"))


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
