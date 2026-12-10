"""Rebuild memory, word-bluff, and hidden-information boards."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece
from build_black_box_presentation import rebuild_black_box

GAMES = {"ghost": "ghost", "kims_game": "memory", "enchanted_forest": "forest", "black_box": "box"}
MEMORY = {
    "study_phase": ("Study the tray", "Observa la bandeja", "Observez le plateau",
                    "Schau dir das Tablett an", "Observe a bandeja", "观察托盘",
                    "ट्रे देखें", "تأمل الصينية"),
    "recall_phase": ("Recall the objects", "Recuerda los objetos", "Rappelez-vous les objets",
                     "Erinnere dich an die Gegenstände", "Lembre os objetos", "回忆物品",
                     "वस्तुएँ याद करें", "تذكّر الأشياء"),
    "your_turn": ("Your turn · {name}", "Tu turno · {name}", "À vous · {name}",
                  "Du bist dran · {name}", "Sua vez · {name}", "轮到你了 · {name}",
                  "आपकी बारी · {name}", "دورك · {name}"),
    "ready_progress": ("Ready · {n}/{total}", "Listos · {n}/{total}", "Prêts · {n}/{total}",
                       "Bereit · {n}/{total}", "Prontos · {n}/{total}", "已就绪 · {n}/{total}",
                       "तैयार · {n}/{total}", "جاهزون · {n}/{total}"),
    "recall_progress": ("Answers · {n}/{total}", "Respuestas · {n}/{total}", "Réponses · {n}/{total}",
                        "Antworten · {n}/{total}", "Respostas · {n}/{total}", "已作答 · {n}/{total}",
                        "जवाब · {n}/{total}", "الإجابات · {n}/{total}"),
    "hidden_tray": ("The tray is hidden", "La bandeja está oculta", "Le plateau est caché",
                    "Das Tablett ist verdeckt", "A bandeja está coberta", "托盘已盖住",
                    "ट्रे ढकी है", "الصينية مغطاة"),
    "original_tray": ("The original eight objects", "Los ocho objetos originales",
                      "Les huit objets du départ", "Die acht Gegenstände vom Anfang",
                      "Os oito objetos originais", "托盘原有的八件物品",
                      "ट्रे की मूल आठ वस्तुएँ", "الأشياء الثمانية الأصلية"),
    "selected_item": ("{item}, selected", "{item}, seleccionado", "{item}, sélectionné",
                      "{item}, ausgewählt", "{item}, selecionado", "已选中：{item}",
                      "{item}, चुना गया", "{item}، محدد"),
    "points": ("{n}/8", "{n}/8", "{n}/8", "{n}/8", "{n}/8", "{n}/8", "{n}/8", "{n}/8"),
    "object_names": (
        "Apple|Football|Glove|Key|Book|Pencil|Teddy bear|Umbrella|Spoon|Sock|Cap|Toothbrush|Lemon|Banana|Guitar|Paper clip|Magnet|Carrot|Bell|Die|Kite|Comb|Thread|Crayon",
        "Manzana|Balón|Guante|Llave|Libro|Lápiz|Oso de peluche|Paraguas|Cuchara|Calcetín|Gorra|Cepillo de dientes|Limón|Plátano|Guitarra|Clip|Imán|Zanahoria|Campana|Dado|Cometa|Peine|Hilo|Cera",
        "Pomme|Ballon|Gant|Clé|Livre|Crayon à papier|Ours en peluche|Parapluie|Cuillère|Chaussette|Casquette|Brosse à dents|Citron|Banane|Guitare|Trombone|Aimant|Carotte|Cloche|Dé|Cerf-volant|Peigne|Fil|Crayon de cire",
        "Apfel|Fußball|Handschuh|Schlüssel|Buch|Bleistift|Teddybär|Regenschirm|Löffel|Socke|Mütze|Zahnbürste|Zitrone|Banane|Gitarre|Büroklammer|Magnet|Karotte|Glocke|Würfel|Drachen|Kamm|Faden|Wachsmalstift",
        "Maçã|Bola|Luva|Chave|Livro|Lápis|Urso de pelúcia|Guarda-chuva|Colher|Meia|Boné|Escova de dentes|Limão|Banana|Guitarra|Clipe|Ímã|Cenoura|Sino|Dado|Pipa|Pente|Linha|Giz de cera",
        "苹果|足球|手套|钥匙|书|铅笔|泰迪熊|雨伞|勺子|袜子|鸭舌帽|牙刷|柠檬|香蕉|吉他|回形针|磁铁|胡萝卜|铃铛|骰子|风筝|梳子|线团|蜡笔",
        "सेब|फ़ुटबॉल|दस्ताना|चाबी|किताब|पेंसिल|टेडी बियर|छाता|चम्मच|मोज़ा|टोपी|टूथब्रश|नींबू|केला|गिटार|पेपर क्लिप|चुंबक|गाजर|घंटी|पासा|पतंग|कंघी|धागा|क्रेयॉन",
        "تفاحة|كرة قدم|قفاز|مفتاح|كتاب|قلم رصاص|دب محشو|مظلة|ملعقة|جورب|قبعة|فرشاة أسنان|ليمونة|موزة|غيتار|مشبك ورق|مغناطيس|جزرة|جرس|نرد|طائرة ورقية|مشط|خيط|قلم شمعي",
    ),
}

MEMORY_INSTRUCTIONS = (
    "Study the eight objects and choose Ready on your turn. The tray stays visible until everyone is ready. "
    "When it is your turn to recall, tap up to eight objects. Tap a selected object again to remove it. "
    "You can submit an empty answer. Your score appears after you submit. The original tray returns at the end.",
    "Observa los ocho objetos y pulsa Listo en tu turno. La bandeja permanece visible hasta que todos estén listos. "
    "Cuando te toque recordar, toca hasta ocho objetos. Toca de nuevo un objeto marcado para quitarlo. "
    "Puedes enviar una respuesta vacía. Tu puntuación aparece al enviarla. La bandeja original vuelve al final.",
    "Observez les huit objets et choisissez Prêt à votre tour. Le plateau reste visible jusqu’à ce que tout le monde soit prêt. "
    "Pour répondre, touchez jusqu’à huit objets. Touchez de nouveau un objet sélectionné pour l’enlever. "
    "Vous pouvez envoyer une réponse vide. Votre score s’affiche ensuite. Le plateau d’origine revient à la fin.",
    "Schau dir die acht Gegenstände an und wähle in deinem Zug Bereit. Das Tablett bleibt sichtbar, bis alle bereit sind. "
    "Beim Erinnern kannst du bis zu acht Gegenstände antippen. Tippe erneut, um einen abzuwählen. "
    "Du kannst auch leer abgeben. Danach erscheint deine Punktzahl. Am Ende siehst du das ursprüngliche Tablett wieder.",
    "Observe os oito objetos e escolha Pronto na sua vez. A bandeja fica visível até todos estarem prontos. "
    "Na sua vez de responder, toque em até oito objetos. Toque de novo em um objeto selecionado para removê-lo. "
    "Você pode enviar uma resposta vazia. Sua pontuação aparece após o envio. A bandeja original volta no fim.",
    "观察八件物品，轮到你时点按“准备好”。所有玩家准备好后，托盘才会隐藏。"
    "轮到你回忆时，最多点选八件物品。再次点按已选物品可取消。可以提交空答案。"
    "提交后显示你的得分，结束时重新显示原来的托盘。",
    "आठ वस्तुएँ देखें और अपनी बारी पर तैयार चुनें। सबके तैयार होने तक ट्रे दिखती है। "
    "जवाब देने की बारी पर अधिकतम आठ वस्तुओं पर टैप करें। चुनी हुई वस्तु हटाने के लिए उस पर फिर टैप करें। "
    "आप खाली जवाब भी भेज सकते हैं। जवाब भेजते ही अंक दिखाई देते हैं। अंत में मूल ट्रे फिर दिखाई देती है।",
    "تأمل الأشياء الثمانية واختر «جاهز» في دورك. تبقى الصينية ظاهرة حتى يجهز الجميع. "
    "عندما يحين دورك للتذكر، اضغط ما يصل إلى ثمانية أشياء. اضغط على الشيء المحدد مرة أخرى لإلغاء تحديده. "
    "يمكنك إرسال إجابة فارغة. تظهر نتيجتك بعد الإرسال، وتعود الصينية الأصلية في النهاية.",
)


def rebuild_memory(package):
    strings = package["declarative_ui"]["strings"]
    for index, locale in enumerate(LOCALES):
        texts = strings if index == 0 else package["translations"][locale]["client_strings"]
        texts.pop("cards", None)
        texts.update({key: entries[index] for key, entries in MEMORY.items()})
        if index == 0:
            package["ui_instructions"] = MEMORY_INSTRUCTIONS[index]
        else:
            package["translations"][locale]["game_ui_rules"] = MEMORY_INSTRUCTIONS[index]
    reducer = (PACKAGES / "kims_game_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui",
        "version": 1,
        "viewport": {"width": 420, "height": 430},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": 420, "height": 430,
                    "color": "#26394d", "line_color": "#57778c"}],
        "piece_types": {
            "object": {**piece("rect", 55, "#e4d4ab", "#293548"), "font_size": 31},
            "chosen": {**piece("rect", 55, "#b9e5d6", "#293548"), "font_size": 31},
        },
        "strings": strings,
        "ui_code": f"const WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + reducer,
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


def rebuild(package, mode):
    if mode == "memory":
        rebuild_memory(package)
        return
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
if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(package, GAMES[kind])
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
