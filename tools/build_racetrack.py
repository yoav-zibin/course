"""Render Racetrack and refresh its authored scene strings."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

TEXT = {
    **{key: STRINGS[key] for key in ("board_wins", "board_draw")},
    "turn": ("{name}'s turn", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug",
             "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "drive_prompt": ("Tap a green ring to drive", "Toca un círculo verde para avanzar", "Touchez un anneau vert pour avancer",
                     "Tippe auf einen grünen Ring", "Toque num círculo verde para avançar",
                     "点按绿色圆环行驶", "गाड़ी चलाने के लिए हरे घेरे पर टैप करें", "اضغط على حلقة خضراء للتحرك"),
    "finish_prompt": ("Choose a finish move below", "Elige una maniobra de llegada abajo", "Choisissez une option d’arrivée ci-dessous",
                      "Wähle unten einen Zieleinlauf", "Escolha abaixo uma jogada de chegada",
                      "在下方选择冲线走法", "नीचे से फ़िनिश चाल चुनें", "اختر حركة عبور خط النهاية أدناه"),
    "reset_prompt": ("Blocked · reset to the center of this column", "Bloqueo · vuelve al centro de esta columna",
                     "Bloqué · revenez au centre de cette colonne", "Blockiert · zurück zur Spaltenmitte",
                     "Bloqueio · volte ao centro desta coluna", "无路可走 · 回到本列中央",
                     "रास्ता बंद है · इसी स्तंभ के बीच में लौटें", "الطريق مسدود · عُد إلى وسط هذا العمود"),
    "reset": ("Reset car", "Recolocar coche", "Replacer la voiture", "Auto zurücksetzen",
              "Reposicionar carro", "重置赛车", "गाड़ी रीसेट करें", "أعد ضبط السيارة"),
    "drive_to": ("Drive to column {column}, row {row}", "Ir a columna {column}, fila {row}", "Aller en colonne {column}, ligne {row}",
                 "Fahre zu Spalte {column}, Zeile {row}", "Avançar para a coluna {column}, linha {row}",
                 "驶向第 {column} 列、第 {row} 行", "स्तंभ {column}, पंक्ति {row} पर जाएँ", "قد إلى العمود {column}، الصف {row}"),
    "finish_move": ("Cross finish · ({vx}, {vy})", "Cruzar la meta · ({vx}, {vy})", "Franchir l’arrivée · ({vx}, {vy})",
                    "Ziellinie überqueren · ({vx}, {vy})", "Cruzar a meta · ({vx}, {vy})", "冲线 ·（{vx}，{vy}）",
                    "फ़िनिश पार करें · ({vx}, {vy})", "اعبر خط النهاية · ({vx}، {vy})"),
    "last_drive": ("{name} drove to column {column}", "{name} avanzó a la columna {column}", "{name} a atteint la colonne {column}",
                   "{name} fuhr in Spalte {column}", "{name} chegou à coluna {column}", "{name} 驶至第 {column} 列",
                   "{name} स्तंभ {column} पर पहुँचे", "انتقل {name} إلى العمود {column}"),
    "last_reset": ("{name} reset in column {column}", "{name} volvió al centro de la columna {column}",
                   "{name} s’est recentré dans la colonne {column}", "{name} setzte in Spalte {column} zurück",
                   "{name} voltou ao centro da coluna {column}", "{name} 在第 {column} 列重置了赛车",
                   "{name} ने स्तंभ {column} में गाड़ी रीसेट की", "أعاد {name} ضبط السيارة في العمود {column}"),
    "racer_progress": ("{location}/37 · Velocity ({vx}, {vy})", "{location}/37 · Velocidad ({vx}, {vy})",
                       "{location}/37 · Vitesse ({vx}, {vy})", "{location}/37 · Tempo ({vx}, {vy})",
                       "{location}/37 · Velocidade ({vx}, {vy})", "{location}/37 · 速度（{vx}，{vy}）",
                       "{location}/37 · वेग ({vx}, {vy})", "{location}/37 · السرعة ({vx}، {vy})"),
    "crossed_finish": ("Finish line crossed", "Meta cruzada", "Ligne d’arrivée franchie", "Ziellinie überquert",
                       "Meta cruzada", "已越过终点线", "फ़िनिश लाइन पार हुई", "تم عبور خط النهاية"),
    "turn_limit": ("120 turns · farthest column decides", "120 turnos · decide la columna más lejana",
                   "120 tours · la colonne la plus éloignée départage", "120 Züge · die weiteste Spalte entscheidet",
                   "120 turnos · a coluna mais distante decide", "达到 120 回合 · 最远列决定结果",
                   "120 चालें · सबसे दूर का स्तंभ नतीजा तय करता है", "120 دورًا · العمود الأبعد يحسم النتيجة"),
    "race_ended": ("Race ended", "Carrera finalizada", "Course terminée", "Rennen beendet",
                   "Corrida encerrada", "比赛已结束", "दौड़ समाप्त", "انتهى السباق"),
}
INSTRUCTIONS = (
    "Tap a green ring to move. Both velocity components are shown: positive means right or down. "
    "Choose a finish move when you can cross the line. If blocked, reset to the center of your column at zero velocity.",
    "Toca un círculo verde para moverte. Se muestran ambas componentes de la velocidad: un valor positivo indica derecha o abajo. "
    "Elige una maniobra de llegada cuando puedas cruzar la meta. Si te bloqueas, vuelve al centro de tu columna con velocidad cero.",
    "Touchez un anneau vert pour avancer. Les deux composantes de la vitesse sont affichées : un nombre positif indique la droite ou le bas. "
    "Choisissez une option d’arrivée lorsque vous pouvez franchir la ligne. Si vous êtes bloqué, revenez au centre de votre colonne à vitesse nulle.",
    "Tippe zum Fahren auf einen grünen Ring. Beide Tempokomponenten werden angezeigt: Positive Werte bedeuten rechts oder unten. "
    "Wähle einen Zieleinlauf, wenn du die Linie überqueren kannst. Falls du feststeckst, setze das Auto ohne Tempo in die Spaltenmitte zurück.",
    "Toque num círculo verde para avançar. As duas componentes da velocidade são mostradas: um valor positivo indica direita ou baixo. "
    "Escolha uma jogada de chegada quando puder cruzar a meta. Se ficar bloqueado, volte ao centro da coluna com velocidade zero.",
    "点按绿色圆环移动。界面显示两个速度分量，正值表示向右或向下。可以越过终点线时，选择冲线走法。无路可走时，重置到本列中央，速度归零。",
    "चलने के लिए हरे घेरे पर टैप करें। वेग के दोनों घटक दिखते हैं: धनात्मक मान का मतलब दाएँ या नीचे है। "
    "लाइन पार कर सकें तो फ़िनिश चाल चुनें। रास्ता बंद हो तो इसी स्तंभ के बीच में शून्य वेग से लौटें।",
    "اضغط على حلقة خضراء للتحرك. تظهر مركبتا السرعة: القيمة الموجبة تعني اليمين أو الأسفل. "
    "اختر حركة عبور خط النهاية عندما يكون ذلك ممكنًا. إذا انسد الطريق، عُد إلى وسط عمودك بسرعة صفر.",
)
COLORS = ("#efd193", "#a0d9c0", "#eea7a0", "#b9c3e8")


def rebuild(package, source):
    english = package["declarative_ui"]["strings"]
    package["ui_instructions"] = INSTRUCTIONS[0]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: texts[i] for key, texts in TEXT.items()})
        if locale != "en":
            package["translations"][locale]["game_ui_rules"] = INSTRUCTIONS[i]
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 598, "height": 773},
        "boards": [
            {"id": "backdrop", "kind": "free", "x": 0, "y": 0, "width": 598, "height": 773,
             "color": "#223534", "line_color": "#223534"},
            {"id": "overview", "kind": "free", "x": 29, "y": 82, "width": 540, "height": 40,
             "color": "#344b46", "line_color": "#879c91"},
            {"id": "road", "kind": "free", "x": 29, "y": 150, "width": 540, "height": 480,
             "color": "#344b46", "line_color": "#879c91"},
        ],
        "piece_types": {
            "landing": dict(piece("circle", 47, "#16382da6"), border_color="#aaf2c9"),
            **{f"{kind}_{i}": dict(piece("rect", size, color), border_color=edge)
               for i, color in enumerate(COLORS)
               for kind, size, edge in (("car", 31, "#273c39"), ("active", 40, "#fff3dd"), ("marker", 10, "#273c39"))},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 200},
    }


if __name__ == "__main__":
    path = PACKAGES / "racetrack.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    package["server_code"] = (PACKAGES / "racetrack_server.js").read_text(encoding="utf-8")
    rebuild(package, (PACKAGES / "racetrack_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
