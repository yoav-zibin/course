"""Compile the linked maps and evidence boards for archived investigation games."""
import argparse
import json
import re

from build_archived_abstract_games import PACKAGES
from build_archived_tactical_cards import tile

GAMES = {
    "cluedo": ("#383440", "#51424a", 801, [
        (108, 246), (344, 237), (571, 246), (575, 380), (575, 526),
        (341, 555), (110, 530), (100, 388), (342, 393),
    ]),
    "mystery_of_the_abbey": ("#35433f", "#526758", 820, [
        (103, 251), (333, 218), (563, 251), (557, 406), (326, 427), (101, 396),
    ]),
    "fury_of_dracula": ("#353646", "#454f61", 782, [
        (102, 257), (138, 393), (93, 535), (255, 523), (320, 396),
        (258, 237), (494, 246), (477, 414), (399, 548), (588, 540),
    ]),
    "baker_street": ("#3e3835", "#5f5145", 917, [
        (344, 292), (140, 258), (509, 245), (569, 392), (568, 544),
        (132, 416), (445, 420), (108, 549), (290, 562), (385, 516),
    ]),
    "micromacro": ("#34434d", "#536576", 805, []),
}


LOCALES = ("en", "es", "fr", "de", "pt", "zh", "hi", "ar")
CLUEDO_STRINGS = {
    "your_turn": ("Your turn · {name}", "Tu turno · {name}", "À vous de jouer · {name}", "Du bist dran · {name}", "Sua vez · {name}", "轮到你了 · {name}", "आपकी बारी · {name}", "دورك · {name}"),
    "move_prompt": ("Roll {roll} · Tap a highlighted room", "Dado {roll} · Toca una sala resaltada", "Dé {roll} · Touchez une pièce en surbrillance", "Wurf {roll} · Tippe auf einen markierten Raum", "Dado {roll} · Toque numa sala destacada", "掷出 {roll} · 点选高亮房间", "पासा {roll} · हाइलाइट किए गए कमरे पर टैप करें", "النرد {roll} · اضغط على غرفة مميزة"),
    "stay_in": ("Stay in {room}", "Quédate en {room}", "Rester dans {room}", "In {room} bleiben", "Ficar em {room}", "留在{room}", "{room} में रहें", "ابقَ في {room}"),
    "pick_suggest_suspect": ("Suggest a suspect", "Sugiere un sospechoso", "Suggérez un suspect", "Verdächtigen vorschlagen", "Sugira um suspeito", "推测嫌疑人", "एक संदिग्ध सुझाएँ", "اقترح مشتبهًا به"),
    "pick_suggest_weapon": ("Suggest a weapon", "Sugiere un arma", "Suggérez une arme", "Waffe vorschlagen", "Sugira uma arma", "推测凶器", "एक हथियार सुझाएँ", "اقترح سلاحًا"),
    "pick_accuse_suspect": ("Accusation · Pick a suspect", "Acusación · Elige un sospechoso", "Accusation · Choisissez un suspect", "Anklage · Verdächtigen wählen", "Acusação · Escolha um suspeito", "指控 · 选择嫌疑人", "आरोप · संदिग्ध चुनें", "اتهام · اختر مشتبهًا به"),
    "pick_accuse_weapon": ("Accusation · Pick a weapon", "Acusación · Elige un arma", "Accusation · Choisissez une arme", "Anklage · Waffe wählen", "Acusação · Escolha uma arma", "指控 · 选择凶器", "आरोप · हथियार चुनें", "اتهام · اختر سلاحًا"),
    "pick_accuse_room": ("Accusation · Pick a room", "Acusación · Elige una sala", "Accusation · Choisissez une pièce", "Anklage · Raum wählen", "Acusação · Escolha uma sala", "指控 · 选择房间", "आरोप · कमरा चुनें", "اتهام · اختر غرفة"),
    "accuse_warning": ("A wrong accusation eliminates you.", "Una acusación errónea te elimina.", "Une accusation erronée vous élimine.", "Bei einer falschen Anklage scheidest du aus.", "Uma acusação errada elimina você.", "指控错误将被淘汰。", "गलत आरोप लगाने पर आप बाहर हो जाएँगे।", "الاتهام الخاطئ يُقصيك من اللعب."),
    "confirm_accuse": ("Confirm accusation", "Confirma la acusación", "Confirmer l’accusation", "Anklage bestätigen", "Confirme a acusação", "确认指控", "आरोप की पुष्टि करें", "أكّد الاتهام"),
    "latest_suggestion": ("Last suggestion · {name}", "Última sugerencia · {name}", "Dernière suggestion · {name}", "Letzter Verdacht · {name}", "Última sugestão · {name}", "上次推测 · {name}", "पिछला सुझाव · {name}", "آخر اقتراح · {name}"),
    "shown_cards": ("Cards shown to you", "Cartas que te mostraron", "Cartes qu’on vous a montrées", "Dir gezeigte Karten", "Cartas mostradas a você", "向你展示过的牌", "आपको दिखाए गए कार्ड", "البطاقات التي عُرضت عليك"),
    "more_cards": ("More cards", "Más cartas", "Autres cartes", "Weitere Karten", "Mais cartas", "更多牌", "और कार्ड", "بطاقات أخرى"),
    "still_refutes": ("Your hand can still refute suggestions.", "Tus cartas aún pueden refutar sugerencias.", "Vos cartes peuvent encore réfuter les suggestions.", "Deine Karten können Verdächtigungen weiter widerlegen.", "Suas cartas ainda podem refutar sugestões.", "你的手牌仍可反驳推测。", "आपके कार्ड अब भी सुझावों को गलत साबित कर सकते हैं।", "لا تزال بطاقاتك قادرة على دحض الاقتراحات."),
    "solution": ("Case solution", "Solución del caso", "Solution de l’enquête", "Lösung des Falls", "Solução do caso", "案件真相", "मामले का हल", "حل القضية"),
    "cold_case": ("Draw · The trail went cold", "Empate · Se perdió el rastro", "Match nul · La piste s’est refroidie", "Unentschieden · Die Spur ist kalt", "Empate · O rastro esfriou", "平局 · 线索中断", "बराबरी · सुराग ठंडे पड़ गए", "تعادل · انقطع أثر الأدلة"),
    "case_closed": ("Case closed", "Caso cerrado", "Enquête terminée", "Fall abgeschlossen", "Caso encerrado", "案件结束", "मामला बंद", "أُغلقت القضية"),
}

CLUEDO_INSTRUCTIONS = (
    "Tap a highlighted room to move or stay. Suggest a suspect and weapon for that room, or end your turn before picking a suspect. To accuse, choose a suspect, weapon and room, then confirm. Use Cards shown to you to review your private evidence.",
    "Toca una sala resaltada para moverte o quedarte. Sugiere un sospechoso y un arma para esa sala, o termina el turno antes de elegir al sospechoso. Para acusar, elige sospechoso, arma y sala, y confirma. Consulta Cartas que te mostraron para ver tus pistas privadas.",
    "Touchez une pièce en surbrillance pour vous déplacer ou rester sur place. Suggérez un suspect et une arme dans cette pièce, ou terminez votre tour avant de choisir un suspect. Pour accuser, choisissez un suspect, une arme et une pièce, puis confirmez. Retrouvez vos indices privés dans Cartes qu’on vous a montrées.",
    "Tippe auf einen markierten Raum, um dich zu bewegen oder zu bleiben. Schlage für diesen Raum einen Verdächtigen und eine Waffe vor oder beende den Zug, bevor du einen Verdächtigen wählst. Wähle für eine Anklage Verdächtigen, Waffe und Raum und bestätige. Deine privaten Hinweise stehen unter Dir gezeigte Karten.",
    "Toque numa sala destacada para se mover ou ficar. Sugira um suspeito e uma arma nessa sala ou encerre a vez antes de escolher o suspeito. Para acusar, escolha suspeito, arma e sala e confirme. Veja suas pistas privadas em Cartas mostradas a você.",
    "点选高亮房间移动或原地停留。为该房间推测一名嫌疑人和一件凶器，也可以在选嫌疑人前结束回合。指控时选择嫌疑人、凶器和房间，然后确认。可在“向你展示过的牌”中查看私密线索。",
    "चलने या वहीं रहने के लिए हाइलाइट किए गए कमरे पर टैप करें। उस कमरे के लिए एक संदिग्ध और हथियार सुझाएँ, या संदिग्ध चुनने से पहले अपनी बारी खत्म करें। आरोप लगाने के लिए संदिग्ध, हथियार और कमरा चुनें, फिर पुष्टि करें। अपने निजी सुराग आपको दिखाए गए कार्ड में देखें।",
    "اضغط على غرفة مميزة للانتقال إليها أو للبقاء فيها. اقترح مشتبهًا به وسلاحًا لتلك الغرفة، أو أنهِ دورك قبل اختيار المشتبه به. للاتهام، اختر مشتبهًا به وسلاحًا وغرفة ثم أكّد. راجع أدلتك الخاصة في البطاقات التي عُرضت عليك.",
)


def rebuild_cluedo(package):
    spec = package["declarative_ui"]
    tables = {"en": spec["strings"]}
    tables.update({code: item["client_strings"] for code, item in package["translations"].items()})
    retained = {"accuse_button", "eliminated_line", "end_turn", "shown_by", "shown_line", "shown_none",
                "waiting", "wins", "your_hand"}
    for index, code in enumerate(LOCALES):
        table = {key: value for key, value in tables[code].items() if key in retained or key.startswith("server_")}
        table.update({key: values[index] for key, values in CLUEDO_STRINGS.items()})
        if code == "en":
            package["ui_instructions"] = CLUEDO_INSTRUCTIONS[index]
        else:
            package["translations"][code]["game_ui_rules"] = CLUEDO_INSTRUCTIONS[index]
            package["translations"][code]["client_strings"] = table
        tables[code] = table
    strings = tables["en"]
    source = (PACKAGES / "cluedo_ui.js").read_text(encoding="utf-8")
    width, height = 540, 632
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": width,
                    "height": height, "color": "#25232d", "line_color": "#25232d"}],
        "piece_types": {
            "room": tile(156, 64, "#494451", 20),
            "legal": tile(156, 64, "#b2dec5", 20),
            "selected": tile(156, 64, "#ffe2a4", 20),
            **{f"seat_{i}": spec["piece_types"][f"seat_{i}"] for i in range(4)},
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


def rebuild(package, kind, source):
    color, field, height, coords = GAMES[kind]
    strings = package["declarative_ui"]["strings"]
    if coords:
        code = package["server_code"]
        js = re.search(r"const ADJ = (.*?);", code, re.DOTALL)[1]
        without_comments = re.sub(r"//[^\n]*", "", js)
        adj = json.loads(re.sub(r",\s*]", "]", without_comments))
    else:
        adj = []
    links = sorted({tuple(sorted((i, j))) for i, row in enumerate(adj) for j in row})
    types = {
        "place": tile(104, 66, "#9c8877", 19),
        "place_active": tile(112, 71, "#9fceb5", 19),
        "place_flag": tile(104, 66, "#d6ad75", 19),
        "suspect": tile(150, 94, "#ddcfac", 19),
        "suspect_active": tile(150, 94, "#a7cfba", 19),
        "suspect_cleared": tile(150, 94, "#c5bab2", 19),
        "city_light": tile(87, 87, "#a4b5ad", 25),
        "city_dark": tile(87, 87, "#829ea7", 25),
        "area_hint": tile(87, 87, "#dae4b5", 25),
        "empty": tile(87, 87, "#7d8a91", 25),
        "evidence_0": tile(87, 87, "#d9cc9f", 28),
        "evidence_1": tile(87, 87, "#bacbe0", 28),
        "evidence_2": tile(87, 87, "#eac59f", 28),
    }
    types.update({f"seat_{i}": tile(27, 27, accent, 17, "circle") for i, accent in enumerate(
        ("#eda8ab", "#b5c9f0", "#f6d68c", "#add6be"))})
    settings = {"kind": kind, "coords": coords, "adj": adj, "links": links}
    return {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 680, "height": height},
        "boards": [
            {"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": height,
             "color": color, "line_color": color},
            {"id": "paper", "kind": "zone", "x": 13, "y": 193 if coords else 143, "width": 654,
             "height": 395 if coords else 525, "color": field, "line_color": "#a69477"},
        ],
        "piece_types": types, "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    source = (PACKAGES / "archived_investigation_ui.js").read_text(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*")
    kinds = parser.parse_args().games or GAMES
    for kind in kinds:
        if kind not in GAMES:
            parser.error(f"unknown investigation game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if kind == "micromacro":
            spec = package["declarative_ui"]
            reducer = (PACKAGES / "micromacro_ui.js").read_text(encoding="utf-8")
            spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False)};\n\n" + reducer
        else:
            package["declarative_ui"] = rebuild_cluedo(package) if kind == "cluedo" else rebuild(package, kind, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
