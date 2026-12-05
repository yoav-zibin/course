"""Build portable dice tables using the archived roll and legal-choice views."""
import argparse
import json
import re

from build_archived_abstract_games import LOCALES, PACKAGES, piece

GAMES = {
    "barbut", "bau_cua", "beetle", "cho_han", "choboichi", "chuck_a_luck", "cookie_fu", "cosmic_wimpout",
    "crown_and_anchor", "dreidel", "hazard", "keno", "kitsune_bakuchi", "macao", "mexico",
    "pass_the_pigs", "poker_dice", "sic_bo",
}
FACES = {
    "bau_cua": ["🎃", "🦀", "🐟", "🦌", "🐓", "🦐"],
    "dreidel": ["נ", "ג", "ה", "ש"],
    "poker_dice": ["9", "10", "J", "Q", "K", "A"],
    "cosmic_wimpout": [None, "2", "3", "4", "5", None, None, None, None, "10"],
}
SPIN = ("Spin", "Girar", "Tourner", "Drehen", "Girar", "转动", "घुमाएँ", "أدر")
COPY = {
    "dice_add": ("Add one point to {face}", "Añadir un punto a {face}", "Ajouter un point à {face}", "Einen Punkt auf {face} setzen", "Adicionar um ponto a {face}", "为 {face} 加一点", "{face} पर एक अंक बढ़ाएँ", "أضف نقطة إلى {face}"),
    "dice_remove": ("Remove one point from {face}", "Quitar un punto de {face}", "Retirer un point de {face}", "Einen Punkt von {face} abziehen", "Retirar um ponto de {face}", "从 {face} 减一点", "{face} से एक अंक हटाएँ", "أزل نقطة من {face}"),
    "dice_confirm": ("Play these stakes", "Jugar estas apuestas", "Jouer ces mises", "Diese Einsätze spielen", "Jogar estas apostas", "确认这些点数", "इन दाँवों से खेलें", "العب بهذه الرهانات"),
}



CROWN_COPY = {
    "crown": ("Crown", "Corona", "Couronne", "Krone", "Coroa", "王冠", "मुकुट", "تاج"),
    "anchor": ("Anchor", "Ancla", "Ancre", "Anker", "Âncora", "船锚", "लंगर", "مرساة"),
    "heart": ("Heart", "Corazón", "Cœur", "Herz", "Coração", "红桃", "पान", "قلوب"),
    "diamond": ("Diamond", "Diamante", "Carreau", "Karo", "Ouros", "方块", "ईंट", "ماس"),
    "club": ("Club", "Trébol", "Trèfle", "Kreuz", "Paus", "梅花", "चिड़ी", "نوادٍ"),
    "spade": ("Spade", "Pica", "Pique", "Pik", "Espadas", "黑桃", "हुकुम", "بستوني"),
    "seat_name": ("Player {n}", "Jugador {n}", "Joueur {n}", "Spieler {n}", "Jogador {n}", "玩家 {n}", "खिलाड़ी {n}", "اللاعب {n}"),
    "seat_turn": ("{name}’s turn", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug", "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "round_progress": ("Round {n} of 8", "Ronda {n} de 8", "Manche {n} sur 8", "Runde {n} von 8", "Rodada {n} de 8", "第 {n} / 8 轮", "राउंड {n} / 8", "الجولة {n} من 8"),
    "match_ended": ("Match ended", "Partida terminada", "Partie terminée", "Partie beendet", "Partida encerrada", "对局已结束", "मैच समाप्त", "انتهت المباراة"),
    "first_roll": ("No rolls yet.", "Aún no se han tirado los dados.", "Aucun lancer pour le moment.", "Noch kein Wurf.", "Ainda não houve lançamentos.", "尚未掷骰。", "अभी पासे नहीं फेंके गए।", "لم يُرمَ النرد بعد."),
    "roll_summary": ("{name} bet {n} on {face}", "{name} apostó {n} a {face}", "{name} a misé {n} sur {face}", "{name} setzte {n} auf {face}", "{name} apostou {n} em {face}", "{name} 在{face}上押了 {n} 分", "{name} ने {face} पर {n} लगाए", "راهن {name} بـ {n} على {face}"),
    "roll_change": ("Matches: {matches}   ·   Points: {net}", "Aciertos: {matches}   ·   Puntos: {net}", "Correspondances : {matches}   ·   Points : {net}", "Treffer: {matches}   ·   Punkte: {net}", "Acertos: {matches}   ·   Pontos: {net}", "命中：{matches}   ·   分数：{net}", "मेल: {matches}   ·   अंक: {net}", "التطابقات: {matches}   ·   النقاط: {net}"),
    "choose_stake": ("Choose a stake in points", "Elige cuántos puntos apostar", "Choisissez une mise en points", "Einsatz in Punkten wählen", "Escolha uma aposta em pontos", "选择下注分数", "दाँव के अंक चुनें", "اختر قيمة الرهان بالنقاط"),
    "stake_amount": ("Stake {n}", "Apuesta de {n}", "Mise de {n}", "Einsatz {n}", "Aposta de {n}", "下注 {n} 分", "दाँव {n}", "رهان {n}"),
    "selected_stake": ("Stake {n} selected", "Apuesta de {n} seleccionada", "Mise de {n} sélectionnée", "Einsatz {n} gewählt", "Aposta de {n} selecionada", "已选择下注 {n} 分", "दाँव {n} चुना गया", "تم اختيار رهان {n}"),
    "choose_symbol": ("Pick a symbol to roll", "Elige un símbolo para tirar los dados", "Choisissez un symbole pour lancer les dés", "Symbol zum Würfeln wählen", "Escolha um símbolo para rolar os dados", "选一个符号来掷骰子", "पासे फेंकने के लिए एक चिह्न चुनें", "اختر رمزًا لرمي النرد"),
}


def rebuild_crown_and_anchor(package):
    spec = package["declarative_ui"]
    for index, locale in enumerate(LOCALES):
        strings = spec["strings"] if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: variants[index] for key, variants in CROWN_COPY.items()})

    spec["viewport"] = {"width": 480, "height": 518}
    spec["boards"] = [
        {"id": "table", "kind": "free", "x": 0, "y": 0, **spec["viewport"],
         "color": "#253040", "line_color": "#253040"},
        {"id": "tray", "kind": "zone", "x": 12, "y": 114, "width": 456, "height": 140,
         "color": "#344953", "line_color": "#a49776"},
    ]
    spec["piece_types"] = {
        "die": piece("rect", 62, "#f3e4c7", "#283540"),
        "matching_die": piece("rect", 62, "#edc978", "#283540"),
        "stake": dict(piece("rect", 136, "#455b68", "#f9f1e4"), height=48, font_size=23,
                      border_color="#b2c5c8"),
        "chosen_stake": dict(piece("rect", 136, "#edc978", "#283540"), height=48, font_size=23),
        "symbol": dict(piece("rect", 136, "#455b68", "#f9f1e4"), height=56, font_size=20,
                       border_color="#b2c5c8"),
    }
    source = (PACKAGES / "crown_and_anchor_ui.js").read_text(encoding="utf-8")
    spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False, sort_keys=True)};\n\n" + source


def rebuild_chuck_a_luck(package):
    spec = package["declarative_ui"]
    copy = {key: CROWN_COPY[key] for key in (
        "seat_name", "seat_turn", "round_progress", "match_ended", "first_roll",
        "roll_summary", "roll_change", "choose_stake", "stake_amount", "selected_stake",
    )}
    copy.update({
        "choose_number": ("Pick a number to roll", "Elige un número para tirar", "Choisissez un numéro pour lancer", "Zahl wählen und würfeln", "Escolha um número para rolar", "选一个数字来掷骰子", "पासे फेंकने के लिए संख्या चुनें", "اختر رقمًا لرمي النرد"),
        "roll_bet": ("Roll for {face} with stake {n}", "Tirar al {face} con apuesta de {n}", "Lancer pour le {face} avec une mise de {n}", "Auf {face} würfeln, Einsatz {n}", "Rolar para {face} com aposta de {n}", "押 {n} 分选 {face} 并掷骰子", "{n} अंक लगाकर {face} के लिए पासे फेंकें", "ارمِ النرد للرقم {face} برهان {n}"),
        "matching_face": ("Matching die: {n}", "Dado coincidente: {n}", "Dé correspondant : {n}", "Treffer: {n}", "Dado correspondente: {n}", "命中的骰子：{n}", "मेल खाने वाला पासा: {n}", "نرد مطابق: {n}"),
    })
    keep = (
        "title", "waiting", "your_turn", "winner", "draw", "score", "replay",
        "server_illegal", "roll_heading", "number",
    )
    for index, locale in enumerate(LOCALES):
        entry = spec if locale == "en" else package["translations"][locale]
        field = "strings" if locale == "en" else "client_strings"
        entry[field] = {key: entry[field][key] for key in keep}
        entry[field].update({key: variants[index] for key, variants in copy.items()})

    spec["viewport"] = {"width": 480, "height": 520}
    spec["boards"] = [
        {"id": "table", "kind": "free", "x": 0, "y": 0, **spec["viewport"],
         "color": "#253040", "line_color": "#253040"},
        {"id": "tray", "kind": "zone", "x": 12, "y": 136, "width": 456, "height": 132,
         "color": "#344953", "line_color": "#a49776"},
    ]
    spec["piece_types"] = {
        "die": piece("rect", 60, "#f3e4c7", "#283540"),
        "matching_die": piece("rect", 60, "#edc978", "#283540"),
        "choice": dict(piece("rect", 128, "#455b68", "#f9f1e4"), height=52, font_size=28,
                       border_color="#b2c5c8"),
        "selected_stake": dict(piece("rect", 128, "#edc978", "#283540"), height=52, font_size=28),
    }
    source = (PACKAGES / "chuck_a_luck_ui.js").read_text(encoding="utf-8")
    spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False, sort_keys=True)};\n\n" + source


KITSUNE_COPY = {
    "points": ("{n} pts", "{n} pts", "{n} pts", "{n} Pkt.", "{n} pts", "{n} 分", "{n} अंक", "{n} نقطة"),
    "last_wager": ("{name} · stake {n}", "{name} · apuesta de {n}", "{name} · mise de {n}", "{name} · Einsatz {n}", "{name} · aposta de {n}", "{name} · 押注 {n} 分", "{name} · {n} का दाँव", "{name} · رهان {n}"),
    "triple_result": ("Triple · {net} pts", "Trío · {net} pts", "Brelan · {net} pts", "Drilling · {net} Pkt.", "Trinca · {net} pts", "三骰同点 · {net} 分", "तीनों समान · {net} अंक", "ثلاثة متطابقة · {net} نقطة"),
    "miss_result": ("No triple · {net} pts", "Sin trío · {net} pts", "Pas de brelan · {net} pts", "Kein Drilling · {net} Pkt.", "Sem trinca · {net} pts", "三骰不同点 · {net} 分", "तीनों समान नहीं · {net} अंक", "لا تطابق ثلاثي · {net} نقطة"),
    "payout": ("Triple: +3× stake · Miss: lose stake", "Trío: +3× apuesta · Si fallas, la pierdes", "Brelan : +3× mise · Sinon, mise perdue", "Drilling: +3× Einsatz · Sonst Einsatz weg", "Trinca: +3× aposta · Senão, perde a aposta", "三骰同点：净赚 3 倍押注 · 否则输掉押注", "तीनों समान: दाँव का +3 गुना · वरना दाँव हारे", "ثلاثة متطابقة: +3 أضعاف الرهان · وإلا تخسره"),
    "roll_prompt": ("Choose a stake to roll", "Elige una apuesta para tirar", "Choisissez une mise pour lancer", "Einsatz wählen und würfeln", "Escolha a aposta para rolar", "选择押注分数并掷骰", "पासे फेंकने के लिए दाँव चुनें", "اختر رهانًا لرمي النرد"),
    "roll_wager": ("Roll · {n}", "Tirar · {n}", "Lancer · {n}", "Wurf · {n}", "Rolar · {n}", "掷骰 · {n}", "फेंकें · {n}", "ارمِ · {n}"),
    "roll_wager_accessible": ("Stake {n} points and roll", "Apostar {n} puntos y tirar", "Miser {n} points et lancer", "{n} Punkte setzen und würfeln", "Apostar {n} pontos e rolar", "押注 {n} 分并掷骰", "{n} अंक दाँव पर लगाकर पासे फेंकें", "راهن بـ {n} نقطة وارمِ النرد"),
    "die_face": ("Die {n}: {value}", "Dado {n}: {value}", "Dé {n} : {value}", "Würfel {n}: {value}", "Dado {n}: {value}", "骰子 {n}：{value}", "पासा {n}: {value}", "النرد {n}: {value}"),
    "unrolled": ("Die {n} is unrolled", "Dado {n} sin tirar", "Dé {n} non lancé", "Würfel {n} noch nicht geworfen", "Dado {n} ainda não lançado", "骰子 {n} 尚未掷出", "पासा {n} अभी नहीं फेंका गया", "النرد {n} لم يُرمَ بعد"),
}

KITSUNE_INSTRUCTIONS = (
    "On your turn, tap a 1-, 2- or 3-point roll. The table shows the three dice and the change to your score. A triple earns three times your stake in net points. Any other roll loses the stake.",
    "En tu turno, elige una tirada de 1, 2 o 3 puntos. La mesa muestra los tres dados y el cambio en tu puntuación. Un trío gana el triple de la apuesta en puntos netos. Cualquier otra tirada pierde la apuesta.",
    "À votre tour, choisissez un lancer à 1, 2 ou 3 points. La table affiche les trois dés et la variation de votre score. Un brelan rapporte trois fois la mise en points nets. Sinon, la mise est perdue.",
    "Wähle in deinem Zug einen Wurf mit 1, 2 oder 3 Punkten Einsatz. Der Tisch zeigt die drei Würfel und die Änderung deines Punktestands. Ein Drilling bringt netto das Dreifache des Einsatzes. Sonst verlierst du den Einsatz.",
    "Na sua vez, escolha uma rolagem de 1, 2 ou 3 pontos. A mesa mostra os três dados e a mudança na sua pontuação. Uma trinca dá três vezes a aposta em pontos líquidos. Qualquer outro resultado perde a aposta.",
    "轮到你时，点击押注 1、2 或 3 分的掷骰按钮。桌面会显示三颗骰子和分数变化。三骰同点时净赚押注分数的三倍，否则输掉押注分数。",
    "अपनी बारी पर 1, 2 या 3 अंक वाला रोल चुनें। मेज़ पर तीनों पासे और आपके स्कोर में बदलाव दिखेगा। तीनों समान होने पर दाँव के तीन गुना अंक मिलते हैं। किसी और नतीजे पर दाँव हार जाते हैं।",
    "في دورك، اختر رمية برهان من نقطة أو نقطتين أو ثلاث نقاط. تعرض الطاولة النردات الثلاثة وتغيّر نتيجتك. تطابق النردات الثلاثة يمنحك صافي ثلاثة أضعاف الرهان. في أي رمية أخرى تخسر رهانك.",
)


def rebuild_kitsune_bakuchi(package):
    spec = package["declarative_ui"]
    copy = {key: CROWN_COPY[key] for key in (
        "seat_name", "seat_turn", "round_progress", "match_ended", "first_roll",
    )}
    copy.update(KITSUNE_COPY)
    keep = ("title", "waiting", "winner", "draw", "replay", "server_illegal")
    package["ui_instructions"] = KITSUNE_INSTRUCTIONS[0]
    for index, locale in enumerate(LOCALES):
        entry = spec if locale == "en" else package["translations"][locale]
        field = "strings" if locale == "en" else "client_strings"
        entry[field] = {key: entry[field][key] for key in keep}
        entry[field].update({key: variants[index] for key, variants in copy.items()})
        if locale != "en":
            entry["game_ui_rules"] = KITSUNE_INSTRUCTIONS[index]

    spec["viewport"] = {"width": 360, "height": 424}
    spec["boards"] = [
        {"id": "table", "kind": "free", "x": 0, "y": 0, **spec["viewport"],
         "color": "#292637", "line_color": "#292637"},
        {"id": "scores_left", "kind": "zone", "x": 12, "y": 71, "width": 164, "height": 67,
         "color": "#3d374d", "line_color": "#665775"},
        {"id": "scores_right", "kind": "zone", "x": 184, "y": 71, "width": 164, "height": 67,
         "color": "#3d374d", "line_color": "#665775"},
        {"id": "tray", "kind": "zone", "x": 12, "y": 148, "width": 336, "height": 137,
         "color": "#403549", "line_color": "#a28368"},
    ]
    spec["piece_types"] = {
        "die": dict(piece("rect", 58, "#fff2da", "#32283c"), font_size=46),
        "triple_die": dict(piece("rect", 58, "#f4cf83", "#32283c"), font_size=46),
        "unrolled_die": piece("rect", 58, "#51445d", "#dfd1e6"),
        "wager": dict(piece("rect", 104, "#f4cf83", "#32283c"), height=56, font_size=19,
                      border_color="#fff2da"),
    }
    source = (PACKAGES / "kitsune_bakuchi_ui.js").read_text(encoding="utf-8")
    spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False, sort_keys=True)};\n\n" + source


MACAO_COPY = {
    "macao_pending": ("Waiting", "En espera", "En attente", "Wartet", "Aguardando", "等待中", "प्रतीक्षा", "ينتظر"),
    "macao_total": ("Total: {n}", "Total: {n}", "Total : {n}", "Summe: {n}", "Total: {n}", "总点数：{n}", "योग: {n}", "المجموع: {n}"),
    "macao_kept": ("Kept {n}", "Guardó {n}", "{n} gardés", "{n} behalten", "Guardou {n}", "已保留 {n} 点", "{n} रखे", "احتفظ بـ {n}"),
    "macao_busted": ("Busted · 0", "Se pasó · 0", "Dépassé · 0", "Über 9 · 0", "Estourou · 0", "超出 · 0", "9 से ऊपर · 0", "تجاوز ٩ · ٠"),
    "macao_bust_result": ("Over 9 · scores 0", "Pasó de 9 · puntúa 0", "Plus de 9 · score de 0", "Über 9 · 0 Punkte", "Passou de 9 · marca 0", "超过 9 · 得 0 分", "9 से ऊपर · स्कोर 0", "تجاوز ٩ · النتيجة ٠"),
    "macao_exact": ("Exactly 9 · turn ends", "9 exactos · fin del turno", "9 pile · fin du tour", "Genau 9 · Zug endet", "9 exatos · fim da vez", "正好 9 · 回合结束", "ठीक 9 · बारी समाप्त", "٩ بالضبط · انتهى الدور"),
    "macao_last_roll": ("Last roll", "Última tirada", "Dernier lancer", "Letzter Wurf", "Última rolagem", "上次掷骰", "पिछला रोल", "آخر رمية"),
    "macao_face": ("Rolled {n}", "Sacó {n}", "A lancé {n}", "{n} gewürfelt", "Tirou {n}", "掷出 {n}", "{n} आया", "رمى {n}"),
    "macao_no_roll": ("No rolls yet", "Sin tiradas aún", "Aucun lancer", "Noch kein Wurf", "Sem rolagens", "尚未掷骰", "अभी कोई रोल नहीं", "لا رميات بعد"),
    "macao_goal": ("Aim for 9 without going over", "Acércate a 9 sin pasarte", "Approchez 9 sans le dépasser", "Nah an 9, ohne sie zu übertreffen", "Chegue perto de 9 sem passar", "尽量接近 9，但不要超过", "9 के करीब पहुँचें, उससे ऊपर नहीं", "اقترب من ٩ دون تجاوزها"),
    "macao_keep": ("Keep {n} and end turn", "Guardar {n} y terminar turno", "Garder {n} et finir le tour", "{n} behalten und Zug beenden", "Guardar {n} e encerrar a vez", "保留 {n} 点并结束回合", "{n} रखें और बारी समाप्त करें", "احتفظ بـ {n} وأنهِ الدور"),
}


def rebuild_macao(package):
    spec = package["declarative_ui"]
    copy = {key: CROWN_COPY[key] for key in ("seat_name", "seat_turn", "match_ended")}
    copy.update(MACAO_COPY)
    keep = ("title", "waiting", "your_turn", "winner", "draw", "roll", "server_illegal")
    for index, locale in enumerate(LOCALES):
        entry = spec if locale == "en" else package["translations"][locale]
        field = "strings" if locale == "en" else "client_strings"
        entry[field] = {key: entry[field][key] for key in keep}
        entry[field].update({key: variants[index] for key, variants in copy.items()})

    spec["viewport"] = {"width": 360, "height": 278}
    spec["boards"] = [
        {"id": "table", "kind": "free", "x": 0, "y": 0, **spec["viewport"],
         "color": "#163b35", "line_color": "#163b35"},
        {"id": "score_first", "kind": "zone", "x": 12, "y": 57, "width": 336, "height": 36,
         "color": "#235047", "line_color": "#65877f"},
        {"id": "score_second", "kind": "zone", "x": 12, "y": 97, "width": 336, "height": 36,
         "color": "#235047", "line_color": "#65877f"},
        {"id": "tray", "kind": "zone", "x": 12, "y": 143, "width": 336, "height": 92,
         "color": "#20463e", "line_color": "#65877f"},
    ]
    spec["piece_types"] = {"die": piece("dice", 58, "#fff1d4", "#163b35")}
    source = (PACKAGES / "macao_ui.js").read_text(encoding="utf-8")
    spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False, sort_keys=True)};\n\n" + source


def rebuild(kind, package, source):
    height = 601 if kind == "keno" else 503 if kind in {"beetle", "bau_cua"} else 440
    background, panel = (
        ("#253040", "#344953") if kind != "dreidel" else ("#302c4a", "#504569")
    )
    settings = {"kind": kind, "height": height, "faces": FACES.get(kind)}
    selector = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = dict(selector if locale == "en" else package["translations"][locale]["client_strings"])
        if kind == "bau_cua":
            strings.update({key: versions[i] for key, versions in COPY.items()})
        if kind == "dreidel":
            strings["dice_spin"] = SPIN[i]
        if locale == "en":
            english = strings
        else:
            package["translations"][locale]["client_strings"] = strings
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": height},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 620, "height": height,
             "color": background, "line_color": background},
            {"id": "tray", "kind": "zone", "x": 20, "y": 181, "width": 580,
             "height": 363 if kind == "keno" else 108, "color": panel, "line_color": "#83775e"},
        ],
        "piece_types": {
            "die": piece("rect", 76, "#f3e4c7", "#283540"),
            "picked": piece("rect", 76, "#edc978", "#283540"),
            "number": piece("rect", 40, "#617680", "#f5eddc"),
            "drawn_number": piece("rect", 40, "#a6d0c2", "#253540"),
            "selected_number": piece("rect", 40, "#f0cf79", "#382f36"),
            "body": piece("circle", 86, "#86c7b1"),
            "head": piece("circle", 44, "#eed59f"),
            "wing": piece("circle", 40, "#c6b8e8"),
            "eye": piece("circle", 9, "#282f3c"),
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings, ensure_ascii=False)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 250, "turn_pause_ms": 0},
    }


def rebuild_poker_dice(package):
    spec = package["declarative_ui"]
    spec["viewport"] = {"width": 450, "height": 396}
    spec["boards"] = [{
        "id": "table", "kind": "free", "x": 0, "y": 0, **spec["viewport"],
        "color": "#253040", "line_color": "#253040",
    }]
    spec["piece_types"] = {
        "die": piece("rect", 67, "#f3e4c7", "#283540"),
        "picked": dict(piece("rect", 67, "#f6d17c", "#283540"), border_color="#fff6df"),
        "empty": piece("rect", 67, "#344953", "#a9bdc2"),
        "small_die": piece("rect", 36, "#d5ded9", "#242f39"),
    }
    # The live hand label uses the same rank encoding as the authoritative rules.
    (ranker,) = re.findall(r"^function pokerValue\(d\)\{.*\}$", package["server_code"], re.MULTILINE)
    words = json.dumps(spec["strings"], ensure_ascii=False)
    source = (PACKAGES / "poker_dice_ui.js").read_text(encoding="utf-8")
    spec["ui_code"] = f"const WORDS = {words};\n{ranker}\n\n{source}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=sorted(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_dice_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        if kind == "crown_and_anchor":
            rebuild_crown_and_anchor(package)
        elif kind == "chuck_a_luck":
            rebuild_chuck_a_luck(package)
        elif kind == "kitsune_bakuchi":
            rebuild_kitsune_bakuchi(package)
        elif kind == "macao":
            rebuild_macao(package)
        elif kind == "poker_dice":
            rebuild_poker_dice(package)
        elif kind == "cookie_fu":
            package["declarative_ui"]["ui_code"] = (PACKAGES / "cookie_fu_ui.js").read_text(encoding="utf-8")
        elif kind == "hazard":
            spec = package["declarative_ui"]
            words = json.dumps(spec["strings"], ensure_ascii=False, sort_keys=True)
            source_ui = (PACKAGES / "hazard_ui.js").read_text(encoding="utf-8")
            spec["ui_code"] = f"const WORDS = {words};\n\n" + source_ui
        else:
            rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
