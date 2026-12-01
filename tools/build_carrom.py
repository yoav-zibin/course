"""Rebuild the declarative Carrom board."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

UI_TEXT = {
    "aim_prompt": ("Choose a shot direction", "Elige una dirección", "Choisissez une direction",
                   "Wähle eine Schussrichtung", "Escolha a direção", "选择击球方向", "शॉट की दिशा चुनें", "اختر اتجاه الضربة"),
    "power_prompt": ("Choose the shot strength", "Elige la fuerza del tiro", "Choisissez la puissance du tir",
                     "Wähle die Schussstärke", "Escolha a força da tacada", "选择击球力度", "शॉट की ताकत चुनें", "اختر قوة الضربة"),
    "clear_aim": ("Change direction", "Cambiar dirección", "Changer la direction", "Richtung ändern",
                  "Mudar a direção", "更改方向", "दिशा बदलें", "غيّر الاتجاه"),
    "coin_count": ("{name} · {count}",) * len(LOCALES),
    "queen_pending": ("{name} must cover the queen", "{name} debe cubrir la reina", "{name} doit couvrir la reine",
                      "{name} muss die Königin decken", "{name} precisa cobrir a rainha", "{name} 需要掩护红棋",
                      "{name} को रानी को कवर करना है", "على {name} تغطية الملكة"),
    "queen_covered": ("{name} covered the queen", "{name} cubrió la reina", "{name} a couvert la reine",
                      "{name} hat die Königin gedeckt", "{name} cobriu a rainha", "{name} 已掩护红棋",
                      "{name} ने रानी को कवर किया", "غطّى {name} الملكة"),
}


def rebuild(package, source):
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: values[i] for key, values in UI_TEXT.items()})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 599, "height": 723},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": 599, "height": 723,
             "color": "#273f43", "line_color": "#273f43"},
            {"id": "frame", "kind": "free", "x": 45, "y": 99, "width": 509, "height": 509,
             "color": "#865940", "line_color": "#b98e5e"},
            {"id": "table", "kind": "free", "x": 61, "y": 115, "width": 477, "height": 477,
             "color": "#e8c799", "line_color": "#b58d5f"},
        ],
        "piece_types": {
            "ring": piece("circle", 229, "#dbb584", "#b48352"),
            "pocket": piece("circle", 47, "#3b302c", "#846148"),
            "ivory": piece("circle", 36, "#fee7b3", "#8a6546"),
            "ebony": piece("circle", 36, "#384243", "#172829"),
            "queen": piece("circle", 37, "#aa534e", "#ffe4a4"),
            "striker": piece("circle", 46, "#c5ece3", "#225955"),
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    path = PACKAGES / "carrom.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    rebuild(package, (PACKAGES / "carrom_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
