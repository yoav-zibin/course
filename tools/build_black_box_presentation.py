"""Regenerate Black Box's declarative presentation and localized instructions."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

# Each row follows the English, Spanish, French, German, Portuguese, Chinese,
# Hindi and Arabic order in LOCALES.
STRINGS = {
    "replay_board": ("Move history", "Historial de jugadas", "Historique des coups", "Zugverlauf",
                     "Histórico de jogadas", "走棋记录", "चालों का इतिहास", "سجل النقلات"),
    "shoot_prompt": ("Choose a lit port or guess all four atoms.", "Elige un puerto iluminado o localiza los cuatro átomos.",
                     "Choisissez un port éclairé ou devinez les quatre atomes.", "Wähle einen hellen Eingang oder tippe auf alle vier Atome.",
                     "Escolha uma entrada iluminada ou indique os quatro átomos.", "选择亮起的射线口，或猜测四个原子的位置。",
                     "चमकता प्रवेश चुनें या चारों परमाणुओं का स्थान बताएँ।", "اختر منفذًا مضيئًا أو خمّن مواقع الذرات الأربع."),
    "pick_prompt": ("Choose four squares for your guess.", "Elige cuatro casillas para tu intento.",
                    "Choisissez quatre cases.", "Wähle vier Felder für deinen Tipp.",
                    "Escolha quatro casas para o seu palpite.", "选择四个方格作为你的猜测。",
                    "अपने अनुमान के लिए चार खाने चुनें।", "اختر أربعة مربعات لتخمينك."),
    "guess_warning": ("A wrong guess loses the match.", "Un intento fallido pierde la partida.",
                      "Une erreur vous fait perdre la partie.", "Ein falscher Tipp kostet den Sieg.",
                      "Um palpite errado perde a partida.", "猜错就会输掉对局。", "गलत अनुमान से आप हार जाएँगे।", "التخمين الخاطئ يخسرك المباراة."),
    "unpick_square": ("Remove {name} from your guess", "Quita {name} de tu intento", "Retirer {name} de la proposition",
                      "{name} aus dem Tipp entfernen", "Remover {name} do palpite", "取消选择 {name}",
                      "अनुमान से {name} हटाएँ", "أزل {name} من تخمينك"),
    "ray_legend": ("H Hit   ·   R Reflection   ·   = Matching ends", "H Impacto   ·   R Reflejo   ·   = Extremos unidos",
                   "H Impact   ·   R Réflexion   ·   = Extrémités liées", "H Treffer   ·   R Reflexion   ·   = Strahlenpaar",
                   "H Impacto   ·   R Reflexo   ·   = Pontas ligadas", "H 命中   ·   R 反射   ·   = 配对端口",
                   "H टकराव   ·   R वापसी   ·   = जुड़े सिरे", "H إصابة   ·   R انعكاس   ·   = طرفان متطابقان"),
    "ray_hit": ("{entry} · Hit an atom", "{entry} · Impactó un átomo", "{entry} · Atome touché", "{entry} · Atom getroffen",
                "{entry} · Atingiu um átomo", "{entry} · 命中原子", "{entry} · परमाणु से टकराई", "{entry} · أصاب ذرة"),
    "ray_reflect": ("{entry} · Reflected", "{entry} · Se reflejó", "{entry} · Rayon réfléchi", "{entry} · Reflektiert",
                    "{entry} · Raio refletido", "{entry} · 射线反射", "{entry} · किरण वापस लौटी", "{entry} · انعكس الشعاع"),
    "ray_exit": ("{entry} in · {exit} out", "{entry} entrada · {exit} salida", "{entry} entrée · {exit} sortie",
                 "{entry} hinein · {exit} hinaus", "{entry} entrada · {exit} saída", "{entry} 射入 · {exit} 射出",
                 "{entry} से प्रवेश · {exit} से निकास", "{entry} دخول · {exit} خروج"),
    "correct_guess": ("{name} found all four atoms.", "{name} encontró los cuatro átomos.",
                      "{name} a trouvé les quatre atomes.", "{name} hat alle vier Atome gefunden.",
                      "{name} encontrou os quatro átomos.", "{name} 找到了全部四个原子。",
                      "{name} ने चारों परमाणु खोज लिए।", "وجد {name} الذرات الأربع."),
    "wrong_guess": ("{name} guessed incorrectly.", "{name} falló el intento.", "{name} s’est trompé.",
                    "{name} hat falsch geraten.", "{name} errou o palpite.", "{name} 猜错了。",
                    "{name} का अनुमान गलत था।", "أخطأ {name} في التخمين."),
    "no_rays": ("All 32 ports were fired.", "Se disparó por los 32 puertos.", "Les 32 ports ont été utilisés.",
                "Alle 32 Eingänge wurden benutzt.", "As 32 entradas foram usadas.", "已从全部 32 个端口发射射线。",
                "सभी 32 प्रवेशों से किरण चली।", "أُطلقت أشعة من المنافذ الـ32."),
}

INSTRUCTIONS = (
    "On your turn, tap a lit port to fire. H means the ray hit an atom; R means it reflected to the same port. Matching = numbers show where a ray entered and exited. An exit can still be fired if it is lit. The latest ray is highlighted. To guess, choose Guess the atoms, select four squares, and confirm. Tap a selected square to remove it. A wrong guess loses immediately. When the match ends, the stars reveal the hidden atoms.",
    "En tu turno, toca un puerto iluminado para disparar. H indica un impacto y R, un reflejo al mismo puerto. Los números con = iguales indican la entrada y la salida del rayo. Puedes disparar desde una salida si está iluminada. Se resalta el último rayo. Para adivinar, elige Adivinar los átomos, marca cuatro casillas y confirma. Toca una casilla marcada para quitarla. Un intento fallido pierde la partida. Al final, las estrellas revelan los átomos.",
    "À votre tour, touchez un port éclairé pour tirer. H indique un impact et R un retour au même port. Les numéros = identiques relient l’entrée et la sortie. Une sortie éclairée peut servir à tirer. Le dernier rayon est mis en évidence. Pour deviner, choisissez Deviner les atomes, cochez quatre cases et confirmez. Retouchez une case cochée pour la retirer. Une erreur vous fait perdre. Les étoiles révèlent les atomes à la fin.",
    "Tippe in deinem Zug auf einen hellen Eingang, um zu schießen. H steht für Treffer, R für die Rückkehr zum gleichen Eingang. Gleiche =-Zahlen verbinden Ein- und Austritt. Ein heller Austritt kann als Eingang dienen. Der letzte Strahl ist markiert. Wähle Atome raten, markiere vier Felder und bestätige. Zum Abwählen tippe erneut auf ein Feld. Ein falscher Tipp beendet die Partie mit einer Niederlage. Am Ende zeigen Sterne die Atome.",
    "No seu turno, toque numa entrada iluminada para disparar. H indica impacto e R, retorno à mesma entrada. Números = iguais ligam a entrada à saída. Você ainda pode disparar de uma saída iluminada. O último raio fica em destaque. Para dar um palpite, escolha Adivinhar os átomos, marque quatro casas e confirme. Toque numa casa marcada para desmarcá-la. Um palpite errado perde a partida. Ao final, as estrelas revelam os átomos.",
    "轮到你时，点亮起的端口发射。H 表示命中，R 表示射线从原端口反射。相同的 = 编号标记射线的入口和出口。亮起的出口也可以用来发射。最新一束射线会高亮显示。选择猜原子、选中四个方格并确认即可提交猜测。再次点按可取消选择。猜错立即输掉对局。对局结束后，星形标记显示隐藏原子。",
    "अपनी बारी में चमकते प्रवेश पर टैप करके किरण चलाएँ। H टकराव दिखाता है और R उसी प्रवेश पर वापसी। समान = संख्या किरण के प्रवेश और निकास को जोड़ती है। चमकते निकास से भी किरण चलाई जा सकती है। सबसे नई किरण उभरी दिखती है। अनुमान लगाने के लिए परमाणुओं का अनुमान चुनें, चार खाने चुनें और पुष्टि करें। चुना हुआ खाना फिर टैप करके हटाएँ। गलत अनुमान से तुरंत हार होगी। अंत में तारे छिपे परमाणु दिखाते हैं।",
    "في دورك اضغط منفذًا مضيئًا لإطلاق شعاع. يشير H إلى إصابة ذرة وR إلى عودة الشعاع إلى منفذه. تربط أرقام = المتطابقة المدخل بالمخرج. يمكنك الإطلاق من المخرج إذا كان مضيئًا. يُميّز أحدث شعاع. للتخمين اختر خمن الذرات وحدد أربعة مربعات ثم أكد. اضغط مربعًا محددًا لإلغاء تحديده. التخمين الخاطئ يعني الخسارة فورًا. تظهر الذرات المخفية على شكل نجوم عند انتهاء المباراة.",
)

def rebuild_black_box(package):
    presentation = package["declarative_ui"]
    for index, language in enumerate(LOCALES):
        bundle = package if language == "en" else package["translations"][language]
        instructions_key = "ui_instructions" if language == "en" else "game_ui_rules"
        strings = presentation["strings"] if language == "en" else bundle["client_strings"]
        strings.update({key: texts[index] for key, texts in STRINGS.items()})
        bundle[instructions_key] = INSTRUCTIONS[index]

    width, height = 424, 571
    source = (PACKAGES / "black_box_ui.js").read_text(encoding="utf-8")
    presentation.update({
        "viewport": {"width": width, "height": height},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": width,
                    "height": height, "color": "#17283a", "line_color": "#57778c"}],
        "piece_types": {
            "axis": {**piece("rect", 12, "#17283a", "#aabfd2"), "font_size": 12},
            "slot_a": piece("rect", 38, "#30495f"),
            "slot_b": piece("rect", 38, "#38566d"),
            "atom": piece("rect", 38, "#ffd889"),
            "mark": piece("rect", 38, "#b6e5ee"),
            "port_idle": piece("circle", 35, "#2e475e", "#bbcede"),
            "port_open": piece("circle", 37, "#c4dae7", "#11283a"),
            "port_used": piece("circle", 35, "#35536b", "#f1f6fb"),
            "latest": piece("circle", 36, "#2b7777", "#ffffff"),
            "latest_open": piece("circle", 37, "#8ff0e4", "#11283a"),
        },
        "ui_code": f"const WORDS = {json.dumps(presentation['strings'], ensure_ascii=False)};\n\n" + source,
    })
