"""Rebuild archived card-shedding and capturing tables."""
import argparse
import json
import re

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS

PARTITION_GAMES = {"basra", "tablanet"}
GAMES = {"basra": ("basra", None), "tablanet": ("tablanet", None),
         "bastra": ("capture", None), "last_card": ("shed", 12), "macau": ("shed", 12),
         "one_card": ("shed", 5), "tablanette": ("capture", None), "whot": ("whot", None),
         "zwickern": ("capture", None)}
TEXT = {
    **{key: STRINGS[key] for key in ("board_turn", "board_wait", "board_draw", "board_wins")},
    "pile_play": ("Play {card}", "Jugar {card}", "Jouer {card}", "{card} spielen", "Jogar {card}", "打出 {card}", "{card} खेलें", "العب {card}"),
    "pile_hand": ("Your hand", "Tu mano", "Votre main", "Deine Hand", "Sua mão", "你的手牌", "आपके पत्ते", "أوراقك"),
    "pile_table": ("Cards on the table", "Cartas en la mesa", "Cartes sur la table", "Karten auf dem Tisch", "Cartas na mesa", "桌面牌", "मेज़ पर पत्ते", "الأوراق على الطاولة"),
    "pile_discard": ("Discard pile", "Pila de descartes", "Défausse", "Ablagestapel", "Pilha de descarte", "弃牌堆", "छोड़े हुए पत्ते", "كومة الأوراق المستبعدة"),
    "pile_matching": ("Match {symbol}", "Coincide con {symbol}", "Correspond à {symbol}", "{symbol} passend spielen", "Combine com {symbol}", "匹配 {symbol}", "{symbol} से मिलाएँ", "طابق {symbol}"),
    "pile_choose": ("Choose {symbol}", "Elegir {symbol}", "Choisir {symbol}", "{symbol} wählen", "Escolher {symbol}", "选择 {symbol}", "{symbol} चुनें", "اختر {symbol}"),
    "pile_cancel": ("Cancel selection", "Cancelar selección", "Annuler la sélection", "Auswahl abbrechen", "Cancelar seleção", "取消选择", "चयन रद्द करें", "ألغِ التحديد"),
    "pile_cards_prev": ("Previous cards", "Cartas anteriores", "Cartes précédentes", "Vorherige Karten", "Cartas anteriores", "上一组牌", "पिछले पत्ते", "الأوراق السابقة"),
    "pile_cards_next": ("More cards", "Más cartas", "Plus de cartes", "Weitere Karten", "Mais cartas", "更多牌", "और पत्ते", "أوراق أخرى"),
    "pile_suggest": ("Select a capture", "Seleccionar una captura", "Sélectionner une prise", "Einen Fang auswählen",
                     "Selecionar uma captura", "选择一种吃牌", "एक पकड़ चुनें", "اختر مجموعة للأخذ"),
    "pile_table_prev": ("Earlier table cards", "Cartas anteriores de la mesa", "Cartes précédentes de la table", "Frühere Tischkarten", "Cartas anteriores na mesa", "上组桌面牌", "मेज़ के पिछले पत्ते", "أوراق الطاولة السابقة"),
    "pile_table_next": ("More table cards", "Más cartas de la mesa", "Autres cartes de la table", "Weitere Tischkarten", "Mais cartas na mesa", "更多桌面牌", "मेज़ के और पत्ते", "المزيد من أوراق الطاولة"),
}

LAST_CARD_TEXT = {
    "last_match": ("Match {rank} or {symbol}", "Iguala {rank} o {symbol}", "Suis {rank} ou {symbol}", "Passend: {rank} oder {symbol}",
                   "Combine {rank} ou {symbol}", "跟出 {rank} 或 {symbol}", "{rank} या {symbol} मिलाएँ", "طابق {rank} أو {symbol}"),
    "last_debt": ("Draw penalty: {number}", "Penalización: {number}", "Pénalité : {number}", "Ziehstrafe: {number}",
                  "Penalidade: {number}", "罚抽 {number} 张", "दंड: {number} पत्ते", "عقوبة السحب: {number}"),
    "last_stack": ("Stack a {rank} or draw", "Juega un {rank} o roba", "Joue un {rank} ou pioche", "Lege {rank} oder ziehe",
                   "Jogue um {rank} ou compre", "叠加 {rank} 或摸牌", "{rank} खेलें या पत्ते लें", "العب {rank} أو اسحب"),
    "last_highlight": ("Tap a highlighted card", "Toca una carta marcada", "Touche une carte marquée", "Markierte Karte antippen",
                       "Toque numa carta marcada", "点按高亮的牌", "चमकता पत्ता टैप करें", "اضغط على ورقة مميزة"),
    "last_draw_hint": ("Draw to end your turn", "Roba para pasar el turno", "Pioche pour finir ton tour", "Ziehe, um den Zug zu beenden",
                       "Compre para encerrar a vez", "摸牌以结束回合", "बारी खत्म करने के लिए पत्ते लें", "اسحب لإنهاء دورك"),
    "last_choose": ("Choose a suit for {card}", "Elige un palo para {card}", "Choisis la couleur de {card}", "Wähle die Farbe für {card}",
                    "Escolha o naipe de {card}", "为 {card} 选择花色", "{card} के लिए सूट चुनें", "اختر نوعًا للورقة {card}"),
    "last_select_ace": ("Select {card} to choose a suit", "Selecciona {card} para elegir palo",
                        "Sélectionne {card} pour choisir la couleur", "Wähle {card}, um die Farbe festzulegen",
                        "Selecione {card} para escolher o naipe", "选择 {card} 后指定花色",
                        "{card} चुनकर सूट तय करें", "اختر {card} لتحديد نوع الورق"),
    "last_played": ("{name} played {card}", "{name} jugó {card}", "{name} a joué {card}", "{name} spielte {card}",
                    "{name} jogou {card}", "{name} 打出 {card}", "{name} ने {card} खेला", "لعب {name} الورقة {card}"),
    "last_changed": ("{name} played {card} · chose {symbol}", "{name} jugó {card} · eligió {symbol}", "{name} a joué {card} · choix {symbol}",
                     "{name} spielte {card} · wählte {symbol}", "{name} jogou {card} · escolheu {symbol}", "{name} 打出 {card} 并选了 {symbol}",
                     "{name} ने {card} खेला · {symbol} चुना", "لعب {name} الورقة {card} واختار {symbol}"),
    "last_skipped": ("{name} played {card} · next seat skips", "{name} jugó {card} · salta un turno",
                     "{name} a joué {card} · tour suivant sauté", "{name} spielte {card} · ein Sitz setzt aus",
                     "{name} jogou {card} · pula uma vez", "{name} 打出 {card}，跳过下一位",
                     "{name} ने {card} खेला · अगली बारी छूटी", "لعب {name} الورقة {card} فتخطى اللاعب التالي"),
    "last_drew": ("{name} drew {number}", "{name} robó {number}", "{name} a pioché {number}", "{name} zog {number}",
                  "{name} comprou {number}", "{name} 摸了 {number} 张", "{name} ने {number} पत्ते लिए", "سحب {name} عدد {number} من الأوراق"),
    "last_stock_empty": ("{name} passed · deck empty", "{name} pasó · mazo vacío", "{name} a passé · pioche vide", "{name} passt · Stapel leer",
                         "{name} passou · monte vazio", "{name} 跳过，牌堆已空", "{name} ने बारी छोड़ी · गड्डी खाली", "مرّر {name} دوره · الرزمة فارغة"),
    "last_ended": ("Match ended", "Partida terminada", "Partie terminée", "Partie beendet",
                   "Partida encerrada", "对局结束", "मैच समाप्त", "انتهت المباراة"),
    "last_empty_hand": ("Hand emptied", "Mano vacía", "Main vide", "Hand leer",
                        "Mão vazia", "手牌已出完", "हाथ खाली", "نفدت أوراق اليد"),
    "last_turn_limit": ("200-turn limit reached", "Límite de 200 turnos", "Limite de 200 tours", "Limit von 200 Zügen erreicht",
                        "Limite de 200 turnos", "达到 200 回合上限", "200 बारियों की सीमा पूरी", "تم بلوغ حد 200 دور"),
}

LAST_CARD_INSTRUCTIONS = (
    "Tap a highlighted card to play it. Tap an ace, then choose a suit. When facing a draw penalty, stack the same rank or draw to end your turn. Use More cards to browse a large hand.",
    "Toca una carta marcada para jugarla. Toca un as y elige un palo. Ante una penalización, juega una carta del mismo valor o roba para terminar tu turno. Usa Más cartas para recorrer una mano grande.",
    "Touche une carte marquée pour la jouer. Touche un as puis choisis une couleur. En cas de pénalité, joue une carte de même rang ou pioche pour finir ton tour. Utilise Plus de cartes pour parcourir une grande main.",
    "Tippe auf eine markierte Karte, um sie zu spielen. Tippe auf ein Ass und wähle eine Farbe. Lege bei einer Ziehstrafe eine Karte gleichen Rangs oder ziehe und beende den Zug. Mit Mehr Karten blätterst du durch eine große Hand.",
    "Toque numa carta marcada para a jogar. Toque num ás e escolha um naipe. Perante uma penalidade, jogue uma carta do mesmo valor ou compre para encerrar a vez. Use Mais cartas para percorrer uma mão grande.",
    "点按高亮的牌即可打出。点按 A 后选择花色。遇到罚抽时，叠加相同点数的牌，或摸牌并结束回合。手牌较多时，用「更多牌」翻页。",
    "चमकता पत्ता टैप करके खेलें। इक्का टैप करके सूट चुनें। दंड होने पर उसी रैंक का पत्ता खेलें या पत्ते लेकर बारी खत्म करें। बड़े हाथ में बाकी पत्ते देखने के लिए और पत्ते चुनें।",
    "اضغط على ورقة مميزة للعبها. اضغط على الآس ثم اختر نوع الورق. عند وجود عقوبة، العب ورقة من الرتبة نفسها أو اسحب لإنهاء دورك. استخدم «أوراق أخرى» لتصفح يد كبيرة.",
)

WHOT_TEXT = {
    "whot_open": ("Lead with any card", "Abre con cualquier carta", "Entamez avec la carte de votre choix",
                  "Spiele eine beliebige Karte aus", "Comece com qualquer carta", "可先出任意一张牌",
                  "किसी भी पत्ते से शुरू करें", "ابدأ بأي ورقة"),
    "whot_select": ("Select {card} to call a shape", "Selecciona {card} para pedir una figura",
                    "Sélectionnez {card} pour annoncer une forme", "Wähle {card}, um eine Form anzusagen",
                    "Selecione {card} para pedir uma forma", "选择 {card} 后指定图形",
                    "आकार चुनने के लिए {card} दबाएँ", "اختر {card} لتحديد شكل"),
    "whot_choose": ("Call a shape for Whot", "Pide una figura para Whot", "Annoncez une forme pour Whot",
                    "Sage eine Form für Whot an", "Peça uma forma para Whot", "为 Whot 指定一个图形",
                    "Whot के लिए आकार चुनें", "حدّد شكلاً لورقة Whot"),
    "whot_stack_pass": ("Play a {rank} or pass", "Juega un {rank} o pasa", "Jouez un {rank} ou passez",
                        "Lege {rank} oder passe", "Jogue um {rank} ou passe", "叠加 {rank} 或跳过",
                        "{rank} खेलें या बारी छोड़ें", "العب {rank} أو مرّر"),
    "whot_again": ("{name} played {card} · plays again", "{name} jugó {card} · repite turno",
                   "{name} a joué {card} · rejoue", "{name} spielte {card} · ist erneut dran",
                   "{name} jogou {card} · joga de novo", "{name} 打出 {card} 并再出一张",
                   "{name} ने {card} खेला · फिर खेलेंगे", "لعب {name} الورقة {card} وسيلعب مجددًا"),
    "whot_skip": ("{name} played {card} · skipped {number}", "{name} jugó {card} · salta {number} turno(s)",
                  "{name} a joué {card} · tours sautés : {number}", "{name} spielte {card} · Aussetzer: {number}",
                  "{name} jogou {card} · pulou {number}", "{name} 打出 {card}，跳过 {number} 位",
                  "{name} ने {card} खेला · {number} बारी छूटीं", "لعب {name} الورقة {card} وتخطى {number}"),
    "whot_market": ("{name} played {card} · market draws: {number}", "{name} jugó {card} · cartas robadas: {number}",
                    "{name} a joué {card} · cartes piochées : {number}", "{name} spielte {card} · gezogene Karten: {number}",
                    "{name} jogou {card} · cartas compradas: {number}", "{name} 打出 {card}，其他人共摸 {number} 张",
                    "{name} ने {card} खेला · दूसरों ने {number} पत्ते लिए", "لعب {name} الورقة {card} وسحب الباقون {number}"),
    "whot_tie": ("Tie", "Empate", "Égalité", "Unentschieden", "Empate", "平局", "बराबरी", "تعادل"),
    "whot_points": ("{number} pts", "{number} ptos.", "{number} pts", "{number} Pkt.",
                    "{number} pts", "{number} 分", "{number} अंक", "{number} نقطة"),
}

WHOT_INSTRUCTIONS = (
    "Tap a highlighted card to play it. Tap Whot (20), then choose a shape. Against a draw penalty, play another card of the same number or draw. Drawing ends your turn. Use More cards to browse a large hand.",
    "Toca una carta resaltada para jugarla. Toca Whot (20) y elige una figura. Ante una penalización, juega otra carta del mismo número o roba. Robar termina tu turno. Usa Más cartas para ver una mano grande.",
    "Touchez une carte marquée pour la jouer. Touchez Whot (20), puis choisissez une forme. En cas de pénalité, jouez une autre carte du même numéro ou piochez. Piocher termine votre tour. Utilisez Plus de cartes pour parcourir une grande main.",
    "Tippe eine markierte Karte an, um sie zu spielen. Tippe auf Whot (20) und wähle eine Form. Bei einer Ziehstrafe spielst du eine Karte derselben Zahl oder ziehst. Ziehen beendet deinen Zug. Mit Mehr Karten blätterst du durch eine große Hand.",
    "Toque numa carta destacada para jogar. Toque em Whot (20) e escolha uma forma. Perante uma penalidade, jogue outra carta com o mesmo número ou compre. Comprar termina a sua vez. Use Mais cartas para ver uma mão grande.",
    "点按高亮的牌即可打出。点按 Whot（20）后选择图形。遇到罚抽时，打出同点数的牌或摸牌。摸牌会结束你的回合。手牌较多时可用「更多牌」翻页。",
    "चमकता पत्ता टैप करके खेलें। Whot (20) टैप करें और आकार चुनें। दंड में उसी अंक का दूसरा पत्ता खेलें या पत्ते लें। पत्ते लेने पर बारी खत्म होती है। बड़े हाथ के लिए और पत्ते चुनें।",
    "اضغط على ورقة مميزة للعبها. اضغط على Whot (20) ثم اختر شكلاً. عند عقوبة السحب العب ورقة أخرى تحمل الرقم نفسه أو اسحب. السحب ينهي دورك. اختر «أوراق أخرى» لتصفّح يد كبيرة.",
)


ONE_CARD_TEXT = {
    "one_select_seven": (
        "Select {card} to choose a suit", "Selecciona {card} para elegir palo",
        "Sélectionne {card} pour choisir la couleur", "Wähle {card}, um die Farbe festzulegen",
        "Selecione {card} para escolher o naipe", "选择 {card} 后指定花色",
        "{card} चुनकर सूट तय करें", "اختر {card} لتحديد نوع الورق"),
    "one_reversed": (
        "{name} played {card} · reversed play", "{name} jugó {card} · sentido invertido",
        "{name} a joué {card} · sens inversé", "{name} spielte {card} · Richtungswechsel",
        "{name} jogou {card} · sentido invertido", "{name} 打出 {card}，出牌方向反转",
        "{name} ने {card} खेला · दिशा उलटी", "لعب {name} الورقة {card} فعكس اتجاه اللعب"),
    "one_attacked": (
        "{name} played {card} · draw penalty {number}", "{name} jugó {card} · penalización de {number}",
        "{name} a joué {card} · pénalité de {number}", "{name} spielte {card} · Ziehstrafe {number}",
        "{name} jogou {card} · penalidade de {number}", "{name} 打出 {card}，累计罚抽 {number} 张",
        "{name} ने {card} खेला · {number} पत्तों का दंड", "لعب {name} الورقة {card} · عقوبة سحب {number}"),
    "one_empty_stock": (
        "No cards left to draw", "No quedan cartas para robar", "Plus de cartes à piocher",
        "Keine Karten zum Ziehen", "Sem cartas para comprar", "牌堆已空",
        "लेने के लिए पत्ते नहीं बचे", "لا توجد أوراق للسحب"),
    "one_pass": ("Pass", "Pasar", "Passer", "Passen", "Passar", "跳过", "बारी छोड़ें", "مرّر"),
}

ONE_CARD_INSTRUCTIONS = (
    "Tap a highlighted card to play it. Tap a 7, then choose a suit. Under attack, stack the same rank or draw to end your turn. Use More cards to browse a large hand.",
    "Toca una carta marcada para jugarla. Toca un 7 y elige un palo. Ante un ataque, juega una carta del mismo valor o roba para terminar tu turno. Usa Más cartas para recorrer una mano grande.",
    "Touche une carte marquée pour la jouer. Touche un 7 puis choisis une couleur. En cas d’attaque, joue une carte de même rang ou pioche pour finir ton tour. Utilise Plus de cartes pour parcourir une grande main.",
    "Tippe auf eine markierte Karte, um sie zu spielen. Wähle bei einer 7 die Farbe. Lege bei einem Angriff eine Karte gleichen Rangs oder ziehe und beende den Zug. Mit Mehr Karten blätterst du durch eine große Hand.",
    "Toque numa carta marcada para a jogar. Toque num 7 e escolha um naipe. Perante um ataque, jogue uma carta do mesmo valor ou compre para encerrar a vez. Use Mais cartas para percorrer uma mão grande.",
    "点按高亮的牌即可打出。点按 7 后选择花色。遇到罚抽时，叠加相同点数的牌，或摸牌并结束回合。手牌较多时，用「更多牌」翻页。",
    "चमकता पत्ता टैप करके खेलें। 7 टैप करके सूट चुनें। हमले पर उसी रैंक का पत्ता खेलें या पत्ते लेकर बारी खत्म करें। बड़े हाथ में बाकी पत्ते देखने के लिए और पत्ते चुनें।",
    "اضغط على ورقة مميزة للعبها. اضغط على 7 ثم اختر نوع الورق. عند التعرّض لهجوم، العب ورقة من الرتبة نفسها أو اسحب لإنهاء دورك. استخدم «أوراق أخرى» لتصفح يد كبيرة.",
)


def capture_helpers(code, kind):
    # Keep the pure selection rules identical to the server without bringing
    # private deck, match state, scoring, or random functions into the client.
    constant = re.search(r"^const VALUE = .*;$", code, re.MULTILINE)[0]
    names = {"rankOf", "findCapture", "partitionOk"}
    if kind == "basra":
        names.update(("isJack", "isSevenDiamonds", "isSweeper", "valueOf", "findSumGroup",
                      "subsetSumExists", "moreCapturable"))
    else:
        names.update(("valuesOf", "minValue", "pointValue", "sumPossible", "partitionWithValue", "findGroup"))
    functions = {}
    pattern = r"^function (\w+)\([^\n]*\) \{(?:[^\n]*\}$|\n.*?^\})"
    for match in re.finditer(pattern, code, re.MULTILINE | re.DOTALL):
        if match[1] in names:
            functions[match[1]] = match[0]
    if functions.keys() != names:
        raise ValueError(f"Missing capture functions for {kind}: {names - functions.keys()}")
    return "\n".join([constant, *functions.values()])


def rebuild(kind, package, source):
    mode, wild = GAMES[kind]
    english = package["declarative_ui"]["strings"]
    if kind == "zwickern":
        # The reducer previews the exact automatic capture using the rule helper.
        capture_source = package["server_code"].split("\nconst diamondSeven", 1)[0]
        package["declarative_ui"]["ui_code"] = (
            f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n"
            + capture_source.rstrip() + "\n\n" + source
        )
        return
    if kind == "basra":
        ui = package["declarative_ui"]
        ui["viewport"] = {"width": 424, "height": 434, "camera_controls": True}
        ui["boards"][0].update(width=424, height=434)
        ui["boards"][1].update(x=9, y=155, width=406, height=133)
        for key in ("red", "dark"):
            ui["piece_types"][key].update(width=50, height=54, font_size=24)
        for key in ("hint", "selected", "highlight"):
            ui["piece_types"][key].update(width=54, height=58)
        ui["ui_code"] = f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + (
            capture_helpers(package["server_code"], kind) + "\n\n" + source
        )
        return
    if kind == "tablanet":
        ui = package["declarative_ui"]
        ui["viewport"] = {"width": 424, "height": 444, "camera_controls": True}
        ui["boards"][0].update(width=424, height=444)
        ui["boards"][1].update(x=9, y=171, width=406, height=128)
        for key in ("red", "dark"):
            ui["piece_types"][key].update(width=50, height=54, font_size=24)
        for key in ("hint", "selected", "highlight"):
            ui["piece_types"][key].update(width=55, height=59)
        ui["ui_code"] = f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + (
            capture_helpers(package["server_code"], kind) + "\n\n" + source
        )
        return
    if kind == "tablanette":
        package["declarative_ui"]["ui_code"] = f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source
        return
    if kind in {"last_card", "one_card", "whot"}:
        rebuild_shedding_table(kind, package, source)
        return
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: entries[i] for key, entries in TEXT.items()})
    height = 563 if mode == "capture" else 552 if kind in PARTITION_GAMES else 491
    settings = {"kind": mode, "wild": wild}
    if kind in PARTITION_GAMES:
        settings.update(partition=True, mandatory=kind == "basra")
        source = capture_helpers(package["server_code"], kind) + "\n\n" + source
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": height},
        "boards": [
            {"id": "table" if kind in PARTITION_GAMES else "main", "kind": "free", "x": 0, "y": 0, "width": 620, "height": height,
             "color": "#243b41", "line_color": "#243b41"},
            {"id": "felt", "kind": "zone", "x": 17, "y": 138, "width": 586,
             "height": 204 if mode == "capture" or kind in PARTITION_GAMES else 128, "color": "#36565a", "line_color": "#867758"},
        ],
        "piece_types": {
            **({
                "hint": {"shape": "rect", "width": 71, "height": 76, "color": "#98c3aa"},
                "selected": {"shape": "rect", "width": 73, "height": 78, "color": "#f1cd80"},
            } if kind in PARTITION_GAMES else {}),
            "red": {"shape": "card", "width": 65, "height": 70, "font_size": 24,
                    "color": "#fff1d6", "text_color": "#963941"},
            "dark": {"shape": "card", "width": 65, "height": 70, "font_size": 24,
                     "color": "#fff1d6", "text_color": "#21333e"},
            "highlight": {"shape": "rect", "width": 73, "height": 78, "color": "#f1cd80"},
        },
        "strings": english,
        "ui_code": f"const TABLE = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def rebuild_shedding_table(kind, package, source):
    ui = package["declarative_ui"]
    texts, instructions = LAST_CARD_TEXT, LAST_CARD_INSTRUCTIONS
    if kind == "one_card":
        texts = {key: translations for key, translations in LAST_CARD_TEXT.items() if key != "last_select_ace"}
        texts.update(ONE_CARD_TEXT)
        instructions = ONE_CARD_INSTRUCTIONS
    if kind == "whot":
        unused = {"last_choose", "last_select_ace", "last_skipped"}
        texts = {key: translations for key, translations in LAST_CARD_TEXT.items() if key not in unused}
        texts.update({key: ONE_CARD_TEXT[key] for key in ("one_empty_stock", "one_pass")})
        texts.update(WHOT_TEXT)
        instructions = WHOT_INSTRUCTIONS
    ui["viewport"] = {"width": 416, "height": 443, "camera_controls": True}
    ui["boards"][0].update(width=416, height=443)
    ui["boards"][1].update(x=12, y=111, width=392, height=144)
    for face in ("red", "dark"):
        ui["piece_types"][face].update(width=82, height=58, font_size=26)
    ui["piece_types"]["highlight"].update(width=90, height=66)
    ui["piece_types"]["selected"] = {"shape": "rect", "width": 90, "height": 66, "color": "#95e8d4"}
    for index, locale in enumerate(LOCALES):
        strings = ui["strings"] if locale == "en" else package["translations"][locale]["client_strings"]
        for key in ("pile_table", "pile_table_prev", "pile_table_next"):
            strings.pop(key, None)
        strings.update({key: translations[index] for key, translations in texts.items()})
        if locale != "en":
            package["translations"][locale]["game_ui_rules"] = instructions[index]
    package["ui_instructions"] = instructions[0]
    ui["ui_code"] = f"const WORDS = {json.dumps(ui['strings'], ensure_ascii=False)};\n\n" + source


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if kind in {"basra", "last_card", "one_card", "tablanet", "tablanette", "whot", "zwickern"}:
            renderer = f"{kind}_ui.js"
        else:
            renderer = "archived_capture_ui.js" if kind in PARTITION_GAMES else "archived_pile_ui.js"
        rebuild(kind, package, (PACKAGES / renderer).read_text(encoding="utf-8"))
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
