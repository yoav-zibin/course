"""Rebuild the Frontier Rails package from its rules and presentation sources."""
import base64
import json

from build_archived_economy_atlas import COLORS, PACKAGES, array

LOCALES = ("en", "es", "fr", "de", "pt", "zh", "hi", "ar")
TEXT = {
    "your_turn": ("{name}, your turn", "Tu turno, {name}", "À vous, {name}", "{name} ist am Zug",
                  "Sua vez, {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "place_start": ("Tap a junction to place your start marker.", "Toca un cruce para colocar tu salida.",
                    "Touchez une jonction pour placer votre départ.", "Tippe auf einen Knoten für deinen Start.",
                    "Toque num cruzamento para marcar sua partida.", "点击交汇点放置起点。", "शुरुआत के लिए कोई जंक्शन चुनें।",
                    "المس تقاطعًا لتضع علامة البداية."),
    "build": ("Tap a gold route · {points} build points left", "Toca una ruta dorada · Quedan {points} puntos de obra",
              "Touchez une voie dorée · {points} points de pose", "Wähle eine goldene Strecke · {points} Baupunkte",
              "Toque numa rota dourada · Restam {points} pontos de obra", "点击金色线路 · 剩余 {points} 建造点数",
              "सुनहरी पटरी चुनें · निर्माण के {points} अंक बाकी", "المس مسارًا ذهبيًا · بقي {points} من نقاط البناء"),
    "skip_hint": ("No track available. End your turn.", "No hay vía disponible. Termina el turno.",
                  "Aucune voie disponible. Terminez votre tour.", "Keine Strecke verfügbar. Beende deinen Zug.",
                  "Não há trilho disponível. Encerre seu turno.", "没有可铺设的轨道。请结束回合。",
                  "कोई पटरी उपलब्ध नहीं है। अपनी बारी समाप्त करें।", "لا يوجد مسار متاح. أنهِ دورك."),
    "junction": ("Junction {row}, {col}", "Cruce {row}, {col}", "Jonction {row}, {col}", "Knoten {row}, {col}",
                 "Cruzamento {row}, {col}", "交汇点 {row}，{col}", "जंक्शन {row}, {col}", "تقاطع {row}، {col}"),
    "route_cost": ("Build {from} to {to} · Cost {cost}", "Construir de {from} a {to} · Coste {cost}",
                   "Relier {from} à {to} · Coût {cost}", "{from} mit {to} verbinden · Kosten {cost}",
                   "Ligar {from} a {to} · Custo {cost}", "铺设 {from} 至 {to} · 花费 {cost}",
                   "{from} से {to} तक पटरी बनाएँ · लागत {cost}", "ابنِ من {from} إلى {to} · التكلفة {cost}"),
    "round_score": ("Lost {lost} · Score {score}", "Pierde {lost} · Saldo {score}", "Perte {lost} · Score {score}",
                    "Verlust {lost} · Punktestand {score}", "Perdeu {lost} · Placar {score}", "扣除 {lost} · 得分 {score}",
                    "घटे {lost} · स्कोर {score}", "خسر {lost} · الرصيد {score}"),
    "show_map": ("Back to map", "Volver al mapa", "Retour à la carte", "Zurück zur Karte", "Voltar ao mapa",
                 "返回地图", "नक्शे पर लौटें", "العودة إلى الخريطة"),
    "history_view": ("Move history", "Historial de jugadas", "Historique des coups", "Zugverlauf",
                     "Histórico de jogadas", "走棋记录", "चालों का इतिहास", "سجل اللعب"),
    "match_finished": ("Match ended", "Partida terminada", "Partie terminée", "Partie beendet",
                       "Partida encerrada", "对局结束", "मैच समाप्त", "انتهت المباراة"),
    "shared_win": ("The highlighted players share the win.", "Los jugadores resaltados comparten la victoria.",
                   "Les joueurs surlignés partagent la victoire.", "Die markierten Spieler teilen sich den Sieg.",
                   "Os jogadores destacados dividem a vitória.", "高亮显示的玩家并列获胜。",
                   "चिह्नित खिलाड़ी संयुक्त विजेता हैं।", "يتقاسم اللاعبون المميّزون الفوز."),
}
INSTRUCTIONS = (
    "Tap a junction to place your numbered start marker. Your five destination cities have pale rings and appear below the map; a check marks each connected city. On your build turn, tap a gold route. Its number is the cost in build points. A pale outline marks the latest track. After laying a one-point track you may end your turn. Use the camera controls to zoom in on small screens. Open the round result to see everyone's destinations, penalties and scores.",
    "Toca un cruce para colocar tu salida numerada. Tus cinco ciudades están rodeadas por un aro claro y aparecen debajo del mapa; una marca indica las que ya conectaste. En tu turno, toca una ruta dorada. Su número indica el coste de construcción. Un borde claro indica la última vía. Tras construir una vía de un punto puedes terminar el turno. Usa los controles de zoom en pantallas pequeñas. Abre el resultado de la ronda para ver los destinos, penalizaciones y puntos de todos.",
    "Touchez une jonction pour placer votre départ numéroté. Vos cinq villes ont un anneau clair et figurent sous la carte ; une coche marque celles qui sont reliées. À votre tour, touchez une voie dorée. Son numéro indique le coût de pose. Un contour clair signale la dernière voie posée. Après une voie à un point, vous pouvez terminer votre tour. Sur petit écran, utilisez le zoom. Ouvrez le résultat de la manche pour voir les destinations, pénalités et scores.",
    "Tippe auf einen Knoten, um deinen nummerierten Startmarker zu setzen. Deine fünf Städte haben einen hellen Ring und stehen unter der Karte. Ein Haken zeigt verbundene Städte. Tippe beim Bauen auf eine goldene Strecke. Ihre Zahl zeigt die Baukosten. Ein heller Rand markiert die zuletzt gebaute Strecke. Nach einer Strecke für einen Punkt darfst du deinen Zug beenden. Nutze auf kleinen Bildschirmen den Zoom. Das Rundenergebnis zeigt Ziele, Punktabzüge und Punktestände.",
    "Toque num cruzamento para colocar o marcador de partida numerado. Suas cinco cidades têm um anel claro e aparecem abaixo do mapa; uma marca indica cada cidade conectada. Em seu turno, toque numa rota dourada. O número mostra o custo de construção. Um contorno claro indica o último trilho. Após construir um trilho de um ponto, você pode encerrar o turno. Use o zoom em telas pequenas. Abra o resultado da rodada para ver os destinos, penalidades e placares.",
    "点击交汇点放置带编号的起点。你的五座目的地城市带浅色圆环，并列在地图下方；勾号表示已连通。建造时点击金色线路，数字代表建造费用。浅色边框标出最新铺设的轨道。铺设一条花费一点的轨道后，可以结束回合。小屏幕上可放大地图。打开回合结果，查看每位玩家的目的地、扣分和得分。",
    "अपना क्रमांकित शुरुआती निशान रखने के लिए कोई जंक्शन चुनें। आपके पाँच शहर हल्के घेरों में और नक्शे के नीचे दिखते हैं। सही का निशान जुड़े शहर दिखाता है। निर्माण के लिए सुनहरी पटरी चुनें। उस पर लिखा अंक निर्माण लागत है। हल्की सीमा सबसे नई पटरी दिखाती है। एक अंक की पटरी बनाने के बाद आप बारी समाप्त कर सकते हैं। छोटी स्क्रीन पर नक्शा ज़ूम करें। सभी के शहर, कटे अंक और स्कोर देखने के लिए राउंड का नतीजा खोलें।",
    "المس تقاطعًا لوضع علامة البداية المرقّمة. تحيط حلقة فاتحة بمدنك الخمس وتظهر أسفل الخريطة، وتشير علامة الصح إلى كل مدينة متصلة. في دور البناء، المس مسارًا ذهبيًا. رقمه هو تكلفة البناء. يحيط إطار فاتح بآخر سكة بُنيت. يمكنك إنهاء دورك بعد بناء مسار يكلف نقطة واحدة. استخدم التكبير على الشاشات الصغيرة. افتح نتيجة الجولة لرؤية وجهات الجميع والنقاط المخصومة والأرصدة.",
)


def piece(width, height, color, size=16, shape="circle"):
    return {"width": width, "height": height, "color": color, "font_size": size,
            "text_color": "#202a29", "shape": shape}


def frontier(code):
    rows = array(code, "ROWS")
    edges = []
    for row, line in enumerate(rows):
        for col, terrain in enumerate(line):
            if terrain == " ":
                continue
            next_cells = [(row, col + 1), (row + 1, col - 1), (row + 1, col)] if row % 2 == 0 else [
                (row, col + 1), (row + 1, col), (row + 1, col + 1)]
            for r, c in next_cells:
                if 0 <= r < len(rows) and 0 <= c < 15 and rows[r][c] != " ":
                    cost = 2 if terrain in "^~" or rows[r][c] in "^~" else 1
                    edges.append((row * 15 + col, r * 15 + c, cost))
    cities = [[r * 15 + c for r, c, _ in region] for region in array(code, "CITY_SPOTS")]
    return {"rows": rows, "edges": edges, "cities": cities}


def map_asset(edges):
    def point(node):
        row, col = divmod(node, 15)
        return f"{26 + col * 42 + row % 2 * 21} {20 + row * 42}"

    commands = {cost: [] for cost in (1, 2)}
    for start, end, cost in edges:
        commands[cost].append(f"M{point(start)}L{point(end)}")
    artwork = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="658" height="468" viewBox="0 0 658 468">',
        '<rect width="658" height="468" rx="12" fill="#3b4c41"/>',
    ]
    for cost, color in ((1, "#71826d"), (2, "#9a8271")):
        path = "".join(commands[cost])
        artwork.append(f'<path d="{path}" fill="none" stroke="{color}" stroke-width="{cost}"/>')
    artwork.append("</svg>")
    data = base64.b64encode("".join(artwork).encode()).decode()
    return {"media_type": "image/svg+xml", "width": 658, "height": 468,
            "uri": f"data:image/svg+xml;base64,{data}"}


def rebuild(package):
    server = (PACKAGES / "frontier_rails_rules.js").read_text(encoding="utf-8")
    package["server_code"] = server
    board = frontier(server)
    board["colors"] = COLORS
    board["far"] = [i for i, (_, _, far) in enumerate(
        spot for region in array(server, "CITY_SPOTS") for spot in region) if far]

    strings = package["declarative_ui"]["strings"]
    for key, values in TEXT.items():
        strings[key] = values[0]
    package["ui_instructions"] = INSTRUCTIONS[0]
    for index, locale in enumerate(LOCALES[1:], start=1):
        translated = package["translations"][locale]
        translated["game_ui_rules"] = INSTRUCTIONS[index]
        translated["client_strings"].update({key: values[index] for key, values in TEXT.items()})

    styles = {
        "map": {"shape": "image", "width": 658, "height": 468, "asset": "routes"},
        "start_hot": piece(17, 17, "#f5dc94"),
        "junction": piece(8, 8, "#a6b69c"),
        "ridge": piece(11, 11, "#d4a47e", shape="hex"),
        "stream": piece(11, 11, "#8ab6d3"),
        "city_inactive": piece(24, 24, "#a4aca1", 15),
        "goal": piece(34, 34, "#fff3c6"),
        "check": piece(16, 16, "#f2f8e3", 12),
        "active": piece(36, 36, "#ffe292"),
        "edge_hot": piece(22, 22, "#ffe292"),
        "rail_open": piece(42, 4, "#ffe292", shape="rect"),
        "latest": piece(42, 13, "#fff8e0", shape="rect"),
        "stripe": piece(42, 2, "#394937", shape="rect"),
    }
    for i, color in enumerate(("#fbe684", "#fd9897", "#f6b07a", "#a6d4fc", "#bddd86")):
        styles[f"city_{i}"] = piece(27, 27, color)
    for i, color in enumerate(COLORS):
        styles[f"player_{i}"] = piece(27, 27, color)
        styles[f"marker_{i}"] = piece(15, 15, color, 10, "rect")
        styles[f"rail_{i}"] = piece(42, 8, color, shape="rect")
    source = (PACKAGES / "frontier_rails_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 680, "height": 708, "camera_controls": True},
        "boards": [{"id": "main", "kind": "free", "x": 0, "y": 0, "width": 680, "height": 708,
                    "color": "#25352c", "line_color": "#25352c"}],
        "piece_types": styles,
        "assets": {"routes": map_asset(board["edges"])},
        "strings": strings,
        "ui_code": f"const BOARD = {json.dumps(board)};\nconst WORDS = {json.dumps(strings, ensure_ascii=False)};\n\n" + source,
    }
    return package


if __name__ == "__main__":
    path = PACKAGES / "frontier_rails.json"
    compiled = rebuild(json.loads(path.read_text(encoding="utf-8")))
    path.write_text(json.dumps(compiled, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
