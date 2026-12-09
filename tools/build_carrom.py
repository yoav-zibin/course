"""Rebuild the declarative Carrom board."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

UI_TEXT = {
    "aim_prompt": (
        "Place the striker or choose an arrow", "Coloca el percutor o elige una flecha",
        "Placez le percuteur ou choisissez une flèche", "Setze den Stürmer oder wähle einen Pfeil",
        "Posicione o disco ou escolha uma seta", "放置撞子或选择箭头", "स्ट्राइकर रखें या तीर चुनें",
        "ضع المضرب أو اختر سهمًا",
    ),
    "power_prompt": (
        "Choose a strength to shoot", "Elige la fuerza para disparar", "Choisissez la puissance du tir",
        "Wähle die Schussstärke", "Escolha a força da tacada", "选择力度出击", "मारने की ताकत चुनें", "اختر قوة الضربة",
    ),
    "clear_aim": (
        "Change aim", "Cambiar dirección", "Changer la direction", "Richtung ändern",
        "Mudar a direção", "更改方向", "दिशा बदलें", "غيّر الاتجاه",
    ),
    "turn_name": (
        "{name} to shoot", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug",
        "Vez de {name}", "轮到 {name} 出击", "{name} की बारी", "دور {name} للتسديد",
    ),
    "light_count": ("○ {name} · {count}",) * len(LOCALES),
    "dark_count": ("● {name} · {count}",) * len(LOCALES),
    "light": ("Light coin", "Ficha clara", "Pion clair", "Heller Stein", "Peça clara", "浅色棋子", "हल्का सिक्का", "قطعة فاتحة"),
    "dark": ("Dark coin", "Ficha oscura", "Pion foncé", "Dunkler Stein", "Peça escura", "深色棋子", "गहरा सिक्का", "قطعة داكنة"),
    "queen": ("Queen", "Reina", "Reine", "Dame", "Rainha", "红后", "रानी", "الملكة"),
    "striker": ("Striker", "Percutor", "Percuteur", "Stürmer", "Disco de tacada", "撞子", "स्ट्राइकर", "المضرب"),
    "launch_at": (
        "Place striker in column {column}", "Colocar percutor en la columna {column}",
        "Placer le percuteur en colonne {column}", "Stürmer in Spalte {column} setzen",
        "Posicionar disco na coluna {column}", "将撞子放在第 {column} 列", "स्ट्राइकर कॉलम {column} में रखें",
        "ضع المضرب في العمود {column}",
    ),
    "shots_left": (
        "{count} shots left", "Quedan {count} tiros", "{count} tirs restants", "Noch {count} Schüsse",
        "Restam {count} tacadas", "剩余 {count} 次击球", "{count} शॉट बाकी", "تبقّى {count} تسديدة",
    ),
    "final_score": (
        "Final score", "Puntuación final", "Score final", "Endstand", "Pontuação final", "最终比分", "अंतिम स्कोर", "النتيجة النهائية",
    ),
    "match_ended": (
        "Match ended", "Partida terminada", "Partie terminée", "Partie beendet",
        "Partida terminada", "对局已结束", "मैच समाप्त", "انتهت المباراة",
    ),
    "blocked": (
        "Baseline full · pass", "Línea de tiro llena · pasa", "Ligne de tir pleine · passez",
        "Grundlinie voll · aussetzen", "Linha de tiro cheia · passe", "底线已满 · 跳过", "आधार रेखा भरी है · बारी छोड़ें",
        "خط التسديد ممتلئ · مرّر الدور",
    ),
    "pass": ("Pass", "Pasar", "Passer", "Aussetzen", "Passar", "跳过", "बारी छोड़ें", "مرّر الدور"),
    "passed": (
        "Last turn passed", "Turno anterior pasado", "Tour précédent passé", "Letzter Zug ausgesetzt",
        "Turno anterior passado", "上一回合已跳过", "पिछली बारी छोड़ी गई", "تم تمرير الدور السابق",
    ),
    "pushed": (
        "Last shot pushed coins", "El último tiro desplazó fichas", "Le dernier tir a poussé des pions",
        "Der letzte Schuss bewegte Steine", "A última tacada moveu peças", "上一击推动了棋子",
        "पिछले शॉट में सिक्के खिसके", "حرّكت التسديدة الأخيرة قطعًا",
    ),
    "no_push": (
        "Last shot moved no coins", "El último tiro no desplazó fichas", "Le dernier tir n’a déplacé aucun pion",
        "Der letzte Schuss bewegte keine Steine", "A última tacada não moveu peças", "上一击未推动棋子",
        "पिछले शॉट में कोई सिक्का नहीं खिसका", "لم تحرّك التسديدة الأخيرة أي قطعة",
    ),
    "light_potted": (
        "Light coin pocketed", "Ficha clara embocada", "Pion clair empoché", "Heller Stein versenkt",
        "Peça clara encaçapada", "浅色棋子入袋", "हल्का सिक्का जेब में गया", "دخلت قطعة فاتحة الجيب",
    ),
    "dark_potted": (
        "Dark coin pocketed", "Ficha oscura embocada", "Pion foncé empoché", "Dunkler Stein versenkt",
        "Peça escura encaçapada", "深色棋子入袋", "गहरा सिक्का जेब में गया", "دخلت قطعة داكنة الجيب",
    ),
    "queen_potted": (
        "Queen pocketed", "Reina embocada", "Reine empochée", "Dame versenkt",
        "Rainha encaçapada", "红后入袋", "रानी जेब में गई", "دخلت الملكة الجيب",
    ),
    "queen_pending": (
        "{name} must cover the queen", "{name} debe cubrir la reina", "{name} doit couvrir la reine",
        "{name} muss die Dame decken", "{name} precisa cobrir a rainha", "{name} 需要盖住红后",
        "{name} को रानी को कवर करना है", "على {name} تغطية الملكة",
    ),
    "queen_covered": (
        "{name} covered the queen · +3", "{name} cubrió la reina · +3", "{name} a couvert la reine · +3",
        "{name} deckte die Dame · +3", "{name} cobriu a rainha · +3", "{name} 已盖住红后 · +3",
        "{name} ने रानी को कवर किया · +3", "غطّى {name} الملكة · +3",
    ),
    "queen_returned": (
        "Queen returned to the board", "La reina vuelve al tablero", "La reine revient sur le plateau",
        "Die Dame ist zurück auf dem Brett", "A rainha voltou ao tabuleiro", "红后已回到棋盘",
        "रानी बोर्ड पर लौटी", "عادت الملكة إلى اللوحة",
    ),
}


def rebuild(package, source):
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.pop("coin_count", None)
        strings.update({key: values[i] for key, values in UI_TEXT.items()})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 525, "height": 708},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": 525, "height": 708,
             "color": "#263d41", "line_color": "#263d41"},
            {"id": "frame", "kind": "free", "x": 12, "y": 79, "width": 501, "height": 501,
             "color": "#865940", "line_color": "#b98e5e"},
            {"id": "table", "kind": "free", "x": 24, "y": 91, "width": 477, "height": 477,
             "color": "#e8c799", "line_color": "#b58d5f"},
        ],
        "piece_types": {
            "ring": piece("circle", 229, "#dbb584", "#b48352"),
            "pocket": piece("circle", 47, "#3b302c", "#846148"),
            "ivory": piece("circle", 36, "#fee7b3", "#795337"),
            "ebony": piece("circle", 36, "#384243", "#cde1dd"),
            "queen": piece("circle", 37, "#aa534e", "#ffe4a4"),
            "striker": piece("circle", 46, "#c5ece3", "#225955"),
            "impact": piece("circle", 18, "#8a4a33"),
            "range": piece("circle", 26, "#126d6b", "#ffffff"),
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    path = PACKAGES / "carrom.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    rebuild(package, (PACKAGES / "carrom_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
