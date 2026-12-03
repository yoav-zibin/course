"""Build Star's board and presentation from its two-player scoring lattice."""
import base64
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

TEXT = {
    "star_black": ("Black", "Negras", "Noir", "Schwarz", "Pretas", "黑方", "काले", "الأسود"),
    "star_white": ("White", "Blancas", "Blanc", "Weiß", "Brancas", "白方", "सफ़ेद", "الأبيض"),
    "star_your_turn": ("Your turn · {color}", "Tu turno · {color}", "À vous · {color}", "Du bist am Zug · {color}", "Sua vez · {color}", "轮到你 · {color}", "आपकी बारी · {color}", "دورك · {color}"),
    "star_turn": ("{name} to play · {color}", "Turno de {name} · {color}", "Au tour de {name} · {color}", "{name} ist am Zug · {color}", "Vez de {name} · {color}", "轮到 {name} · {color}", "{name} की बारी · {color}", "دور {name} · {color}"),
    "star_score": ("{color} · {name} · {points} pts", "{color} · {name} · {points} pts", "{color} · {name} · {points} pts", "{color} · {name} · {points} Pkt.", "{color} · {name} · {points} pts", "{color} · {name} · {points} 分", "{color} · {name} · {points} अंक", "{color} · {name} · {points} نقطة"),
    "star_place": ("Tap a highlighted hex to place a stone.", "Toca un hexágono resaltado para jugar.", "Touchez un hexagone surligné pour jouer.", "Tippe auf ein markiertes Feld, um zu setzen.", "Toque num hexágono realçado para jogar.", "点按高亮六边格落子。", "मोहरा रखने के लिए किसी चमकते खाने पर टैप करें।", "اضغط على سداسي مميز لوضع حجر."),
    "star_last_pass_hint": ("Place or pass to end the game.", "Juega o pasa para terminar.", "Jouez ou passez pour terminer.", "Setze oder passe, um zu beenden.", "Jogue ou passe para encerrar.", "落子，或停一手结束对局。", "मोहरा रखें या पास कर खेल समाप्त करें।", "ضع حجراً أو مرّر لإنهاء اللعب."),
    "star_opening_choice": ("Place, pass, or swap.", "Juega, pasa o cambia de lado.", "Jouez, passez ou échangez.", "Setze, passe oder tausche.", "Jogue, passe ou troque de lado.", "可以落子、停一手或交换。", "मोहरा रखें, पास करें या पक्ष बदलें।", "ضع حجراً أو مرّر أو بدّل."),
    "star_passed": ("{color} passed.", "{color} pasan.", "{color} a passé.", "{color} hat gepasst.", "{color} passaram.", "{color}停了一手。", "{color} ने पास किया।", "مرّر {color}."),
    "star_two_passes": ("Both players passed.", "Ambos jugadores pasaron.", "Les deux joueurs ont passé.", "Beide haben gepasst.", "Os dois jogadores passaram.", "双方连续停手。", "दोनों खिलाड़ियों ने पास किया।", "مرّر اللاعبان."),
    "star_swapped": ("{color} took the opening stone at {cell}.", "{color} tomaron la primera ficha en {cell}.", "{color} a repris la première pierre en {cell}.", "{color} hat den ersten Stein auf {cell} übernommen.", "{color} ficaram com a primeira peça em {cell}.", "{color}接管了 {cell} 的首颗棋子。", "{color} ने {cell} पर पहला मोहरा ले लिया।", "أخذ {color} الحجر الأول في {cell}."),
    "star_placed": ("{color} played at {cell}.", "{color} jugaron en {cell}.", "{color} a joué en {cell}.", "{color} hat auf {cell} gesetzt.", "{color} jogaram em {cell}.", "{color}落子于 {cell}。", "{color} ने {cell} पर मोहरा रखा।", "لعب {color} في {cell}."),
    "star_scoring": ("Star = 3+ gold cells · Points = cells − 2", "Estrella = 3+ celdas doradas · Puntos = celdas − 2", "Étoile = 3+ cases dorées · Points = cases − 2", "Stern = 3+ Goldfelder · Punkte = Felder − 2", "Estrela = 3+ casas douradas · Pontos = casas − 2", "星组接触至少 3 个金色边格 · 得分 = 格数 − 2", "स्टार = 3+ सुनहरे खाने · अंक = खाने − 2", "نجمة = ٣ خلايا ذهبية فأكثر · النقاط = الخلايا − ٢"),
}

INSTRUCTIONS = (
    "On your turn, tap a highlighted hex to place a stone, or choose Pass. White can choose Swap sides on the opening reply to take over Black’s first stone. Connected stones that touch at least three gold border cells score one point per distinct gold cell minus two. The gold cells are for scoring. An amber ring marks the latest placement or swap. Two passes in a row or a full board end the game. Both players’ scores stay visible.",
    "En tu turno, toca un hexágono resaltado para colocar una ficha o elige Pasar. En su primera respuesta, las blancas pueden elegir Cambiar de lado para quedarse con la primera ficha negra. Un grupo conectado que toca al menos tres celdas doradas obtiene un punto por cada celda dorada distinta menos dos. Las celdas doradas sirven para puntuar. Un aro ámbar marca la última colocación o cambio. Dos pases seguidos o un tablero lleno terminan la partida. Ambas puntuaciones quedan visibles.",
    "À votre tour, touchez un hexagone surligné pour poser une pierre ou choisissez Passer. Blanc peut choisir Échanger à sa première réponse pour reprendre la première pierre de Noir. Un groupe connecté qui touche au moins trois cases dorées marque un point par case dorée distincte moins deux. Les cases dorées servent au score. Un anneau ambré marque la dernière pose ou le dernier échange. Deux passes de suite ou un plateau plein mettent fin à la partie. Les deux scores restent visibles.",
    "Tippe in deinem Zug auf ein markiertes Sechseck, um einen Stein zu setzen, oder passe. Weiß kann als erste Antwort die Seiten tauschen und den ersten schwarzen Stein übernehmen. Eine verbundene Gruppe, die mindestens drei goldene Randfelder berührt, erhält einen Punkt pro unterschiedlichem goldenen Feld abzüglich zwei. Die goldenen Felder dienen der Wertung. Ein bernsteinfarbener Ring markiert den letzten gesetzten oder getauschten Stein. Zwei Pässe in Folge oder ein volles Brett beenden die Partie. Beide Punktestände bleiben sichtbar.",
    "Na sua vez, toque num hexágono realçado para colocar uma peça ou escolha Passar. As brancas podem escolher Trocar lados na primeira resposta para ficar com a primeira peça preta. Um grupo conectado que toca pelo menos três casas douradas ganha um ponto por casa dourada distinta menos dois. As casas douradas servem para pontuar. Um anel âmbar marca a última colocação ou troca. Dois passes seguidos ou um tabuleiro cheio encerram a partida. Os dois placares ficam visíveis.",
    "轮到你时，点按高亮六边格落子，或选择停一手。白方首次应手时可以选择交换，接管黑方的首颗棋子。同色相连的一组棋子接触至少三个金色边格时，得分为接触到的不同金色边格数减二。金色边格用于计分。琥珀色圆环标记最近落下或交换的棋子。双方连续停手或棋盘下满时结束对局。双方分数始终可见。",
    "अपनी बारी में मोहरा रखने के लिए किसी चमकते खाने पर टैप करें या पास चुनें। सफ़ेद अपनी पहली चाल में पक्ष बदलकर काले का पहला मोहरा ले सकता है। कम से कम तीन सुनहरे किनारी खानों को छूने वाले जुड़े मोहरों के समूह को अलग-अलग छुए गए सुनहरे खानों की संख्या में से दो घटाकर अंक मिलते हैं। सुनहरे खाने अंक गिनने के लिए हैं। अंबर रंग का घेरा सबसे हाल में रखे या बदले गए मोहरे को दिखाता है। लगातार दो पास या पूरा बोर्ड खेल समाप्त करता है। दोनों के अंक दिखते रहते हैं।",
    "في دورك، اضغط على سداسي مميز لوضع حجر أو اختر التمرير. يمكن للأبيض تبديل الجانبين في رده الأول ليأخذ حجر الأسود الأول. إذا لامست مجموعة أحجار متصلة ثلاث خلايا حدودية ذهبية على الأقل، فنقاطها تساوي عدد الخلايا الذهبية المختلفة التي تلامسها ناقص اثنين. الخلايا الذهبية لحساب النقاط. تحدد حلقة كهرمانية آخر حجر وُضع أو بُدّل. ينتهي اللعب بتمريرين متتاليين أو امتلاء اللوحة. تبقى نقاط الطرفين ظاهرة.",
)

WIDTH, HEIGHT = 536, 652
BOARD_TOP, BOARD_HEIGHT = 164, 454
HEX = ((0, -26), (22.5, -13), (22.5, 13), (0, 26), (-22.5, 13), (-22.5, -13))


def point(q, r):
    return WIDTH / 2 + 45 * (q - r / 2 - 2.5), 50 + 39 * r


def polygon(x, y, scale, fill, stroke):
    points = " ".join(f"{x + dx * scale:g},{y + dy * scale:g}" for dx, dy in HEX)
    return f'<polygon points="{points}" fill="{fill}" stroke="{stroke}"/>'


def rebuild_star(package):
    coordinates = [(q, r) for r in range(10) for q in range(10) if max(0, q - 5) <= r <= min(9, q + 4)]
    lattice = set(coordinates)
    directions = ((1, 1), (1, 0), (0, -1), (-1, -1), (-1, 0), (0, 1))
    cells = []
    border = set()
    for q, r in coordinates:
        outside = {(q + dq, r + dr) for dq, dr in directions} - lattice
        border.update(outside)
        x, y = point(q, r)
        cells.append({"name": f"{chr(65 + q)}{r + 1}", "x": x, "y": y, "edge": bool(outside)})
    accents = [polygon(*point(q, r), 0.45, "#d0ab61", "#f4d68c") for q, r in sorted(border)]
    tiles = [polygon(cell["x"], cell["y"], 0.98, "#365658" if cell["edge"] else "#284347", "#698982")
             for cell in cells]
    art = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {BOARD_HEIGHT}">'
           + "".join(accents + tiles) + '</svg>')
    art_uri = "data:image/svg+xml;base64," + base64.b64encode(art.encode()).decode()

    english = package["declarative_ui"]["strings"]
    for index, locale in enumerate(LOCALES):
        if index == 0:
            strings = english
            package["ui_instructions"] = INSTRUCTIONS[index]
        else:
            translation = package["translations"][locale]
            translation["game_ui_rules"] = INSTRUCTIONS[index]
            strings = translation["client_strings"]
        strings.update({key: values[index] for key, values in TEXT.items()})

    hit_hex = [{"x": dx * 0.96, "y": dy * 0.96} for dx, dy in HEX]
    source = (PACKAGES / "star_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width": WIDTH, "height": HEIGHT},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": WIDTH, "height": HEIGHT,
             "color": "#192e31", "line_color": "#365658"},
            {"id": "main", "kind": "free", "x": 0, "y": BOARD_TOP, "width": WIDTH, "height": BOARD_HEIGHT,
             "color": "#192e31", "line_color": "#192e31", "background_asset": "star_board"},
        ],
        "assets": {"star_board": {"uri": art_uri, "media_type": "image/svg+xml"}},
        "piece_types": {
            "stone_1": {**piece("circle", 35, "#142537"), "border_color": "#b6ced3"},
            "stone_2": {**piece("circle", 35, "#f8edcd"), "border_color": "#8b896c"},
            "last_ring": {**piece("circle", 41, "#00000000"), "border_color": "#ffc85d"},
        },
        "strings": english,
        "ui_code": f"const CELLS = {json.dumps(cells)};\nconst HIT_HEX = {json.dumps(hit_hex)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }
