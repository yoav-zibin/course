"""Build the portable presentation for the six-cell-side game of Y."""
import json
import math

from build_archived_abstract_games import PACKAGES

LOCALES = ("en", "es", "fr", "de", "pt", "zh", "hi", "ar")
TEXT = {
    "gold": ("Gold", "Dorado", "Doré", "Gold", "Dourado", "金色", "सुनहरी", "الذهبي"),
    "blue": ("Blue", "Azul", "Bleu", "Blau", "Azul", "蓝色", "नीली", "الأزرق"),
    "place": ("Place a {color} stone", "Coloca una ficha de color {color}",
              "Posez une pierre de couleur {color}", "Setze einen Stein in {color}",
              "Coloque uma peça de cor {color}", "放一枚{color}棋子",
              "{color} गोटी रखें", "ضع حجرًا باللون {color}"),
    "goal": ("Connect all three gold edges.", "Une los tres bordes dorados.", "Reliez les trois bords dorés.",
             "Verbinde alle drei goldenen Seiten.", "Ligue os três lados dourados.", "连通三条金色边。",
             "तीनों सुनहरे किनारे जोड़ें।", "صِل الحواف الذهبية الثلاث."),
    "placed": ("Last move · {color}, cell {n}", "Última jugada · {color}, casilla {n}",
               "Dernier coup · {color}, case {n}", "Letzter Zug · {color}, Feld {n}",
               "Última jogada · {color}, casa {n}", "上一步 · {color}，第 {n} 格",
               "पिछली चाल · {color}, खाना {n}", "آخر نقلة · {color}، الخانة {n}"),
    "connected": ("All three edges connected.", "Los tres bordes están unidos.",
                  "Les trois bords sont reliés.", "Alle drei Seiten sind verbunden.",
                  "Os três lados estão ligados.", "三条边已连通。", "तीनों किनारे जुड़ गए।",
                  "تم وصل الحواف الثلاث."),
    "ended": ("Match ended.", "Partida terminada.", "Partie terminée.", "Partie beendet.",
              "Partida encerrada.", "对局已结束。", "मैच समाप्त हुआ।", "انتهت المباراة."),
    "replay": ("Move history", "Historial de jugadas", "Historique des coups", "Zugverlauf",
               "Histórico de jogadas", "落子记录", "चालों का इतिहास", "سجل النقلات"),
}
INSTRUCTIONS = (
    "Gold plays first, then Blue. Tap a highlighted hex to place a stone. A dot marks the latest move. "
    "Connect all three gold edges with one group of your stones. Each corner touches two edges. The winning group is outlined.",
    "Empieza Dorado y sigue Azul. Toca un hexágono resaltado para colocar una ficha. Un punto marca la última jugada. "
    "Une los tres bordes dorados con un solo grupo de tus fichas. Cada esquina toca dos bordes. Se perfila el grupo ganador.",
    "Doré commence, puis Bleu joue. Touchez un hexagone en surbrillance pour poser une pierre. Un point marque le dernier coup. "
    "Reliez les trois bords dorés avec un seul groupe de vos pierres. Chaque coin touche deux bords. Le groupe gagnant est entouré.",
    "Gold beginnt, dann ist Blau dran. Tippe auf ein markiertes Sechseck, um einen Stein zu setzen. Ein Punkt markiert den letzten Zug. "
    "Verbinde alle drei goldenen Seiten mit einer Gruppe deiner Steine. Jede Ecke berührt zwei Seiten. Die Siegergruppe ist umrandet.",
    "Dourado começa, depois joga Azul. Toque num hexágono destacado para colocar uma peça. Um ponto marca a última jogada. "
    "Ligue os três lados dourados com um único grupo das suas peças. Cada canto toca dois lados. O grupo vencedor fica contornado.",
    "金方先下，然后轮到蓝方。点按高亮的六边格落子。圆点标出最近一次落子。"
    "用一组相连的己方棋子连通三条金色边。每个角格接触两条边。获胜的棋子组会以轮廓标出。",
    "पहले सुनहरी और फिर नीली गोटी की बारी है। गोटी रखने के लिए उभरा हुआ षट्कोण छुएँ। बिंदु पिछली चाल दिखाता है। "
    "अपनी गोटियों के एक जुड़े समूह से तीनों सुनहरे किनारे जोड़ें। हर कोना दो किनारों को छूता है। विजेता समूह की बाहरी रेखा दिखाई जाती है।",
    "يبدأ الذهبي ثم يلعب الأزرق. اضغط على خانة سداسية مميزة لوضع حجر. تحدد نقطة آخر نقلة. "
    "صِل الحواف الذهبية الثلاث بمجموعة واحدة من أحجارك. تلامس كل زاوية حافتين. تُرسم حدود حول المجموعة الفائزة.",
)


def rebuild_y(package):
    english = package["declarative_ui"]["strings"]
    for index, locale in enumerate(LOCALES):
        words = {key: values[index] for key, values in TEXT.items()}
        if locale == "en":
            english.update(words)
            package["ui_instructions"] = INSTRUCTIONS[index]
        else:
            translation = package["translations"][locale]
            translation["client_strings"].update(words)
            translation["game_ui_rules"] = INSTRUCTIONS[index]

    width, height = 588, 621
    pitch = 90
    cells = [{"x": width / 2 + pitch * (col - row / 2), "y": 153 + 78 * row}
             for row in range(6) for col in range(row + 1)]
    hit_hex = [{"x": 50 * math.cos(angle), "y": 50 * math.sin(angle)}
               for angle in (math.radians(30 + i * 60) for i in range(6))]

    def piece(shape, size, color, border):
        return {"shape": shape, "width": size, "height": size, "color": color, "border_color": border}

    source = (PACKAGES / "y_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, "camera_controls": True},
        "boards": [{"id": "play", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
                    "color": "#172830", "line_color": "#172830"}],
        "piece_types": {
            "tile": piece("hex", 102, "#294148", "#6d858e"),
            "legal": piece("hex", 102, "#3b6566", "#a6d5c4"),
            "gold_stone": piece("circle", 66, "#f1b958", "#211b12"),
            "blue_stone": piece("circle", 66, "#71bdf5", "#122639"),
            "last": piece("circle", 16, "#152530", "#edf7ff"),
            "connection": piece("circle", 80, "#9ff2bd", "#9ff2bd"),
        },
        "strings": english,
        "ui_code": f"const CELLS = {json.dumps(cells)};\nconst HIT_HEX = {json.dumps(hit_hex)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }
