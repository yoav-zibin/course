"""Build portable dice tables using the archived roll and legal-choice views."""
import argparse
import json
import re

from build_archived_abstract_games import LOCALES, PACKAGES, piece
from reviewed_walkthrough import walkthrough_strings

GAMES = {
    "barbut", "bau_cua", "beetle", "cho_han", "choboichi", "chuck_a_luck", "cookie_fu", "cosmic_wimpout",
    "crown_and_anchor", "dreidel", "hazard", "keno", "kitsune_bakuchi", "macao", "mexico",
    "pass_the_pigs", "poker_dice", "sic_bo",
}
FACES = {
    "bau_cua": ["🎃", "🦀", "🐟", "🦌", "🐓", "🦐"],
    "poker_dice": ["9", "10", "J", "Q", "K", "A"],
}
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


def rebuild_choboichi(package):
    spec = package["declarative_ui"]
    copy = {key: CROWN_COPY[key] for key in (
        "seat_name", "seat_turn", "round_progress", "match_ended", "first_roll",
        "choose_stake", "stake_amount", "selected_stake",
    )}
    copy["points"] = KITSUNE_COPY["points"]
    localized = json.loads((PACKAGES / "locales/choboichi.json").read_text(encoding="utf-8"))
    instructions = localized.pop("instructions")
    copy.update(localized)
    keep = ("waiting", "winner", "draw", "replay", "server_illegal", "number")
    for index, locale in enumerate(LOCALES):
        entry = spec if locale == "en" else package["translations"][locale]
        field = "strings" if locale == "en" else "client_strings"
        entry[field] = {key: entry[field][key] for key in keep}
        entry[field].update({key: variants[index] for key, variants in copy.items()})
        if locale != "en":
            entry["game_ui_rules"] = instructions[index]
    package["ui_instructions"] = instructions[0]
    spec["viewport"] = {"width": 448, "height": 575}
    spec["boards"] = [
        {"id": "table", "kind": "free", "x": 0, "y": 0, **spec["viewport"],
         "color": "#24343c", "line_color": "#24343c"},
        {"id": "tray", "kind": "zone", "x": 16, "y": 161, "width": 416, "height": 108,
         "color": "#304952", "line_color": "#9babac"},
    ]
    spec["piece_types"] = {
        "die": piece("dice", 76, "#fff0cc", "#24343c"),
        "option": dict(piece("rect", 126, "#364e57", "#fff5df"), height=48, font_size=27,
                       border_color="#a5c2c5"),
        "selected": dict(piece("rect", 126, "#ffda89", "#24343c"), height=48, font_size=27),
        "confirm": dict(piece("rect", 416, "#ffda89", "#24343c"), height=58, font_size=25),
    }
    source = (PACKAGES / "choboichi_ui.js").read_text(encoding="utf-8")
    spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False, sort_keys=True)};\n\n" + source
    package["server_code"] = (PACKAGES / "choboichi_server.js").read_text(encoding="utf-8")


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


BARBUT_COPY = {
    "rounds_won": ("Rounds: {n}/3", "Rondas: {n}/3", "Manches : {n}/3", "Runden: {n}/3", "Rodadas: {n}/3", "胜局：{n}/3", "जीते राउंड: {n}/3", "جولات الفوز: {n}/3"),
    "no_roll": ("No rolls yet", "Sin tiradas aún", "Aucun lancer", "Noch kein Wurf", "Nenhuma rolagem", "尚未掷骰", "अभी कोई रोल नहीं", "لا رميات بعد"),
    "last_roll": ("Standard roll", "Tirada normal", "Lancer normal", "Normaler Wurf", "Rolagem normal", "普通掷骰", "सामान्य रोल", "رمية عادية"),
    "last_vari": ("Vari roll", "Tirada Vari", "Lancer Vari", "Vari-Wurf", "Rolagem Vari", "Vari 掷骰", "Vari रोल", "رمية Vari"),
    "roller_won": ("Roller wins the round", "Gana quien tiró", "Le lanceur gagne la manche", "Wer würfelt, gewinnt", "Quem rolou vence", "掷骰者赢得本轮", "फेंकने वाला राउंड जीता", "الرامي يفوز بالجولة"),
    "opponent_won": ("Opponent wins the round", "Gana el rival", "L’adversaire gagne", "Gegner gewinnt die Runde", "O rival vence a rodada", "对手赢得本轮", "प्रतिद्वंद्वी राउंड जीता", "الخصم يفوز بالجولة"),
    "dice_pass": ("Dice pass · no point", "Pasan los dados · sin punto", "On passe les dés · aucun point", "Würfel weiter · kein Punkt", "Passe os dados · sem ponto", "换人掷骰 · 无人得分", "पासे आगे · कोई अंक नहीं", "ينتقل النرد · بلا نقطة"),
    "win_pairs": ("Roller wins: {pairs}", "Gana quien tira: {pairs}", "Lanceur gagne : {pairs}", "Wurf gewinnt: {pairs}", "Quem rola vence: {pairs}", "掷骰者赢：{pairs}", "फेंकने वाला जीते: {pairs}", "يفوز الرامي: {pairs}"),
    "lose_pairs": ("Roller loses: {pairs}", "Pierde quien tira: {pairs}", "Lanceur perd : {pairs}", "Wurf verliert: {pairs}", "Quem rola perde: {pairs}", "掷骰者输：{pairs}", "फेंकने वाला हारे: {pairs}", "يخسر الرامي: {pairs}"),
    "vari_hint": ("Vari swaps wins and losses for one roll.", "Vari invierte el resultado de una tirada.", "Vari inverse les gains et pertes d’un lancer.", "Vari kehrt Sieg und Niederlage einmal um.", "Vari inverte o resultado só nesta rolagem.", "Vari 只对本次掷骰反转胜负。", "Vari एक रोल की जीत और हार उलटता है।", "يعكس Vari الفوز والخسارة لرمية واحدة."),
    "vari": ("Roll with Vari", "Tirar con Vari", "Lancer avec Vari", "Mit Vari würfeln", "Rolar com Vari", "使用 Vari 掷骰", "Vari के साथ फेंकें", "ارمِ مع Vari"),
}

BARBUT_INSTRUCTIONS = (
    "On your turn, choose Roll or Roll with Vari. Vari swaps winning and losing pairs for that roll. A neutral roll passes the dice without scoring. A deciding roll gives the round winner one point and the next roll. The first player to win three rounds wins the match.",
    "En tu turno, elige Tirar o Tirar con Vari. Vari intercambia las combinaciones ganadoras y perdedoras en esa tirada. Una tirada neutra pasa los dados sin dar puntos. Quien gana la ronda suma un punto y tira a continuación. Gana la partida quien gane tres rondas primero.",
    "À votre tour, choisissez Lancer ou Lancer avec Vari. Vari inverse les combinaisons gagnantes et perdantes pour ce lancer. Un lancer neutre passe les dés sans donner de point. Le gagnant de la manche marque un point et lance ensuite. Le premier à gagner trois manches remporte la partie.",
    "Wähle in deinem Zug Würfeln oder Mit Vari würfeln. Vari vertauscht die Gewinn- und Verlustkombinationen für diesen Wurf. Bei einem neutralen Wurf wechseln die Würfel ohne Punkt. Wer die Runde gewinnt, erhält einen Punkt und würfelt als Nächstes. Drei gewonnene Runden entscheiden das Spiel.",
    "Na sua vez, escolha Rolar ou Rolar com Vari. Vari troca as combinações vencedoras e perdedoras nessa rolagem. Em uma rolagem neutra, os dados passam sem pontuar. Quem ganha a rodada marca um ponto e rola em seguida. Vence a partida quem ganhar três rodadas primeiro.",
    "轮到你时，选择掷骰或使用 Vari 掷骰。Vari 只对本次掷骰交换取胜和落败的组合。掷出中性组合时，双方均不得分，换对手掷骰。每轮胜者得一分并掷下一次。先赢三轮者获胜。",
    "अपनी बारी पर फेंकें या Vari के साथ फेंकें चुनें। Vari उस रोल में जीत और हार वाले जोड़ों को उलट देता है। तटस्थ रोल पर कोई अंक नहीं मिलता और पासे दूसरे खिलाड़ी को जाते हैं। राउंड जीतने वाले को एक अंक मिलता है और वही अगली बार फेंकता है। पहले तीन राउंड जीतने वाला मैच जीतता है।",
    "في دورك، اختر الرمي أو الرمي مع Vari. يبدّل Vari مجموعات الفوز والخسارة لهذه الرمية فقط. الرمية المحايدة تنقل النرد إلى الخصم بلا نقاط. ينال الفائز بالجولة نقطة ويرمي في الدور التالي. أول من يفوز بثلاث جولات يفوز بالمباراة.",
)


def rebuild_barbut(package):
    spec = package["declarative_ui"]
    copy = {key: CROWN_COPY[key] for key in ("seat_name", "seat_turn", "match_ended")}
    copy.update(BARBUT_COPY, die_face=KITSUNE_COPY["die_face"])
    keep = ("waiting", "your_turn", "winner", "roll", "server_illegal")
    package["ui_instructions"] = BARBUT_INSTRUCTIONS[0]
    for index, locale in enumerate(LOCALES):
        entry = spec if locale == "en" else package["translations"][locale]
        field = "strings" if locale == "en" else "client_strings"
        entry[field] = {key: entry[field][key] for key in keep}
        entry[field].update({key: variants[index] for key, variants in copy.items()})
        if locale != "en":
            entry["game_ui_rules"] = BARBUT_INSTRUCTIONS[index]

    spec["viewport"] = {"width": 360, "height": 294}
    spec["boards"] = [
        {"id": "table", "kind": "free", "x": 0, "y": 0, **spec["viewport"],
         "color": "#163b35", "line_color": "#163b35"},
        {"id": "score_first", "kind": "zone", "x": 12, "y": 48, "width": 336, "height": 33,
         "color": "#235047", "line_color": "#65877f"},
        {"id": "score_second", "kind": "zone", "x": 12, "y": 86, "width": 336, "height": 33,
         "color": "#235047", "line_color": "#65877f"},
        {"id": "tray", "kind": "zone", "x": 12, "y": 126, "width": 336, "height": 82,
         "color": "#20463e", "line_color": "#65877f"},
    ]
    spec["piece_types"] = {"die": piece("dice", 48, "#fff1d4", "#163b35")}
    source = (PACKAGES / "barbut_ui.js").read_text(encoding="utf-8")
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


def rebuild_dreidel(package):
    copy = {key: CROWN_COPY[key] for key in ("seat_name", "seat_turn", "match_ended")}
    copy.update({
        "chips": ("Chips: {n}", "Fichas: {n}", "Jetons : {n}", "Chips: {n}", "Fichas: {n}", "筹码：{n}", "चिप: {n}", "القطع: {n}"),
        "first_spin": ("No spins yet", "Aún sin giros", "Aucun lancer", "Noch kein Dreh", "Nenhum giro", "尚未转动", "अभी तक नहीं घुमाया", "لم يُدَر بعد"),
        "last_spin": ("{name} spun", "{name} giró", "{name} a lancé", "{name} hat gedreht", "{name} girou", "{name} 转动了陀螺", "{name} ने घुमाया", "أدار {name} الدريدل"),
        "spin_dreidel": ("Spin dreidel", "Girar el dreidel", "Lancer la toupie", "Dreidel drehen", "Girar o dreidel", "转动陀螺", "ड्रेडल घुमाएँ", "أدر الدريدل"),
        "nun": ("No change", "Sin cambios", "Rien ne change", "Keine Änderung", "Nada muda", "无变化", "कोई बदलाव नहीं", "لا تغيير"),
        "gimel": ("Take all", "Toma todo", "Tout prendre", "Alles nehmen", "Pegue tudo", "拿走全部", "सब लें", "خذ الكل"),
        "hei": ("Half, round up", "Mitad al alza", "Moitié arrondie ↑", "Hälfte, aufrunden", "Metade, p/ cima", "一半，向上取整", "आधा, ऊपर पूर्णांक", "النصف بالتقريب لأعلى"),
        "shin": ("Add one", "Pon una ficha", "Ajouter un jeton", "Einen einzahlen", "Ponha uma ficha", "放入一枚", "एक डालें", "أضف قطعة"),
        "refill_rule": ("Empty pot? Each player adds one.", "Si se vacía, cada quien pone una.", "Pot vide ? Chacun ajoute un jeton.", "Topf leer? Jeder gibt einen Chip.", "Pote vazio? Cada um põe uma ficha.", "奖池空了？每人放入一枚。", "पात्र खाली हो तो दोनों एक चिप डालें।", "إذا فرغ الوعاء يضيف كل لاعب قطعة."),
        "refilled": ("Pot refilled: each player added one.", "Cada jugador puso una ficha al bote.", "Chacun a remis un jeton au pot.", "Beide haben einen Chip eingezahlt.", "Cada jogador pôs uma ficha no pote.", "每人放入一枚，重新填充奖池。", "दोनों ने पात्र में एक चिप डाली।", "أضاف كل لاعب قطعة إلى الوعاء."),
    })
    spec = package["declarative_ui"]
    keep = ("waiting", "winner", "draw", "pool", "replay", "server_illegal")
    for index, locale in enumerate(LOCALES):
        entry = spec if locale == "en" else package["translations"][locale]
        field = "strings" if locale == "en" else "client_strings"
        entry[field] = {key: entry[field][key] for key in keep}
        entry[field].update({key: variants[index] for key, variants in copy.items()})

    spec["viewport"] = {"width": 360, "height": 315}
    spec["boards"] = [
        {"id": "table", "kind": "free", "x": 0, "y": 0, **spec["viewport"],
         "color": "#282239", "line_color": "#282239"},
        {"id": "seats", "kind": "zone", "x": 12, "y": 48, "width": 336, "height": 72,
         "color": "#3d3151", "line_color": "#695b80"},
        {"id": "tray", "kind": "zone", "x": 12, "y": 126, "width": 336, "height": 87,
         "color": "#49395e", "line_color": "#806f97"},
    ]
    spec["piece_types"] = {"top": dict(piece("rect", 52, "#ffd788", "#332320"), height=48, font_size=30)}
    words = json.dumps(spec["strings"], ensure_ascii=False, sort_keys=True)
    source = (PACKAGES / "dreidel_ui.js").read_text(encoding="utf-8")
    spec["ui_code"] = f"const WORDS = {words};\n\n" + source


def rebuild(kind, package, source):
    height = 601 if kind == "keno" else 503 if kind in {"beetle", "bau_cua"} else 440
    background, panel = "#253040", "#344953"
    settings = {"kind": kind, "height": height, "faces": FACES.get(kind)}
    selector = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = dict(selector if locale == "en" else package["translations"][locale]["client_strings"])
        if kind == "bau_cua":
            strings.update({key: versions[i] for key, versions in COPY.items()})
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


def rebuild_bau_cua(package):
    spec = package["declarative_ui"]
    copy = {key: CROWN_COPY[key] for key in (
        "seat_name", "seat_turn", "round_progress", "match_ended", "first_roll",
    )}
    copy.update({key: COPY[key] for key in ("dice_add", "dice_remove")})
    copy.update({
        "gourd": ("Gourd", "Calabaza", "Calebasse", "Kürbis", "Cabaça", "葫芦", "लौकी", "قرع"),
        "crab": ("Crab", "Cangrejo", "Crabe", "Krabbe", "Caranguejo", "螃蟹", "केकड़ा", "سلطعون"),
        "fish": ("Fish", "Pez", "Poisson", "Fisch", "Peixe", "鱼", "मछली", "سمكة"),
        "deer": ("Deer", "Ciervo", "Cerf", "Hirsch", "Cervo", "鹿", "हिरण", "غزال"),
        "rooster": ("Rooster", "Gallo", "Coq", "Hahn", "Galo", "公鸡", "मुर्गा", "ديك"),
        "prawn": ("Prawn", "Gamba", "Crevette", "Garnele", "Camarão", "虾", "झींगा", "روبيان"),
        "last_result": ("{name} rolled · {net} pts", "{name} tiró · {net} pts", "{name} a lancé · {net} pts", "{name} würfelte · {net} Pkt.", "{name} rolou · {net} pts", "{name} 掷骰 · {net} 分", "{name} ने फेंका · {net} अंक", "رمى {name} · {net} نقطة"),
        "edit_hint": ("Use + and − to set your stakes.", "Usa + y − para ajustar tus apuestas.", "Ajustez vos mises avec + et −.", "Setze deine Punkte mit + und −.", "Use + e − para ajustar as apostas.", "用 + 和 − 调整下注。", "+ और − से दाँव तय करें।", "استخدم + و− لضبط الرهان."),
        "draft_total": ("Stake: {n}/6 · Max 3 per symbol", "Apuesta: {n}/6 · Máx. 3 por símbolo", "Mise : {n}/6 · 3 max. par symbole", "Einsatz: {n}/6 · Max. 3 je Symbol", "Aposta: {n}/6 · Máx. 3 por símbolo", "下注：{n}/6 · 每个图案最多 3 分", "दाँव: {n}/6 · हर चिह्न पर अधिकतम 3", "الرهان: {n}/6 · ٣ لكل رمز كحد أقصى"),
        "roll_stakes": ("Roll three dice", "Tirar tres dados", "Lancer les trois dés", "Drei Würfel werfen", "Rolar três dados", "掷三颗骰子", "तीन पासे फेंकें", "ارمِ ثلاثة أحجار نرد"),
    })
    instructions = (
        "Use + and − to allocate 1–6 virtual points across the six symbols, with at most 3 on any symbol. "
        "Select Roll three dice to play your stakes. Each appearance of a staked symbol earns its stake in points. "
        "If it never appears, you lose its stake. The roll shows who played and each staked symbol’s point change. "
        "Both players start at 20 points. After eight turns each, the higher score wins and equal scores draw.",
        "Usa + y − para repartir entre 1 y 6 puntos virtuales entre los seis símbolos, con un máximo de 3 por símbolo. Pulsa Tirar tres dados para jugar. Cada aparición de un símbolo apostado suma los puntos apostados. Si no aparece, pierdes esos puntos. La tirada muestra quién jugó y el cambio de puntos de cada símbolo apostado. Ambos jugadores empiezan con 20 puntos. Tras ocho turnos por persona, gana la puntuación más alta y las puntuaciones iguales empatan.",
        "Utilisez + et − pour répartir 1 à 6 points virtuels entre les six symboles, avec 3 au maximum par symbole. Choisissez Lancer les trois dés pour jouer vos mises. Chaque apparition d’un symbole misé rapporte sa mise en points. S’il n’apparaît pas, vous perdez sa mise. Le résultat indique qui a joué et la variation de points pour chaque symbole misé. Chaque joueur part de 20 points. Après huit tours chacun, le meilleur score gagne et les scores identiques font match nul.",
        "Verteile mit + und − insgesamt 1 bis 6 virtuelle Punkte auf die sechs Symbole, höchstens 3 pro Symbol. Wähle Drei Würfel werfen, um den Einsatz zu spielen. Jedes Auftreten eines gewählten Symbols bringt dessen Einsatz als Punkte. Erscheint es nie, verlierst du den Einsatz. Das Ergebnis zeigt, wer gespielt hat und wie sich die Punkte je gesetztem Symbol ändern. Beide beginnen mit 20 Punkten. Nach je acht Zügen gewinnt die höhere Punktzahl. Gleiche Punktzahlen bedeuten Unentschieden.",
        "Use + e − para distribuir de 1 a 6 pontos virtuais pelos seis símbolos, com até 3 por símbolo. Selecione Rolar três dados para jogar. Cada vez que um símbolo apostado aparece, você ganha os pontos nele apostados. Se não aparecer, você perde esses pontos. O resultado mostra quem jogou e a variação de pontos de cada símbolo apostado. Ambos começam com 20 pontos. Após oito turnos por pessoa, vence a maior pontuação. Pontuações iguais empatam.",
        "用 + 和 − 在六个图案上分配 1 到 6 个虚拟积分，每个图案最多下注 3 分。选择“掷三颗骰子”来确认下注。下注的图案每出现一次，就赢得该图案的下注分数。如果一次都没出现，就扣除该图案的下注分数。结果会显示投掷者及每个下注图案的分数变化。双方各从 20 分开始。每人完成八个回合后，得分较高者获胜，同分则打平。",
        "+ और − से छह चिह्नों पर कुल 1 से 6 आभासी अंक लगाएँ। एक चिह्न पर अधिकतम 3 अंक लगा सकते हैं। दाँव खेलने के लिए तीन पासे फेंकें चुनें। जिस चिह्न पर दाँव लगा है, वह जितनी बार आए उतनी बार उसके दाँव के अंक मिलते हैं। अगर वह एक बार भी न आए तो दाँव के अंक कटते हैं। नतीजे में खेलने वाले का नाम और हर चुने हुए चिह्न पर अंकों का बदलाव दिखता है। दोनों खिलाड़ी 20 अंकों से शुरू करते हैं। दोनों की आठ-आठ बारियों के बाद अधिक अंक वाला जीतता है। बराबर अंक होने पर मुकाबला ड्रॉ होता है।",
        "استخدم + و− لتوزيع ١ إلى ٦ نقاط افتراضية على الرموز الستة، بحد أقصى ٣ نقاط لكل رمز. اختر ارمِ ثلاثة أحجار نرد لتثبيت الرهان. في كل مرة يظهر فيها رمز راهنت عليه، تكسب مقدار رهانه من النقاط. وإذا لم يظهر، تخسر نقاط رهانه. تعرض النتيجة اسم اللاعب وتغيّر نقاط كل رمز راهن عليه. يبدأ اللاعبان برصيد ٢٠ نقطة لكل منهما. بعد ثمانية أدوار لكل لاعب يفوز صاحب الرصيد الأعلى، وتتعادل النتيجة إذا تساوى الرصيدان.",
    )
    rules = (
        "Stake 1–6 virtual points per turn across gourd, crab, fish, deer, rooster and prawn, with at most 3 on any symbol. Roll three dice. For each staked symbol, gain its stake once per matching die or lose its stake if there are no matches. Each player starts at 20 points and takes eight turns. The higher final score wins. Equal scores draw and split any match pot.",
        "Apuesta de 1 a 6 puntos virtuales por turno entre calabaza, cangrejo, pez, ciervo, gallo y camarón, con un máximo de 3 por símbolo. Tira tres dados. Cada dado que coincida con un símbolo apostado suma su apuesta. Sin coincidencias, se pierde esa apuesta. Cada jugador empieza con 20 puntos y juega ocho turnos. Gana la mayor puntuación final. Un empate divide cualquier bote de la partida.",
        "Misez 1 à 6 points virtuels par tour sur la courge, le crabe, le poisson, le cerf, le coq et la crevette, avec 3 au maximum par symbole. Lancez trois dés. Chaque dé correspondant à un symbole misé rapporte sa mise. Sans correspondance, la mise est perdue. Chaque joueur commence à 20 points et joue huit tours. Le meilleur score final gagne. À égalité, le pot éventuel est partagé.",
        "Setze pro Zug 1 bis 6 virtuelle Punkte auf Kürbis, Krabbe, Fisch, Hirsch, Hahn und Garnele, maximal 3 pro Symbol. Wirf drei Würfel. Jeder Treffer bringt den Einsatz des Symbols. Ohne Treffer geht der Einsatz verloren. Beide starten mit 20 Punkten und spielen je acht Züge. Die höhere Endpunktzahl gewinnt. Bei Gleichstand wird ein vorhandener Topf geteilt.",
        "Aposte de 1 a 6 pontos virtuais por turno em cabaça, caranguejo, peixe, cervo, galo e camarão, com até 3 por símbolo. Jogue três dados. Cada dado que mostrar um símbolo apostado rende a sua aposta. Sem correspondências, perde-se a aposta. Cada jogador começa com 20 pontos e joga oito turnos. Vence a maior pontuação final. Em caso de empate, divide-se qualquer pote da partida.",
        "每回合可在葫芦、蟹、鱼、鹿、鸡和虾上下注 1 到 6 个虚拟积分，每个图案最多 3 分。掷三颗骰子。下注的图案每出现一次，就赢得该图案的下注分数。如果一次都没出现，就扣除该图案的下注分数。双方各从 20 分开始，每人玩八回合。最终得分较高者获胜。同分则打平，若有奖池则平分。",
        "हर बारी में लौकी, केकड़ा, मछली, हिरण, मुर्गा और झींगा पर कुल 1 से 6 आभासी अंक लगाएँ। हर चिह्न पर अधिकतम 3 अंक लगा सकते हैं। तीन पासे फेंकें। जिस चिह्न पर दाँव लगा है, हर मेल खाते पासे पर उसके दाँव के अंक मिलते हैं। कोई मेल न होने पर उसका दाँव कटता है। दोनों खिलाड़ी 20 अंकों से शुरू करते हैं और आठ-आठ बार खेलते हैं। अधिक अंतिम अंक वाला जीतता है। बराबरी पर मुकाबला ड्रॉ होता है और कोई भी पुरस्कार राशि बाँटी जाती है।",
        "راهن في كل دور بما بين نقطة و٦ نقاط افتراضية على القرع والسلطعون والسمك والغزال والديك والروبيان، بحد أقصى ٣ نقاط لكل رمز. ارمِ ثلاثة أحجار نرد. تكسب مقدار رهان الرمز عن كل حجر يطابقه، وتخسر رهانه عند عدم ظهوره. يبدأ كل لاعب برصيد ٢٠ نقطة ويلعب ثمانية أدوار. يفوز صاحب الرصيد النهائي الأعلى. عند التعادل يُقسَم أي وعاء للجولة.",
    )
    keep = ("title", "waiting", "your_turn", "winner", "draw", "score", "replay", "server_illegal")
    for index, locale in enumerate(LOCALES):
        entry = spec if locale == "en" else package["translations"][locale]
        field = "strings" if locale == "en" else "client_strings"
        entry[field] = {key: entry[field][key] for key in keep}
        entry[field].update({key: variants[index] for key, variants in copy.items()})
        if locale != "en":
            entry["game_ui_rules"] = instructions[index]
            entry["game_logic_rules"] = rules[index]
            entry["short_description"] = rules[index]
            heading = entry["tutorial_strings"]["How to play"]
            entry["tutorial_strings"] = {
                **walkthrough_strings(package, locale), "How to play": heading, instructions[0]: instructions[index],
            }
    package["ui_instructions"] = instructions[0]
    package["rules"] = rules[0]
    package["description"] = rules[0]
    package["tutorial"] = {
        "text": instructions[0],
        "html": ('<meta name="viewport" content="width=device-width,initial-scale=1">'
                 '<main style="font:18px system-ui;max-width:48rem;margin:auto;padding:24px">'
                 f'<h1>How to play</h1><p>{instructions[0]}</p></main>'),
    }

    spec["viewport"] = {"width": 360, "height": 480}
    spec["boards"] = [
        {"id": "table", "kind": "free", "x": 0, "y": 0, **spec["viewport"],
         "color": "#352527", "line_color": "#352527"},
        {"id": "tray", "kind": "zone", "x": 8, "y": 103, "width": 344, "height": 125,
         "color": "#513334", "line_color": "#8e6259"},
    ]
    spec["piece_types"] = {
        "die": dict(piece("rect", 52, "#f3e4c7", "#352527"), font_size=30),
        "matched_die": dict(piece("rect", 52, "#ffd793", "#352527"), font_size=30, border_color="#fff2b9"),
        "animal": dict(piece("rect", 104, "#5c3a3a", "#fff1dc"), height=34, font_size=22),
        "selection": dict(piece("rect", 104, "#ffd793", "#352527"), height=34, font_size=22),
        "button": dict(piece("rect", 50, "#8d4c42", "#fff1dc"), font_size=29, border_color="#dd9b83"),
        "disabled": dict(piece("rect", 50, "#473337", "#bba1a3"), font_size=24),
    }
    source = (PACKAGES / "bau_cua_ui.js").read_text(encoding="utf-8")
    spec["ui_code"] = f"const WORDS = {json.dumps(spec['strings'], ensure_ascii=False, sort_keys=True)};\n\n" + source


def rebuild_keno(package):
    spec = package["declarative_ui"]
    copy = {key: CROWN_COPY[key] for key in ("seat_name", "seat_turn", "round_progress")}
    copy["finished"] = CROWN_COPY["match_ended"]
    copy.update({
        "first_draw": ("No draw yet.", "Aún no hay sorteo.", "Aucun tirage pour le moment.", "Noch keine Ziehung.", "Ainda não houve sorteio.", "尚未开奖。", "अभी तक ड्रॉ नहीं हुआ।", "لم يُجرَ السحب بعد."),
        "last_ticket": ("{name} played {numbers}", "{name} jugó {numbers}", "{name} a joué {numbers}", "{name} spielte {numbers}", "{name} jogou {numbers}", "{name} 选了 {numbers}", "{name} ने {numbers} खेले", "لعب {name} الأرقام {numbers}"),
        "ticket_result": ("{n}/3 matches · {delta} pts", "{n}/3 aciertos · {delta} pts", "{n}/3 numéros trouvés · {delta} pts", "{n}/3 Treffer · {delta} Pkt.", "{n}/3 acertos · {delta} pts", "命中 {n}/3 · {delta} 分", "{n}/3 मेल · {delta} अंक", "{n}/3 تطابق · {delta} نقطة"),
        "draw_heading": ("Last draw", "Último sorteo", "Dernier tirage", "Letzte Ziehung", "Último sorteio", "上次开奖", "पिछला ड्रॉ", "السحب الأخير"),
        "matched_number": ("Matched number {n}", "Número acertado {n}", "Numéro trouvé {n}", "Treffer: Zahl {n}", "Número acertado {n}", "命中号码 {n}", "मेल खाती संख्या {n}", "الرقم المطابق {n}"),
        "pick_progress": ("Pick three numbers · {n}/3", "Elige tres números · {n}/3", "Choisissez trois numéros · {n}/3", "Drei Zahlen wählen · {n}/3", "Escolha três números · {n}/3", "选三个号码 · {n}/3", "तीन संख्याएँ चुनें · {n}/3", "اختر ثلاثة أرقام · {n}/3"),
        "ready": ("Ready to draw · {numbers}", "Boleto listo · {numbers}", "Grille prête · {numbers}", "Tipp bereit · {numbers}", "Bilhete pronto · {numbers}", "号码已选好 · {numbers}", "टिकट तैयार · {numbers}", "التذكرة جاهزة · {numbers}"),
        "pick_number": ("Select {n}", "Seleccionar {n}", "Choisir le {n}", "{n} auswählen", "Selecionar {n}", "选择 {n}", "{n} चुनें", "اختر {n}"),
        "remove_number": ("Remove {n}", "Quitar {n}", "Retirer le {n}", "{n} abwählen", "Remover {n}", "取消选择 {n}", "{n} हटाएँ", "أزل {n}"),
        "choose_preset": ("Ticket preset", "Boleto predefinido", "Grille prédéfinie", "Tippvorlage", "Bilhete predefinido", "预设号码", "तैयार टिकट", "تذكرة جاهزة"),
        "custom": ("Custom ticket", "Boleto personalizado", "Grille personnalisée", "Eigener Tipp", "Bilhete personalizado", "自选号码", "अपना टिकट", "تذكرة مخصصة"),
        "submit_draw": ("Draw 20 numbers · 1 pt", "Sortear 20 números · 1 pto.", "Tirer 20 numéros · 1 pt", "20 Zahlen ziehen · 1 Pkt.", "Sortear 20 números · 1 pt", "抽取 20 个号码 · 1 分", "20 संख्याएँ निकालें · 1 अंक", "اسحب 20 رقمًا · نقطة واحدة"),
    })
    for i, locale in enumerate(LOCALES):
        strings = spec["strings"] if locale == "en" else package["translations"][locale]["client_strings"]
        keep = ("waiting", "your_turn", "winner", "draw", "score", "replay", "server_illegal", "number")
        table = {key: strings[key] for key in keep}
        table.update({key: variants[i] for key, variants in copy.items()})
        if locale == "en":
            spec["strings"] = table
        else:
            package["translations"][locale]["client_strings"] = table

    spec["viewport"] = {"width": 462, "height": 610, "camera_controls": True}
    spec["boards"] = [
        {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 462, "height": 610,
         "color": "#202c3b", "line_color": "#202c3b"},
        {"id": "results", "kind": "zone", "x": 10, "y": 101, "width": 442, "height": 132,
         "color": "#2c3d4d", "line_color": "#41566a"},
    ]
    spec["piece_types"] = {
        "number": dict(piece("rect", 42, "#3c5a70", "#f6f8fb"), border_color="#88b5ce", action_outline="none"),
        "picked": dict(piece("rect", 42, "#9de4fc", "#142c3c"), border_color="#effbff", action_outline="none"),
        "unavailable": piece("rect", 42, "#2e4051", "#b5c6d4"),
        "board_drawn": piece("rect", 42, "#a6d0c2", "#17342e"),
        "board_hit": dict(piece("rect", 42, "#ffe096", "#302816"), border_color="#fff4d6"),
        "drawn": dict(piece("rect", 31, "#a6d0c2", "#17342e"), height=21, font_size=15),
        "hit": dict(piece("rect", 35, "#ffe096", "#302816"), height=21, font_size=15),
    }
    spec["motion"] = {"move_ms": 250, "turn_pause_ms": 0, "scene_transitions": True}
    words = json.dumps(spec["strings"], ensure_ascii=False)
    source = (PACKAGES / "keno_ui.js").read_text(encoding="utf-8")
    spec["ui_code"] = f"const WORDS = {words};\n\n" + source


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
        elif kind == "bau_cua":
            rebuild_bau_cua(package)
        elif kind == "choboichi":
            rebuild_choboichi(package)
        elif kind == "chuck_a_luck":
            rebuild_chuck_a_luck(package)
        elif kind == "kitsune_bakuchi":
            rebuild_kitsune_bakuchi(package)
        elif kind == "dreidel":
            rebuild_dreidel(package)
        elif kind == "barbut":
            rebuild_barbut(package)
        elif kind == "macao":
            rebuild_macao(package)
        elif kind == "keno":
            rebuild_keno(package)
        elif kind == "poker_dice":
            rebuild_poker_dice(package)
        elif kind == "mexico":
            spec = package["declarative_ui"]
            words = json.dumps(spec["strings"], ensure_ascii=False)
            ui = (PACKAGES / "mexico_ui.js").read_text(encoding="utf-8")
            spec["ui_code"] = f"const WORDS = {words};\n\n" + ui
            package["server_code"] = (PACKAGES / "mexico_server.js").read_text(encoding="utf-8")
        elif kind == "cosmic_wimpout":
            spec = package["declarative_ui"]
            words = json.dumps(spec["strings"], ensure_ascii=False)
            ui = (PACKAGES / "cosmic_wimpout_ui.js").read_text(encoding="utf-8")
            spec["ui_code"] = f"const WORDS = {words};\n\n" + ui
            package["server_code"] = (PACKAGES / "cosmic_wimpout_server.js").read_text(encoding="utf-8")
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
