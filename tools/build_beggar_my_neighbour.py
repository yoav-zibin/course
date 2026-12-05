"""Rebuild the Beggar-My-Neighbour authoring package."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS

TEXT = {
    "turn": ("{name}'s turn", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug",
             "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "flip": ("Flip top card", "Voltear carta", "Retourner la carte", "Karte aufdecken",
             "Virar carta", "翻开顶牌", "ऊपर का पत्ता पलटें", "اقلب الورقة العلوية"),
    "cards": ("Cards: {cards}", "Cartas: {cards}", "Cartes : {cards}", "Karten: {cards}",
              "Cartas: {cards}", "余牌：{cards}", "पत्ते: {cards}", "الأوراق: {cards}"),
    "pile": ("Cards in pile: {cards}", "Cartas en la mesa: {cards}", "Cartes au centre : {cards}",
             "Karten im Stapel: {cards}", "Cartas na mesa: {cards}", "中央牌堆：{cards}",
             "ढेर में पत्ते: {cards}", "أوراق الوسط: {cards}"),
    "owe": ("Cards to pay: {n}", "Cartas por pagar: {n}", "Cartes à payer : {n}", "Zu zahlen: {n}",
            "Cartas a pagar: {n}", "还需支付：{n} 张", "देने को बचे पत्ते: {n}", "الأوراق الواجب دفعها: {n}"),
    "ordinary_turn": ("Flip one card", "Voltea una carta", "Retournez une carte", "Eine Karte aufdecken",
                      "Vire uma carta", "翻开一张牌", "एक पत्ता पलटें", "اقلب ورقة واحدة"),
    "flipped": ("Last flip: {name}", "Último giro: {name}", "Dernière carte : {name}",
                "Zuletzt aufgedeckt: {name}", "Última virada: {name}", "上次翻牌：{name}",
                "पिछला पत्ता: {name}", "آخر من قلب ورقة: {name}"),
    "collected": ("{name} took the pile ({n})", "{name} se llevó el montón ({n})",
                  "{name} prend le tas ({n})", "{name} nimmt den Stapel ({n})",
                  "{name} levou o monte ({n})", "{name} 收走了牌堆（{n} 张）",
                  "{name} ने ढेर लिया ({n})", "أخذ {name} كومة الوسط ({n})"),
    "out_of_cards": ("{name} has no card to flip", "{name} no tiene cartas",
                     "{name} n'a plus de carte", "{name} hat keine Karte mehr",
                     "{name} ficou sem cartas", "{name} 无牌可翻",
                     "{name} के पास पलटने को पत्ता नहीं है", "نفدت أوراق {name}"),
    "cap_draw": ("Draw after 500 flips", "Empate tras 500 giros", "Nul après 500 cartes",
                 "Remis nach 500 Karten", "Empate após 500 viradas", "翻牌达 500 次，平局",
                 "500 बार पलटने पर बराबरी", "تعادل بعد 500 قلبة"),
    "ready": ("Waiting to start", "La partida aún no empieza", "En attente du début",
              "Warten auf Spielbeginn", "Aguardando o início", "等待开始", "खेल शुरू होने की प्रतीक्षा", "بانتظار البدء"),
    "opening": ("No cards flipped yet", "Aún no se ha volteado ninguna carta",
                "Aucune carte retournée", "Noch keine Karte aufgedeckt",
                "Nenhuma carta virada", "还未翻牌", "अभी कोई पत्ता नहीं पलटा", "لم تُقلب أي ورقة بعد"),
    "board_wins": STRINGS["board_wins"],
    "board_finished": STRINGS["board_finished"],
}
RULES = (
    "Each player starts with 26 face-down cards. Take turns flipping the top card. A jack, queen, king or ace makes the other player try to pay 1, 2, 3 or 4 cards. Flip them one at a time. Any jack, queen, king or ace cancels the old payment and starts a new one for the other player. If the payment is completed with number cards, the last challenger puts the pile under their stack and flips next. If you have no card when you must flip, you lose. The 500th flip ends the game in a draw.",
    "Cada jugador empieza con 26 cartas boca abajo. Por turnos, volteen la carta superior. Una jota, reina, rey o as exige al rival pagar 1, 2, 3 o 4 cartas. Se voltean de una en una. Si aparece otra jota, reina, rey o as, anula el pago anterior y el rival debe pagar el nuevo. Si se completa el pago con cartas numéricas, quien lanzó el último reto pone el montón debajo de su mazo y voltea la carta siguiente. Si te toca voltear y no tienes cartas, pierdes. Al voltear la carta número 500, la partida acaba en empate.",
    "Chaque joueur commence avec 26 cartes face cachée. Chacun retourne à son tour la carte du dessus. Un valet, une dame, un roi ou un as oblige l’adversaire à payer 1, 2, 3 ou 4 cartes, une par une. Tout nouveau valet, dame, roi ou as annule le paiement précédent et en impose un nouveau à l’autre joueur. Si le paiement est effectué avec des cartes numériques, le dernier joueur à l’avoir réclamé ramasse le tas, le place sous sa pile et retourne la carte suivante. Si vous devez retourner une carte et que vous n’en avez plus, vous perdez. La 500e carte retournée donne un match nul.",
    "Beide beginnen mit 26 verdeckten Karten. Deckt abwechselnd die oberste Karte auf. Bei Bube, Dame, König oder Ass muss der andere Spieler 1, 2, 3 oder 4 Karten einzeln aufdecken. Jeder neue Bube, jede Dame, jeder König und jedes Ass hebt die alte Zahlung auf und verlangt eine neue vom anderen Spieler. Wird vollständig mit Zahlenkarten gezahlt, legt der letzte Fordernde den Stapel unter seine Karten und deckt als Nächstes auf. Wer aufdecken muss und keine Karte mehr hat, verliert. Nach der 500. aufgedeckten Karte endet das Spiel unentschieden.",
    "Cada jogador começa com 26 cartas viradas para baixo. Alternem-se a virar a carta do topo. Um valete, uma dama, um rei ou um ás obriga o adversário a pagar 1, 2, 3 ou 4 cartas, uma de cada vez. Outro valete, dama, rei ou ás anula o pagamento anterior e passa a cobrança ao outro jogador. Se o pagamento terminar com cartas numeradas, quem fez a última cobrança coloca o monte sob seu baralho e vira a próxima carta. Se precisar virar uma carta e não tiver nenhuma, você perde. A 500ª carta virada encerra a partida em empate.",
    "每人从 26 张背面朝上的牌开始。轮流翻开顶牌。翻出 J、Q、K 或 A 时，对手须依次翻 1、2、3 或 4 张牌来支付。若翻出新的 J、Q、K 或 A，原支付立即取消，改由另一方支付。若用数字牌付足，最后发起挑战的人把中央牌堆放到自己牌叠底下，并翻下一张牌。轮到你翻牌却无牌可翻时，你输。翻出第 500 张牌后，本局以平局结束。",
    "दोनों खिलाड़ी 26 उलटे पत्तों से शुरू करते हैं। बारी-बारी से ऊपर का पत्ता पलटें। गुलाम, बेगम, बादशाह या इक्का आने पर दूसरे खिलाड़ी को क्रमशः 1, 2, 3 या 4 पत्ते एक-एक करके पलटने होते हैं। इनमें फिर से गुलाम, बेगम, बादशाह या इक्का आए तो पुराना भुगतान रद्द होता है और दूसरे खिलाड़ी को नया भुगतान करना होता है। अंक वाले पत्तों से भुगतान पूरा होने पर आखिरी चुनौती देने वाला बीच का ढेर अपने पत्तों के नीचे रखकर अगला पत्ता पलटता है। जब आपको पत्ता पलटना हो और आपके पास कोई पत्ता न हो, आप हार जाते हैं। 500वाँ पत्ता पलटने पर खेल बराबर होता है।",
    "يبدأ كل لاعب بـ26 ورقة مقلوبة. تناوبا على قلب الورقة العلوية. عند ظهور ولد أو بنت أو ملك أو آس، يدفع الخصم 1 أو 2 أو 3 أو 4 أوراق على الترتيب، واحدة تلو الأخرى. ظهور ولد أو بنت أو ملك أو آس جديد يلغي الدفع السابق وينقل الدفع إلى اللاعب الآخر. إذا اكتمل الدفع بأوراق رقمية، يضع آخر من طلب الدفع كومة الوسط أسفل رزمته ويقلب الورقة التالية. إذا وجب عليك قلب ورقة ولم تبق لديك أوراق، تخسر. تنتهي المباراة بالتعادل عند قلب الورقة رقم 500.",
)
INSTRUCTIONS = (
    "On your turn, tap your highlighted deck or Flip top card. When you owe cards, flip one at a time. The table shows how many cards you still owe and who took the pile.",
    "En tu turno, toca tu mazo resaltado o Voltear carta. Si debes cartas, voltéalas de una en una. La mesa indica cuántas faltan y quién se llevó el montón.",
    "À votre tour, touchez votre pile en surbrillance ou Retourner la carte. Payez une carte à la fois. La table indique le reste à payer et qui a pris le tas.",
    "Tippe am Zug auf deinen markierten Stapel oder auf Karte aufdecken. Zahle Karte für Karte. Die Anzeige zeigt, wie viele Karten noch fehlen und wer den Stapel genommen hat.",
    "Na sua vez, toque no baralho destacado ou em Virar carta. Pague uma carta por vez. A mesa mostra quantas faltam e quem levou o monte.",
    "轮到你时，轻点高亮的牌叠或“翻开顶牌”。需要支付时逐张翻牌。牌桌会显示还需支付的张数和收走牌堆的人。",
    "अपनी बारी में चमकते ढेर या ‘ऊपर का पत्ता पलटें’ पर टैप करें। देने के पत्ते एक-एक करके पलटें। मेज़ पर शेष भुगतान और ढेर लेने वाला खिलाड़ी दिखते हैं।",
    "في دورك، اضغط على رزمتك المميزة أو على «اقلب الورقة العلوية». ادفع ورقة واحدة في كل مرة. تعرض الطاولة عدد الأوراق المتبقية للدفع ومن أخذ كومة الوسط.",
)


def card(color, text_color, *, deck=False):
    return {
        "shape": "rect", "width": 76 if deck else 78, "height": 58 if deck else 92,
        "color": color, "text_color": text_color, "font_size": 34,
    }


def rebuild(package):
    old_strings = package["declarative_ui"]["strings"]
    strings = {"server_illegal": old_strings["server_illegal"]}
    for index, locale in enumerate(LOCALES):
        table = {key: values[index] for key, values in TEXT.items()}
        if locale == "en":
            strings.update(table)
        else:
            translation = package["translations"][locale]
            table["server_illegal"] = translation["client_strings"]["server_illegal"]
            translation.update(client_strings=table, game_logic_rules=RULES[index],
                               game_ui_rules=INSTRUCTIONS[index])

    width, height = 360, 401
    source = (PACKAGES / "beggar_my_neighbour_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": width, "height": height},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#193a37", "line_color": "#42665f"},
            {"id": "stock_0", "kind": "zone", "x": 10, "y": 77, "width": 164, "height": 119,
             "color": "#254843", "line_color": "#42665f"},
            {"id": "stock_1", "kind": "zone", "x": 186, "y": 77, "width": 164, "height": 119,
             "color": "#254843", "line_color": "#42665f"},
        ],
        "piece_types": {
            "deck": card("#426c68", "#f6e7cd", deck=True),
            "active_deck": card("#a67437", "#fff6d9", deck=True),
            "empty": card("#1b3530", "#91afa5", deck=True),
            "face": card("#f6e7cd", "#253e3c"),
            "red": card("#f6e7cd", "#9b3548"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }
    package["rules"] = RULES[0]
    package["ui_instructions"] = INSTRUCTIONS[0]
    package["server_code"] = (PACKAGES / "beggar_my_neighbour_server.js").read_text(encoding="utf-8")


if __name__ == "__main__":
    path = PACKAGES / "beggar_my_neighbour.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    rebuild(package)
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
