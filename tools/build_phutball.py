"""Rebuild the portable Phutball field and jump previews."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

STRINGS = {
    "cancel_aim": ("Cancel kick", "Cancelar el tiro", "Annuler le tir", "Schuss abbrechen",
                   "Cancelar o chute", "取消踢球", "किक रद्द करें", "ألغِ الركلة"),
    "aim_kick": ("Aim kick", "Apuntar el tiro", "Viser le tir", "Schuss zielen",
                 "Mirar o chute", "瞄准踢球", "किक का निशाना लगाएँ", "التصويب"),
    "place_only": ("Place a man on an empty point.", "Pon una ficha en un punto libre.",
                   "Posez un pion sur un point libre.", "Setze einen Stein auf einen freien Punkt.",
                   "Coloque uma peça em um ponto vazio.", "在空点放一枚棋子。",
                   "खाली बिंदु पर एक गोटी रखें।", "ضع قطعة على نقطة فارغة."),
    "place_hint": ("Place a man or aim a kick.", "Pon una ficha o apunta el tiro.",
                   "Posez un pion ou visez un tir.", "Setze einen Stein oder ziele.",
                   "Coloque uma peça ou mire o chute.", "放置棋子或瞄准踢球。",
                   "गोटी रखें या किक का निशाना लगाएँ।", "ضع قطعة أو صوّب الكرة."),
    "kick_hint": ("Tap a highlighted landing point.", "Toca un destino marcado.",
                  "Touchez un point d’arrivée marqué.", "Tippe auf ein markiertes Sprungziel.",
                  "Toque em um destino destacado.", "点击高亮的落点。",
                  "चिह्नित लैंडिंग बिंदु छुएँ।", "المس نقطة هبوط مميزة."),
    "chain_hint": ("Jump again or end the kick.", "Salta de nuevo o termina el tiro.",
                   "Sautez encore ou terminez le tir.", "Springe weiter oder beende den Schuss.",
                   "Salte de novo ou encerre o chute.", "继续跳跃或结束踢球。",
                   "फिर कूदें या किक समाप्त करें।", "اقفز مجدداً أو أنهِ الركلة."),
    "kick_in_progress": ("Kick in progress", "Tiro en curso", "Tir en cours", "Schuss läuft",
                         "Chute em andamento", "正在连续踢球", "किक जारी है", "الركلة مستمرة"),
    "last_placement": ("Man placed at {point}", "Ficha colocada en {point}", "Pion posé en {point}",
                       "Stein auf {point} gesetzt", "Peça colocada em {point}", "已在 {point} 放置棋子",
                       "{point} पर गोटी रखी गई", "وُضعت قطعة على {point}"),
    "claim_goal": ("End kick and score", "Terminar y marcar", "Terminer et marquer",
                   "Schuss beenden und Tor erzielen", "Encerrar e marcar", "结束踢球并得分",
                   "किक समाप्त करें और गोल करें", "أنه الركلة وسجّل هدفاً"),
    "concede_goal": ("End kick and concede", "Terminar y encajar un gol", "Terminer et concéder le but",
                     "Schuss beenden und Gegentor hinnehmen", "Encerrar e sofrer o gol", "结束踢球并判对手得分",
                     "किक समाप्त करें और गोल खाने दें", "أنه الركلة واقبل هدف الخصم"),
}

INSTRUCTIONS = (
    "Tap an empty point to place a neutral man and pass the turn. When a kick is possible, tap the ball or Aim kick. Tap a highlighted landing point, including a marker beyond either goal line. During a chain, jump again or end the kick. Ending the kick on a goal line awards the match to the player attacking that line. The two colored lines show who attacks each end, and the gold ring marks the latest placement or landing. Use the board zoom controls for precise taps. Screen reader coordinates run from A1 to P19, skipping I.",
    "Toca un punto libre para poner una ficha neutral y pasar el turno. Si puedes tirar, toca el balón o Apuntar el tiro. Toca un destino marcado, incluso más allá de una línea de gol. Durante una cadena, salta otra vez o termina el tiro. Si terminas sobre una línea de gol, gana quien ataca esa línea. Los colores de las líneas identifican a los atacantes y el anillo dorado marca la última colocación o llegada. Acerca el tablero para tocar con precisión. Las coordenadas van de A1 a P19, sin la I.",
    "Touchez un point libre pour poser un pion neutre et passer la main. Si un tir est possible, touchez le ballon ou Viser le tir. Touchez une arrivée marquée, y compris au-delà d’une ligne de but. En cours de tir, sautez de nouveau ou terminez le tir. Si le tir s’arrête sur une ligne de but, la personne qui attaque cette ligne gagne. La couleur des lignes indique qui attaque chaque but et l’anneau doré indique la dernière pose ou arrivée. Zoomez pour viser avec précision. Les coordonnées vont de A1 à P19, sans I.",
    "Tippe auf einen freien Punkt, um einen neutralen Stein zu setzen und den Zug abzugeben. Ist ein Schuss möglich, tippe auf den Ball oder Schuss zielen. Tippe auf ein markiertes Sprungziel, bei Bedarf auch hinter einer Torlinie. Springe in einer Sprungfolge weiter oder beende den Schuss. Endet der Schuss auf einer Torlinie, gewinnt, wer diese Linie angreift. Die Linienfarben zeigen die Spielrichtung. Der goldene Ring markiert den zuletzt gesetzten Stein oder Landepunkt. Zoome für genaue Eingaben. Die Koordinaten reichen von A1 bis P19 ohne I.",
    "Toque em um ponto vazio para colocar uma peça neutra e passar a vez. Quando puder chutar, toque na bola ou em Mirar o chute. Toque em um destino destacado, inclusive além de uma linha de gol. Durante uma sequência, salte novamente ou encerre o chute. Se o chute terminar sobre uma linha de gol, vence quem ataca essa linha. As cores indicam quem ataca cada linha e o anel dourado marca a última colocação ou chegada. Amplie o tabuleiro para tocar com precisão. As coordenadas vão de A1 a P19, sem I.",
    "点击空点放置一枚中立棋子并交出回合。可以踢球时，点击足球或「瞄准踢球」。点击高亮的落点，也可以选择球门线外的标记。连续踢球时，可以继续跳跃或结束踢球。若踢球结束时球停在球门线上，进攻该线的玩家获胜。两条线的颜色标明进攻方向，金色圆环标明最后一次放置或落点。可放大棋盘以便准确点击。坐标从 A1 到 P19，跳过 I。",
    "तटस्थ गोटी रखने और बारी सौंपने के लिए किसी खाली बिंदु को छुएँ। किक संभव होने पर गेंद या किक का निशाना लगाने वाला बटन छुएँ। चिह्नित लैंडिंग बिंदु छुएँ, जिसमें गोल रेखा के पार का निशान भी शामिल है। कूद की शृंखला में फिर कूदें या किक समाप्त करें। गोल रेखा पर किक समाप्त होने पर उस रेखा पर हमला करने वाला खिलाड़ी जीतता है। रेखाओं के रंग हमलावर बताते हैं और सुनहरा घेरा अंतिम गोटी या लैंडिंग दिखाता है। सटीक स्पर्श के लिए बोर्ड ज़ूम करें। निर्देशांक A1 से P19 तक हैं, I छोड़कर।",
    "المس نقطة فارغة لوضع قطعة محايدة وتمرير الدور. عندما تتاح ركلة، المس الكرة أو زر التصويب. المس نقطة هبوط مميزة، بما في ذلك العلامة خلف خط المرمى. خلال سلسلة القفزات، اقفز مجدداً أو أنهِ الركلة. إذا انتهت الركلة على خط مرمى، يفوز من يهاجم ذلك الخط. يحدد لون كل خط من يهاجمه، وتبيّن الحلقة الذهبية آخر موضع للقطعة أو للكرة. كبّر اللوحة لتسهيل اللمس بدقة. تمتد الإحداثيات من A1 إلى P19 مع تخطّي الحرف I.",
)


def rebuild(package, source):
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: values[i] for key, values in STRINGS.items()})
        if locale != "en":
            package["translations"][locale]["game_ui_rules"] = INSTRUCTIONS[i]
    package["ui_instructions"] = INSTRUCTIONS[0]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 616, "height": 900, "camera_controls": True},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": 616, "height": 900,
             "color": "#293d3d", "line_color": "#293d3d"},
            {"id": "field", "kind": "grid", "x": 38, "y": 139, "width": 540, "height": 684,
             "rows": 19, "columns": 15, "color": "#4b6b5c", "alternate_color": "#536f61", "line_color": "#6f8a76"},
        ],
        "piece_types": {
            "man": piece("circle", 26, "#d6b68a", "#504f56"),
            "ball": piece("circle", 31, "#eee6b0", "#263c40"),
            "landing": piece("circle", 22, "#8cdcbe", "#eaf3d7"),
            "last": piece("circle", 35, "#f4cc72", "#f4cc72"),
            "top_goal": piece("circle", 27, "#f4cc72", "#293d3d"),
            "bottom_goal": piece("circle", 27, "#9ce6ea", "#293d3d"),
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 180},
    }


if __name__ == "__main__":
    path = PACKAGES / "phutball.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    rebuild(package, (PACKAGES / "phutball_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
