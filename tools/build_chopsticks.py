"""Rebuild the portable Chopsticks board."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

TEXT = {
    **{key: STRINGS[key] for key in ("board_wait", "board_wins", "board_finished")},
    "hand_player": ("Player {number}", "Jugador {number}", "Joueur {number}", "Spieler {number}",
                    "Jogador {number}", "玩家 {number}", "खिलाड़ी {number}", "اللاعب {number}"),
    "hand_turn": ("{name} to move", "Turno de {name}", "Tour de {name}", "{name} ist am Zug",
                  "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "hand_goal": ("Knock out both opposing hands", "Elimina las dos manos rivales", "Éliminez les deux mains adverses",
                  "Schalte beide gegnerischen Hände aus", "Elimine as duas mãos adversárias", "淘汰对手的双手",
                  "प्रतिद्वंद्वी के दोनों हाथ बाहर करें", "أخرج يدي الخصم من اللعب"),
    "hand_replay": ("Move history", "Historial de jugadas", "Historique des coups", "Zugverlauf",
                    "Histórico de jogadas", "走棋记录", "चालों का इतिहास", "سجل النقلات"),
    "hand_choose": ("Tap one of your outlined hands", "Toca una de tus manos marcadas", "Touchez une de vos mains encadrées",
                    "Tippe auf eine deiner markierten Hände", "Toque numa de suas mãos marcadas", "点击自己的一只描边手",
                    "अपने चिह्नित हाथ पर टैप करें", "اضغط على إحدى يديك المحددتين بإطار"),
    "hand_choose_or_split": ("Tap your hand or choose a split", "Toca tu mano o elige un reparto", "Touchez votre main ou choisissez un partage",
                             "Tippe auf deine Hand oder teile auf", "Toque na sua mão ou escolha uma divisão", "点击自己的手或选择分配",
                             "अपने हाथ पर टैप करें या बँटवारा चुनें", "اضغط على يدك أو اختر توزيعًا"),
    "hand_attack": ("Tap a highlighted rival hand", "Toca una mano rival resaltada", "Touchez une main adverse surlignée",
                    "Tippe auf eine markierte Gegnerhand", "Toque numa mão adversária destacada", "点击高亮的对手手牌",
                    "प्रतिद्वंद्वी के उभरे हुए हाथ पर टैप करें", "اضغط على إحدى يدي الخصم المميزتين"),
    "hand_left": ("Left", "Izquierda", "Gauche", "Links", "Esquerda", "左手", "बायाँ", "اليسرى"),
    "hand_right": ("Right", "Derecha", "Droite", "Rechts", "Direita", "右手", "दायाँ", "اليمنى"),
    "hand_out": ("Out", "Fuera", "Éliminée", "Aus", "Fora", "出局", "बाहर", "خارج اللعب"),
    "select_named": ("Select {side} hand · {fingers}", "Seleccionar mano {side} · {fingers}",
                     "Sélectionner la main {side} · {fingers}", "{side} auswählen · {fingers}",
                     "Escolher mão {side} · {fingers}", "选择{side} · {fingers}", "{side} हाथ चुनें · {fingers}",
                     "اختر اليد {side} · {fingers}"),
    "hand_attack_result": ("Attack {side}: {fingers} to {total}", "Atacar {side}: de {fingers} a {total}",
                           "Attaquer {side} : de {fingers} à {total}", "{side} angreifen: von {fingers} auf {total}",
                           "Atacar {side}: de {fingers} para {total}", "攻击{side}：{fingers} 变为 {total}",
                           "{side} हाथ पर वार करें: {fingers} से {total}", "هاجم اليد {side}: من {fingers} إلى {total}"),
    "hand_knockout": ("Knock out {side} hand ({total})", "Eliminar mano {side} ({total})", "Éliminer la main {side} ({total})",
                      "{side} ausschalten ({total})", "Eliminar mão {side} ({total})", "淘汰{side}（{total}）",
                      "{side} हाथ बाहर करें ({total})", "أخرج اليد {side} من اللعب ({total})"),
    "hand_split": ("Split to {left} left, {right} right", "Repartir: {left} izq., {right} der.",
                   "Partager : {left} à gauche, {right} à droite", "Teilen: links {left}, rechts {right}",
                   "Dividir: {left} esq., {right} dir.", "分配为左 {left}、右 {right}",
                   "बाँटें: बायाँ {left}, दायाँ {right}", "وزّع: اليسرى {left}، اليمنى {right}"),
    "hand_clear": ("Clear selection", "Borrar selección", "Effacer la sélection", "Auswahl aufheben",
                   "Limpar seleção", "清除选择", "चयन हटाएँ", "امسح التحديد"),
    "hand_last_attack": ("Last tap · {side} +{added} → {count}", "Último toque · {side} +{added} → {count}",
                         "Dernière touche · {side} +{added} → {count}", "Letzter Angriff · {side} +{added} → {count}",
                         "Último toque · {side} +{added} → {count}", "上次点击 · {side} +{added} → {count}",
                         "पिछली चोट · {side} +{added} → {count}", "آخر ضربة · {side} +{added} ← {count}"),
    "hand_last_out": ("Last tap · {side} +{added} → out", "Último toque · {side} +{added} → fuera",
                      "Dernière touche · {side} +{added} → éliminée", "Letzter Angriff · {side} +{added} → aus",
                      "Último toque · {side} +{added} → fora", "上次点击 · {side} +{added} → 出局",
                      "पिछली चोट · {side} +{added} → बाहर", "آخر ضربة · {side} +{added} ← خارج اللعب"),
    "hand_last_split": ("Last split · {left} left, {right} right", "Último reparto · {left} izq., {right} der.",
                        "Dernier partage · {left} à gauche, {right} à droite", "Letzte Teilung · links {left}, rechts {right}",
                        "Última divisão · {left} esq., {right} dir.", "上次分配 · 左 {left}、右 {right}",
                        "पिछला बँटवारा · बायाँ {left}, दायाँ {right}", "آخر توزيع · اليسرى {left}، اليمنى {right}"),
}

INSTRUCTIONS = (
    "Tap one of your outlined hands, then tap a highlighted opposing hand. The preview shows its new count. "
    "A total of five or more knocks that hand out. To split, choose one of the offered left and right counts. "
    "Both hands must stay live and keep the same total. Knock out both opposing hands to win.",
    "Toca una de tus manos marcadas y luego una mano rival resaltada. La vista previa muestra su nuevo valor. "
    "Un total de cinco o más elimina esa mano. Para repartir, elige una de las combinaciones de izquierda y derecha. "
    "Ambas manos deben seguir activas y conservar el total. Elimina las dos manos rivales para ganar.",
    "Touchez une de vos mains encadrées, puis une main adverse surlignée. L’aperçu indique son nouveau nombre de doigts. "
    "Un total d’au moins cinq élimine la main. Pour partager, choisissez une des répartitions gauche-droite proposées. "
    "Les deux mains doivent rester en jeu et garder le même total. Éliminez les deux mains adverses pour gagner.",
    "Tippe auf eine deiner markierten Hände und dann auf eine markierte Gegnerhand. Die Vorschau zeigt deren neue Fingerzahl. "
    "Fünf oder mehr schalten die Hand aus. Zum Teilen wählst du eine der angebotenen Links-rechts-Aufteilungen. "
    "Beide Hände müssen im Spiel bleiben, die Summe bleibt gleich. Schalte beide gegnerischen Hände aus, um zu gewinnen.",
    "Toque numa de suas mãos marcadas e depois numa mão adversária destacada. A previsão mostra o novo valor. "
    "Um total de cinco ou mais elimina a mão. Para dividir, escolha uma das combinações de esquerda e direita. "
    "As duas mãos devem ficar ativas e manter o mesmo total. Elimine as duas mãos adversárias para vencer.",
    "先点击自己的一只描边手，再点击对手的一只高亮手。预览会显示目标手的新点数。总数达到五或更多时，该手出局。"
    "要重新分配，请选择提供的左右手点数组合。双手都必须保留点数，且总数不变。使对手的双手出局即可获胜。",
    "अपने किसी चिह्नित हाथ पर टैप करें, फिर प्रतिद्वंद्वी के उभरे हुए हाथ पर टैप करें। पूर्वावलोकन नई संख्या दिखाता है। "
    "कुल पाँच या अधिक होने पर वह हाथ बाहर हो जाता है। बाँटने के लिए बाएँ और दाएँ हाथ का कोई उपलब्ध विकल्प चुनें। "
    "दोनों हाथ खेल में रहें और कुल संख्या वही रहे। जीतने के लिए प्रतिद्वंद्वी के दोनों हाथ बाहर करें।",
    "اضغط على إحدى يديك المحددتين بإطار، ثم على يد مميزة للخصم. تعرض المعاينة عدد الأصابع الجديد. "
    "إذا بلغ المجموع خمسة أو أكثر خرجت اليد من اللعب. للتوزيع اختر إحدى مجموعات الأعداد المعروضة لليد اليسرى واليمنى. "
    "يجب أن تبقى اليدان في اللعب وأن يبقى المجموع كما هو. للفوز أخرج يدي الخصم من اللعب.",
)


def rectangle(width, height, color):
    return {**piece("rect", width, color), "height": height}


def rebuild(package, source):
    english = package["declarative_ui"]["strings"]
    package["ui_instructions"] = INSTRUCTIONS[0]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.pop("attack_named", None)
        strings.update({key: words[i] for key, words in TEXT.items()})
        if locale != "en":
            package["translations"][locale]["game_ui_rules"] = INSTRUCTIONS[i]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 480, "height": 365},
        "boards": [{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 480, "height": 365,
                    "color": "#25344b", "line_color": "#25344b"}],
        "piece_types": {
            **{name: rectangle(198, 76, color)
               for name, color in (("gold", "#f1d199"), ("blue", "#c4e5fb"), ("dead", "#a0a9b8"))},
            **{name: rectangle(208, 86, color)
               for name, color in (("ready", "#7ec5ef"), ("bright", "#cefc88"), ("changed", "#f59e55"))},
            "raised": rectangle(10, 26, "#364357"),
            "lowered": rectangle(10, 10, "#79899a"),
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    path = PACKAGES / "chopsticks.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    rebuild(package, (PACKAGES / "chopsticks_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
