"""Bundle the Hunt the Thimble scene and its localized instructions."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "games/declarative/hunt_the_thimble.json"
REDUCER = PACKAGE.with_name("hunt_the_thimble_ui.js")
KEYS = (
    "hunt_your_turn", "hunt_prompt", "hunt_goal", "hunt_search", "hunt_marked",
    "hunt_last", "hunt_found", "hunt_hot_distance", "hunt_warm_distance",
    "hunt_cold_distance",
)
TEXT = {
    "en": (
        "{name}, your turn", "Tap an unsearched spot.", "Find the hidden thimble to win.",
        "Search spot {spot}", "Spot {spot}, {clue}", "{name} searched spot {spot} · {clue}",
        "{name} found the thimble at spot {spot}.",
        "Hot · 1 step away", "Warm · 2 steps away", "Cold · 3 or more steps away",
    ),
    "es": (
        "{name}, tu turno", "Toca una casilla sin explorar.", "Encuentra el dedal escondido para ganar.",
        "Explorar casilla {spot}", "Casilla {spot}, {clue}", "{name} exploró la casilla {spot} · {clue}",
        "{name} encontró el dedal en la casilla {spot}.",
        "Caliente · a 1 paso", "Tibio · a 2 pasos", "Frío · a 3 pasos o más",
    ),
    "fr": (
        "{name}, à toi de jouer", "Touche une case inexplorée.", "Trouve le dé à coudre pour gagner.",
        "Fouiller la case {spot}", "Case {spot}, {clue}", "{name} a fouillé la case {spot} · {clue}",
        "{name} a trouvé le dé à coudre en case {spot}.",
        "Chaud · à 1 pas", "Tiède · à 2 pas", "Froid · à 3 pas ou plus",
    ),
    "de": (
        "{name}, du bist dran", "Tippe auf ein ungesuchtes Feld.", "Finde den Fingerhut und gewinne.",
        "Feld {spot} absuchen", "Feld {spot}, {clue}", "{name} hat Feld {spot} durchsucht · {clue}",
        "{name} hat den Fingerhut auf Feld {spot} gefunden.",
        "Heiß · 1 Schritt entfernt", "Warm · 2 Schritte entfernt", "Kalt · 3 oder mehr Schritte entfernt",
    ),
    "pt": (
        "{name}, é a tua vez", "Toca numa casa por explorar.", "Encontra o dedal escondido para ganhar.",
        "Explorar casa {spot}", "Casa {spot}, {clue}", "{name} explorou a casa {spot} · {clue}",
        "{name} encontrou o dedal na casa {spot}.",
        "Quente · a 1 passo", "Morno · a 2 passos", "Frio · a 3 passos ou mais",
    ),
    "zh": (
        "{name}，轮到你了", "点按一个尚未搜过的格子。", "找到藏起来的顶针即可获胜。",
        "搜索第 {spot} 格", "第 {spot} 格，{clue}", "{name} 搜索了第 {spot} 格 · {clue}",
        "{name} 在第 {spot} 格找到了顶针。",
        "热 · 相距 1 步", "暖 · 相距 2 步", "冷 · 相距 3 步或更多",
    ),
    "hi": (
        "{name}, आपकी बारी", "किसी अनखोजे खाने पर टैप करें।", "जीतने के लिए छिपा अंगुश्ताना ढूँढें।",
        "खाना {spot} खोजें", "खाना {spot}, {clue}", "{name} ने खाना {spot} खोजा · {clue}",
        "{name} को खाना {spot} में अंगुश्ताना मिला।",
        "गरम · 1 कदम दूर", "गुनगुना · 2 कदम दूर", "ठंडा · 3 या अधिक कदम दूर",
    ),
    "ar": (
        "{name}، حان دورك", "اضغط على خانة لم تُفتَّش بعد.", "اعثر على الكشتبان المخفي لتفوز.",
        "فتّش الخانة {spot}", "الخانة {spot}، {clue}", "فتّش {name} الخانة {spot} · {clue}",
        "عثر {name} على الكشتبان في الخانة {spot}.",
        "ساخن · على بُعد خطوة", "دافئ · على بُعد خطوتين", "بارد · على بُعد 3 خطوات أو أكثر",
    ),
}
INSTRUCTIONS = {
    "en": "On your turn, tap a highlighted spot to search it. The board keeps each clue and outlines the latest search. Count steps horizontally or vertically. Hot means 1 step away, Warm means 2, and Cold means 3 or more. The first player to find the thimble wins.",
    "es": "En tu turno, toca una casilla resaltada para explorarla. El tablero conserva cada pista y enmarca la última búsqueda. Cuenta los pasos en horizontal o vertical. Caliente significa 1 paso, tibio 2 y frío 3 o más. Gana quien encuentre el dedal primero.",
    "fr": "À ton tour, touche une case en surbrillance pour la fouiller. Le plateau conserve chaque indice et encadre la dernière recherche. Compte les pas horizontalement ou verticalement. Chaud signifie 1 pas, tiède 2 et froid 3 ou plus. Qui trouve le dé à coudre en premier gagne.",
    "de": "Tippe in deinem Zug auf ein hervorgehobenes Feld, um es abzusuchen. Jeder Hinweis bleibt sichtbar, und das zuletzt abgesuchte Feld ist umrandet. Zähle die Schritte waagerecht oder senkrecht. Heiß bedeutet 1 Schritt, warm 2 und kalt 3 oder mehr. Wer den Fingerhut zuerst findet, gewinnt.",
    "pt": "Na tua vez, toca numa casa destacada para a explorar. O tabuleiro conserva cada pista e contorna a última busca. Conta os passos na horizontal ou na vertical. Quente significa 1 passo, morno 2 e frio 3 ou mais. Ganha quem encontrar o dedal primeiro.",
    "zh": "轮到你时，点按一个高亮格子进行搜索。棋盘会保留每条提示，并框出上一次搜索的格子。只沿横向或纵向计算步数。热表示相距 1 步，暖表示相距 2 步，冷表示相距 3 步或更多。先找到顶针的玩家获胜。",
    "hi": "अपनी बारी में खोजने के लिए किसी हाइलाइट किए गए खाने पर टैप करें। बोर्ड हर सुराग को दिखाता है और सबसे हाल में खोजे गए खाने पर चौखटा लगाता है। कदम आड़े या सीधे गिनें। गरम का मतलब 1 कदम, गुनगुना का मतलब 2 कदम और ठंडा का मतलब 3 या अधिक कदम है। जिसे अंगुश्ताना पहले मिले, वह जीतता है।",
    "ar": "في دورك، اضغط على خانة مميزة لتفتيشها. تحتفظ اللوحة بكل تلميح وتحيط الخانة الأخيرة بإطار. احسب الخطوات أفقياً أو عمودياً. ساخن يعني خطوة واحدة، ودافئ خطوتين، وبارد ثلاث خطوات أو أكثر. يفوز أول من يعثر على الكشتبان.",
}
COLORS = {
    "available": ("#fff0cb", "#3d2b23", "#ffc969"),
    "closed": ("#403943", "#e0d4cc", "#62545d"),
    "hot": ("#622d33", "#ffe1d8", "#d87963"),
    "warm": ("#574122", "#fff0c6", "#bc9350"),
    "cold": ("#24465a", "#d8f0ff", "#678fa8"),
    "found": ("#246051", "#e3fff3", "#90d7ba"),
}


def build(package):
    presentation = package["declarative_ui"]
    presentation["viewport"] = {"width": 360, "height": 420, "camera_controls": True}
    presentation["boards"] = [
        {"id": "room", "kind": "free", "x": 0, "y": 0, "width": 360, "height": 420,
         "color": "#24212c", "line_color": "#24212c"},
    ]
    presentation["piece_types"] = {
        name: {"shape": "rect", "width": 62, "height": 56, "font_size": 20,
               "color": fill, "text_color": ink, "border_color": edge}
        for name, (fill, ink, edge) in COLORS.items()
    }
    for name in ("hot", "warm", "cold", "found"):
        presentation["piece_types"]["clue_" + name] = {
            "shape": "text", "width": 60, "height": 16, "font_size": 13,
            "text_color": COLORS[name][1],
        }
    presentation["strings"].update(dict(zip(KEYS, TEXT["en"], strict=True)))
    source = json.dumps(presentation["strings"], ensure_ascii=False, sort_keys=True)
    presentation["ui_code"] = "const SOURCE = " + source + ";\n" + REDUCER.read_text()
    package["ui_instructions"] = INSTRUCTIONS["en"]
    for locale, translation in package["translations"].items():
        translation["client_strings"].update(dict(zip(KEYS, TEXT[locale], strict=True)))
        translation["game_ui_rules"] = INSTRUCTIONS[locale]


if __name__ == "__main__":
    package = json.loads(PACKAGE.read_text())
    build(package)
    PACKAGE.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n")
