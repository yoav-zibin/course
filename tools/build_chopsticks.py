"""Rebuild the portable Chopsticks board."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

TEXT = {
    **{key: STRINGS[key] for key in ("board_wait", "board_wins")},
    "hand_choose": ("Choose one of your hands", "Elige una de tus manos", "Choisissez une de vos mains", "Wähle eine deiner Hände",
                    "Escolha uma de suas mãos", "选择自己的一只手", "अपना एक हाथ चुनें", "اختر إحدى يديك"),
    "hand_attack": ("Choose an opposing hand", "Elige una mano rival", "Choisissez une main adverse", "Wähle eine gegnerische Hand",
                    "Escolha uma mão adversária", "选择对手的一只手", "प्रतिद्वंद्वी का एक हाथ चुनें", "اختر إحدى يدي الخصم"),
    "hand_left": ("Left", "Izquierda", "Gauche", "Links", "Esquerda", "左手", "बायाँ", "اليسرى"),
    "hand_right": ("Right", "Derecha", "Droite", "Rechts", "Direita", "右手", "दायाँ", "اليمنى"),
    "select_named": ("Select {side} hand · {fingers}", "Seleccionar mano {side} · {fingers}",
                     "Sélectionner la main {side} · {fingers}", "{side} auswählen · {fingers}",
                     "Escolher mão {side} · {fingers}", "选择{side} · {fingers}", "{side} हाथ चुनें · {fingers}",
                     "اختر اليد {side} · {fingers}"),
    "attack_named": ("Attack {side} hand · {fingers}", "Atacar mano {side} · {fingers}",
                     "Attaquer la main {side} · {fingers}", "{side} angreifen · {fingers}",
                     "Atacar mão {side} · {fingers}", "攻击{side} · {fingers}", "{side} हाथ पर वार करें · {fingers}",
                     "هاجم اليد {side} · {fingers}"),
    "hand_split": ("Split {left} / {right}", "Repartir {left} / {right}", "Répartir {left} / {right}",
                   "Teilen {left} / {right}", "Dividir {left} / {right}", "分配 {left} / {right}",
                   "बाँटें {left} / {right}", "قسّم {left} / {right}"),
    "hand_clear": ("Clear selection", "Borrar selección", "Effacer la sélection", "Auswahl aufheben",
                   "Limpar seleção", "清除选择", "चयन हटाएँ", "امسح التحديد"),
}


def rebuild(package, source):
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: words[i] for key, words in TEXT.items()})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 600, "height": 464},
        "boards": [{"id": "table", "kind": "free", "x": 0, "y": 0, "width": 600, "height": 464,
                    "color": "#303b52", "line_color": "#303b52"}],
        "piece_types": {
            **{name: {**piece("rect", 195, color, "#798296"), "height": 111}
               for name, color in (("gold", "#e2c28d"), ("blue", "#b3cedd"), ("dead", "#9b9ca8"),
                                   ("highlighted", "#e7d8a9"))},
            "raised": {**piece("rect", 24, "#8a5e46", "#5d4c4d"), "height": 49},
            "lowered": {**piece("rect", 23, "#74869a", "#5d677b"), "height": 21},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    path = PACKAGES / "chopsticks.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    rebuild(package, (PACKAGES / "chopsticks_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
