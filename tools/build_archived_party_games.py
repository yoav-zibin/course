"""Rebuild the reveal and ticket tables for archived party games."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

GAMES = ("rock_paper_scissors", "tombola", "gift_trap", "psychiatrist")
TEXT = {
    "board_turn": ("Your turn to draw", "Te toca sacar un número", "À vous de tirer", "Du ziehst die nächste Zahl",
                   "Sua vez de sortear", "轮到你抽号", "नंबर निकालने की आपकी बारी", "دورك لسحب رقم"),
    "board_wait": ("{name} draws next", "{name} saca el siguiente", "{name} tire le prochain numéro",
                   "{name} zieht als Nächstes", "{name} faz o próximo sorteio", "接下来由 {name} 抽号",
                   "अगला नंबर {name} निकालेंगे", "{name} يسحب الرقم التالي"),
    "ticket_prev": ("Previous ticket", "Cartón anterior", "Carton précédent", "Vorherige Karte",
                    "Cartela anterior", "上一张号码卡", "पिछला टिकट", "البطاقة السابقة"),
    "ticket_next": ("Next ticket", "Siguiente cartón", "Carton suivant", "Nächste Karte",
                    "Próxima cartela", "下一张号码卡", "अगला टिकट", "البطاقة التالية"),
    "goal": ("First full row wins", "Gana la primera fila completa", "La première ligne complète gagne",
             "Die erste volle Reihe gewinnt", "A primeira linha completa vence", "先集齐一行即获胜",
             "पहली पूरी पंक्ति जीतती है", "أول صف مكتمل يفوز"),
    "last_ball": ("Latest number: {number}", "Último número: {number}", "Dernier numéro : {number}",
                  "Letzte Zahl: {number}", "Último número: {number}", "最新号码：{number}",
                  "नया नंबर: {number}", "آخر رقم: {number}"),
    "draw_count": ("Numbers drawn: {count}/90", "Números sorteados: {count}/90",
                   "Numéros tirés : {count}/90", "Gezogene Zahlen: {count}/90",
                   "Números sorteados: {count}/90", "已抽号码数：{count}/90",
                   "निकले नंबर: {count}/90", "الأرقام المسحوبة: {count}/90"),
    "row_progress": ("Row {row}: {count} of 5 marked", "Fila {row}: {count} de 5 marcados",
                     "Ligne {row} : {count} sur 5 cochés", "Reihe {row}: {count} von 5 markiert",
                     "Linha {row}: {count} de 5 marcados", "第 {row} 行已标记 {count}/5",
                     "पंक्ति {row}: 5 में से {count} चिह्नित", "الصف {row}: تم تحديد {count} من 5"),
    "shared_win": ("Shared win", "Victoria compartida", "Victoire partagée", "Geteilter Sieg",
                   "Vitória compartilhada", "共同获胜", "साझा जीत", "فوز مشترك"),
    "best_rows": ("Best row on each ticket", "Mejor fila de cada cartón", "Meilleure ligne par carton",
                  "Beste Reihe je Karte", "Melhor linha de cada cartela", "各卡进度最快的一行",
                  "हर टिकट की सबसे आगे की पंक्ति", "أفضل صف في كل بطاقة"),
    "results": ("✓ Winning tickets", "✓ Cartones ganadores", "✓ Cartons gagnants", "✓ Gewinnerkarten",
                "✓ Cartelas vencedoras", "✓ 获胜号码卡", "✓ विजेता टिकट", "✓ البطاقات الفائزة"),
}


GIFT_TEXT = {
    "gift_choose": ("Choose your answer", "Elige tu respuesta", "Choisissez votre réponse", "Wähle deine Antwort",
                    "Escolha sua resposta", "选择你的答案", "अपना जवाब चुनें", "اختر إجابتك"),
    "gift_guess": ("Guess what {name} chose", "Adivina qué eligió {name}", "Devinez le choix de {name}",
                   "Rate, was {name} gewählt hat", "Adivinhe a escolha de {name}", "猜猜 {name} 选了什么",
                   "अंदाज़ा लगाएँ कि {name} ने क्या चुना", "خمّن اختيار {name}"),
    "gift_wait_choose": ("{name} is choosing", "{name} está eligiendo", "{name} fait son choix", "{name} wählt",
                         "{name} está escolhendo", "{name} 正在选择", "{name} चुन रहे हैं", "{name} يختار"),
    "gift_wait_guess": ("{name} is guessing {chooser}’s choice", "{name} intenta adivinar la elección de {chooser}",
                        "{name} devine le choix de {chooser}", "{name} rät, was {chooser} gewählt hat",
                        "{name} tenta adivinhar a escolha de {chooser}", "{name} 正在猜 {chooser} 的选择",
                        "{name}, {chooser} की पसंद का अंदाज़ा लगा रहे हैं", "{name} يخمّن اختيار {chooser}"),
    "gift_locked": ("✓ Your pick · {choice}", "✓ Tu elección · {choice}", "✓ Votre choix · {choice}",
                    "✓ Deine Wahl · {choice}", "✓ Sua escolha · {choice}", "✓ 你的选择 · {choice}",
                    "✓ आपकी पसंद · {choice}", "✓ اختيارك · {choice}"),
    "gift_final_round": ("Final round", "Última ronda", "Dernière manche", "Letzte Runde",
                         "Última rodada", "最后一轮", "आखिरी दौर", "الجولة الأخيرة"),
    "gift_reveal": ("{name} chose {choice} · +{points}", "{name} eligió {choice} · +{points}",
                    "{name} a choisi {choice} · +{points}", "{name} wählte {choice} · +{points}",
                    "{name} escolheu {choice} · +{points}", "{name} 选了 {choice} · +{points}",
                    "{name} ने चुना: {choice} · +{points}", "{name} اختار {choice} · +{points}"),
    "gift_correct": ("{name} · Correct · +1", "{name} · Acierto · +1", "{name} · Bonne réponse · +1",
                     "{name} · Richtig · +1", "{name} · Acertou · +1", "{name} · 猜对 · +1",
                     "{name} · सही · +1", "{name} · صحيح · +1"),
    "gift_missed": ("{name} · Missed · +0", "{name} · Fallo · +0", "{name} · Mauvaise réponse · +0",
                    "{name} · Falsch · +0", "{name} · Errou · +0", "{name} · 猜错 · +0",
                    "{name} · गलत · +0", "{name} · خطأ · +0"),
    "gift_scoring": ("A correct guess earns 1 point. Each miss gives 1 point to the chooser.",
                     "Cada acierto vale 1 punto. Cada fallo da 1 punto a quien elige.",
                     "Une bonne réponse rapporte 1 point. Chaque erreur donne 1 point à qui a choisi.",
                     "Richtig geraten gibt 1 Punkt. Jeder Fehlversuch gibt der wählenden Person 1 Punkt.",
                     "Cada acerto vale 1 ponto. Cada erro dá 1 ponto a quem escolheu.",
                     "猜对得 1 分。每猜错一次，选择者得 1 分。",
                     "सही अंदाज़े पर 1 अंक मिलता है। हर गलत अंदाज़े पर चुनने वाले को 1 अंक मिलता है।",
                     "التخمين الصحيح يكسب نقطة. وكل تخمين خاطئ يمنح صاحب الاختيار نقطة."),
}

GIFT_INSTRUCTIONS = (
    "Tap one of the two highlighted answers on your turn. The chooser answers first in secret; everyone else guesses. When all players have answered, the previous round shows the revealed choice and points earned.",
    "En tu turno, toca una de las dos respuestas destacadas. Quien elige responde primero en secreto y los demás intentan adivinar. Cuando todos han respondido, la ronda anterior muestra la respuesta y los puntos.",
    "À votre tour, touchez l’une des deux réponses en surbrillance. La personne qui choisit répond en secret, puis les autres devinent. Une fois toutes les réponses données, le bilan affiche le choix révélé et les points.",
    "Tippe in deinem Zug auf eine der beiden markierten Antworten. Wer wählt, antwortet zuerst verdeckt. Danach raten alle anderen. Sobald alle geantwortet haben, zeigt die vorige Runde die Wahl und die Punkte.",
    "Na sua vez, toque em uma das duas respostas destacadas. Quem escolhe responde primeiro em segredo; os demais tentam adivinhar. Após todas as respostas, a rodada anterior mostra a escolha revelada e os pontos.",
    "轮到你时，点按两个高亮答案中的一个。选择者先秘密作答，其他人随后猜测。所有人作答后，上一轮会显示公开的选择和得分。",
    "अपनी बारी में दो हाइलाइट किए गए जवाबों में से एक पर टैप करें। चुनने वाला पहले गुप्त जवाब देता है, फिर बाकी खिलाड़ी अंदाज़ा लगाते हैं। सभी के जवाब देने पर पिछले दौर में असली चुनाव और मिले अंक दिखते हैं।",
    "في دورك، اضغط على إحدى الإجابتين المميزتين. يجيب صاحب الاختيار سرًا أولًا، ثم يخمّن الآخرون. بعد أن يجيب الجميع، تعرض الجولة السابقة الاختيار الذي كُشف والنقاط المكتسبة.",
)


def rebuild_gift_trap(package, source):
    english = package["declarative_ui"]["strings"]
    package["ui_instructions"] = GIFT_INSTRUCTIONS[0]
    for index, locale in enumerate(LOCALES):
        strings = english
        if locale != "en":
            translation = package["translations"][locale]
            translation["game_ui_rules"] = GIFT_INSTRUCTIONS[index]
            strings = translation["client_strings"]
        strings.update({key: values[index] for key, values in GIFT_TEXT.items()})

    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 400, "height": 494, "camera_controls": True},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 400, "height": 494,
             "color": "#322436", "line_color": "#322436"},
        ],
        "piece_types": {
            "choice_play": {"shape": "rect", "width": 368, "height": 52, "color": "#ffdea1"},
            "choice_locked": {"shape": "rect", "width": 368, "height": 52, "color": "#b8ecd6"},
            "choice_wait": {"shape": "rect", "width": 368, "height": 52, "color": "#eee1e7"},
            "score": {"shape": "rect", "width": 180, "height": 34, "color": "#49384f"},
            "score_focus": {"shape": "rect", "width": 180, "height": 34, "color": "#695170"},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def rebuild_psychiatrist(package, source):
    vocabulary = json.loads((PACKAGES / "locales" / "psychiatrist.json").read_text(encoding="utf-8"))
    english = package["declarative_ui"]["strings"]
    for index, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: values[index] for key, values in vocabulary.items()})

    width, height = 400, 510
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#322436", "line_color": "#322436"},
        ],
        "piece_types": {
            "choice_play": {"shape": "rect", "width": 368, "height": 50, "color": "#ffdea1"},
            "choice_locked": {"shape": "rect", "width": 368, "height": 50, "color": "#b8ecd6"},
            "choice_wait": {"shape": "rect", "width": 368, "height": 50, "color": "#eee1e7"},
            "score": {"shape": "rect", "width": 180, "height": 31, "color": "#49384f"},
            "score_focus": {"shape": "rect", "width": 180, "height": 31, "color": "#695170"},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def rebuild(kind, package, source):
    if kind == "psychiatrist":
        rebuild_psychiatrist(package, source)
        return
    if kind == "gift_trap":
        rebuild_gift_trap(package, source)
        return
    tombola = kind == "tombola"
    width, height = (384, 486) if tombola else (620, 431)
    english = package["declarative_ui"]["strings"]
    if tombola:
        for i, locale in enumerate(LOCALES):
            strings = english if locale == "en" else package["translations"][locale]["client_strings"]
            strings.update({key: values[i] for key, values in TEXT.items()})
        types = {
            "ticket": {**piece("rect", 352, "#eee1c4"), "height": 174},
            "winning_ticket": {**piece("rect", 352, "#f6dda7"), "height": 174},
            "ball": {**piece("circle", 58, "#f3d698", "#28322e"), "font_size": 28},
            "number": {**piece("rect", 40, "#faf3e4", "#293d39"), "font_size": 22},
            "hit": {**piece("circle", 40, "#27584b", "#ffffff"), "font_size": 22},
            "latest": {**piece("circle", 40, "#e5aa50", "#262d29"), "font_size": 22},
            "row_progress": {**piece("rect", 60, "#fff8e9", "#293d39"), "height": 34, "font_size": 18},
            "row_complete": {**piece("rect", 60, "#27584b", "#ffffff"), "height": 34, "font_size": 18},
        }
    else:
        types = {
            "jade": {**piece("circle", 127, "#a2cdb8", "#385150"), "font_size": 62},
            "cream": {**piece("circle", 127, "#ebce9f", "#634e61"), "font_size": 62},
        }
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, **({"camera_controls": True} if tombola else {})},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#304743" if tombola else "#35314a", "line_color": "#514960"},
        ],
        "piece_types": types,
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    for kind in args.games:
        path = PACKAGES / (kind + ".json")
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8"))
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
