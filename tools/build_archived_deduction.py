"""Rebuild memory, word-bluff, and hidden-information boards."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece
from build_black_box_presentation import rebuild_black_box

GAMES = {"ghost": "ghost", "kims_game": "memory", "enchanted_forest": "forest", "black_box": "box"}
MEMORY = {
    "memorize": ("Study the eight objects", "Estudia los ocho objetos", "Mémorisez les huit objets",
                 "Präge dir die acht Gegenstände ein", "Memorize os oito objetos", "记住这八件物品",
                 "आठ वस्तुएँ याद करें", "احفظ الأشياء الثمانية"),
    "recall_prompt": ("Select the objects you remember", "Marca los objetos que recuerdes",
                      "Sélectionnez les objets dont vous vous souvenez", "Wähle die Gegenstände, an die du dich erinnerst",
                      "Selecione os objetos que lembra", "选出你记得的物品", "याद रही वस्तुएँ चुनें", "حدد الأشياء التي تتذكرها"),
    "memory_count": ("Selected · {n} of 8", "Elegidos · {n} de 8", "Sélection · {n} sur 8",
                     "Ausgewählt · {n} von 8", "Selecionados · {n} de 8", "已选 · {n}/8",
                     "चुने गए · {n}/8", "المحدد · {n} من 8"),
    "points": ("Points {n}", "Puntos {n}", "Points {n}", "Punkte {n}", "Pontos {n}",
               "分数 {n}", "अंक {n}", "النقاط {n}"),
}


GHOST = {
    "turn_active": (
        "Your turn · {name}", "Tu turno · {name}", "À vous · {name}", "Du bist dran · {name}",
        "Sua vez · {name}", "轮到你了 · {name}", "आपकी बारी · {name}", "دورك · {name}",
    ),
    "turn_waiting": (
        "{name} to play", "Juega {name}", "Au tour de {name}", "{name} ist dran",
        "Vez de {name}", "轮到 {name}", "{name} की बारी", "الدور لـ{name}",
    ),
    "start_round": (
        "Pick the first letter of an English word.",
        "Elige la primera letra de una palabra inglesa.",
        "Choisissez la première lettre d’un mot anglais.",
        "Wähle den ersten Buchstaben eines englischen Wortes.",
        "Escolha a primeira letra de uma palavra em inglês.",
        "选一个英文字母，作为单词的开头。",
        "किसी अंग्रेज़ी शब्द का पहला अक्षर चुनें।",
        "اختر الحرف الأول من كلمة إنجليزية.",
    ),
    "append_or_challenge": (
        "Add one letter or challenge the last player.",
        "Añade una letra o desafía al último jugador.",
        "Ajoutez une lettre ou défiez le dernier joueur.",
        "Füge einen Buchstaben hinzu oder fordere den letzten Spieler heraus.",
        "Acrescente uma letra ou desafie quem jogou por último.",
        "加一个字母，或向上一位玩家发起挑战。",
        "एक अक्षर जोड़ें या पिछले खिलाड़ी को चुनौती दें।",
        "أضف حرفًا أو تحدَّ اللاعب السابق.",
    ),
    "prove_prefix": (
        "{name} challenged. Enter a longer English word starting with the shown letters.",
        "{name} te desafió. Escribe una palabra inglesa más larga que empiece así.",
        "{name} vous défie. Saisissez un mot anglais plus long commençant ainsi.",
        "{name} fordert dich heraus. Gib ein längeres englisches Wort mit diesem Anfang ein.",
        "{name} desafiou você. Digite uma palavra inglesa mais longa que comece assim.",
        "{name} 发起挑战。输入一个以这些字母开头且更长的英文单词。",
        "{name} ने चुनौती दी। इन अक्षरों से शुरू होने वाला लंबा अंग्रेज़ी शब्द लिखें।",
        "تحدّاك {name}. أدخل كلمة إنجليزية أطول تبدأ بهذه الحروف.",
    ),
    "last_added": (
        "{name} added {letter}.", "{name} añadió {letter}.", "{name} a ajouté {letter}.",
        "{name} fügte {letter} hinzu.", "{name} acrescentou {letter}.", "{name} 加了 {letter}。",
        "{name} ने {letter} जोड़ा।", "أضاف {name} الحرف {letter}.",
    ),
    "challenge_only": (
        "Letter limit reached. Challenge the last player.",
        "Límite de letras alcanzado. Desafía al último jugador.",
        "Limite de lettres atteinte. Défiez le dernier joueur.",
        "Buchstabenlimit erreicht. Fordere den letzten Spieler heraus.",
        "Limite de letras atingido. Desafie quem jogou por último.",
        "已达字母上限。请向上一位玩家发起挑战。",
        "अक्षरों की सीमा पूरी हुई। पिछले खिलाड़ी को चुनौती दें।",
        "بلغت حد الحروف. تحدَّ اللاعب السابق.",
    ),
    "server_the_fragment_is_full_challenge_the_last_player": (
        "the fragment is full; challenge the last player",
        "se alcanzó el límite de letras; desafía al último jugador",
        "la limite de lettres est atteinte ; défiez le dernier joueur",
        "das Buchstabenlimit ist erreicht; fordere den letzten Spieler heraus",
        "o limite de letras foi atingido; desafie quem jogou por último",
        "已达字母上限，请向上一位玩家发起挑战",
        "अक्षरों की सीमा पूरी हुई; पिछले खिलाड़ी को चुनौती दें",
        "بلغت حد الحروف، تحدَّ اللاعب السابق",
    ),
}

GHOST_INSTRUCTIONS = (
    "The board names the player to move. Each lost round adds one letter of GHOST beside the player’s name. "
    "Five letters means the player is out. Tap a letter to add it, or choose Challenge after someone plays a letter. "
    "If challenged, enter a longer English word starting with the fragment and choose Answer, or choose Give up. "
    "The newest letter is highlighted and the last round’s result stays visible. At the 200-letter limit, choose Challenge.",
    "El tablero indica a quién le toca. Cada ronda perdida añade una letra de GHOST junto a su nombre. "
    "Con cinco letras, queda fuera. Toca una letra para añadirla o elige Desafiar después de que alguien juegue una letra. "
    "Si te desafían, escribe una palabra inglesa más larga que empiece por el fragmento y elige Responder, o elige Rendirse. "
    "La letra más reciente se resalta y el resultado de la última ronda sigue visible. Al llegar a 200 letras, elige Desafiar.",
    "Le plateau indique à qui c’est le tour. Chaque manche perdue ajoute une lettre de GHOST à côté du nom. "
    "Cinq lettres éliminent le joueur. Touchez une lettre pour l’ajouter ou lancez un défi après un ajout. "
    "Si on vous défie, saisissez un mot anglais plus long commençant par le fragment puis choisissez Répondre ou Abandonner. "
    "La dernière lettre est mise en évidence et le résultat de la manche précédente reste visible. À 200 lettres, lancez un défi.",
    "Das Brett zeigt, wer am Zug ist. Jede verlorene Runde bringt einen Buchstaben von GHOST neben dem Namen. "
    "Mit fünf Buchstaben scheidet man aus. Tippe auf einen Buchstaben oder fordere nach einem Zug heraus. "
    "Bei einer Herausforderung gib ein längeres englisches Wort mit diesem Anfang ein und wähle Antworten oder Aufgeben. "
    "Der neueste Buchstabe ist markiert, und das letzte Rundenergebnis bleibt sichtbar. Bei 200 Buchstaben musst du herausfordern.",
    "O tabuleiro indica de quem é a vez. Cada rodada perdida acrescenta uma letra de GHOST junto ao nome. "
    "Com cinco letras, o jogador é eliminado. Toque numa letra para adicioná-la ou escolha Desafiar após alguém jogar uma letra. "
    "Se for desafiado, digite uma palavra inglesa mais longa que comece com o fragmento e escolha Responder ou Desistir. "
    "A letra mais recente fica destacada e o resultado anterior continua visível. Ao chegar a 200 letras, escolha Desafiar.",
    "棋盘会显示轮到谁。每输一轮，玩家姓名旁就会多一个 GHOST 字母，集齐五个字母即出局。"
    "点按字母即可添加；有人添加字母后，也可以选择挑战。被挑战时，输入一个以当前片段开头的更长英文单词，然后选择回答，或选择放弃。"
    "最新的字母会高亮显示，上一轮的结果会保留。达到 200 个字母时，请选择挑战。",
    "बोर्ड बताता है कि किसकी बारी है। हर हारे हुए दौर पर खिलाड़ी के नाम के पास GHOST का एक अक्षर जुड़ता है। "
    "पाँच अक्षर मिलने पर खिलाड़ी बाहर हो जाता है। अक्षर जोड़ने के लिए उस पर टैप करें या पिछले खिलाड़ी को चुनौती दें। "
    "चुनौती मिलने पर दिए गए अक्षरों से शुरू होने वाला लंबा अंग्रेज़ी शब्द लिखकर जवाब दें या हार मानें। "
    "नया अक्षर उभरा दिखता है और पिछले दौर का नतीजा दिखता रहता है। 200 अक्षर होने पर चुनौती दें।",
    "توضح اللوحة دور من الآن. تضيف كل جولة تخسرها حرفًا من GHOST بجانب اسمك، وتخرج بعد خمسة حروف. "
    "اضغط حرفًا لإضافته، أو اختر التحدي بعد إضافة لاعب آخر حرفًا. عند تحديك، اكتب كلمة إنجليزية أطول تبدأ بالمقطع المعروض ثم أجب أو استسلم. "
    "يظهر الحرف الأخير مميزًا وتظل نتيجة الجولة السابقة ظاهرة. عند بلوغ 200 حرف، اختر التحدي.",
)


def rebuild_ghost(package):
    strings = package["declarative_ui"]["strings"]
    for index, locale in enumerate(LOCALES):
        texts = strings if index == 0 else package["translations"][locale]["client_strings"]
        texts.update({key: entries[index] for key, entries in GHOST.items()})
        if index == 0:
            package["ui_instructions"] = GHOST_INSTRUCTIONS[index]
        else:
            package["translations"][locale]["game_ui_rules"] = GHOST_INSTRUCTIONS[index]
    reducer = (PACKAGES / "ghost_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 420, "height": 562},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": 420, "height": 562,
                    "color": "#223247", "line_color": "#57778c"}],
        "piece_types": {
            "glyph": piece("rect", 34, "#c8d8eb"),
            "new_glyph": piece("rect", 34, "#ffe09a"),
            "keyboard": piece("rect", 46, "#d2e2f3"),
            "muted_key": piece("rect", 46, "#354a61", "#aebed0"),
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + reducer,
    }


def rebuild(package, mode, reducer):
    if mode == "box":
        rebuild_black_box(package)
        return
    if mode == "ghost":
        rebuild_ghost(package)
        return
    if mode == "forest":
        presentation = package["declarative_ui"]
        words = json.dumps(presentation["strings"], ensure_ascii=False)
        source = (PACKAGES / "enchanted_forest_ui.js").read_text(encoding="utf-8")
        presentation["ui_code"] = f"const WORDS = {words};\n\n" + source
        return
    height = 626
    english = package["declarative_ui"]["strings"]
    if mode == "memory":
        for i, locale in enumerate(LOCALES):
            strings = english if i == 0 else package["translations"][locale]["client_strings"]
            strings.update({key:entries[i] for key,entries in MEMORY.items()})
    settings = {"mode": mode,
                "items": list("🍎⚽🧤🔑📕") + ["✏️", "🧸", "☂️"] + list("🥄🧦🧢🪥🍋🍌🎸📎🧲🥕🔔🎲🪁🪮🧵🖍"),
                "treasures": list("♛♜◇⚿♫◉◆⚔♟▤♪✦")}
    types = {
        "glyph": piece("rect", 51, "#e4c89b", "#293548"),
        "keyboard": piece("rect", 47, "#b7cfe0", "#293548"),
        "object": piece("rect", 66, "#e4d4ab", "#293548"),
        "waypoint": piece("circle", 36, "#a8b7a4", "#263138"),
        "tree": piece("circle", 46, "#48755f", "#fce4b6"),
        "castle": piece("rect", 46, "#d3b384", "#293548"),
        "slot_a": piece("rect", 49, "#43596e"),
        "slot_b": piece("rect", 49, "#3a5065"),
        "atom": piece("rect", 49, "#dd917e", "#233140"),
        "mark": piece("rect", 49, "#efd1a0", "#233140"),
        "edge": piece("circle", 32, "#6d8a9f", "#202d38"),
        "observed": piece("circle", 33, "#e4cf99", "#233140"),
    }
    colors = ("#f5bd7c", "#92cbe2", "#b8aae0", "#d7908a")
    types.update({f"pawn_{i}": piece("circle", 21, color) for i,color in enumerate(colors)})
    base = "#26394d"
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": 635, "height": height},
        "boards": [{"id":"main","kind":"free","x":0,"y":0,"width":635,"height":height,
                    "color":base,"line_color":"#57778c"}],
        "piece_types": types, "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings, ensure_ascii=False)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + reducer,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    reducer = (PACKAGES / "archived_deduction_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(package, GAMES[kind], reducer)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
