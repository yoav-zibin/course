"""Render the archived Racetrack course and legal acceleration choices."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

TEXT = {
    **{key: STRINGS[key] for key in ("board_wait", "board_wins", "board_draw")},
    "drive_prompt": ("Choose your next position", "Elige tu siguiente posición", "Choisissez votre prochaine position",
                     "Wähle deine nächste Position", "Escolha a próxima posição", "选择下一个位置",
                     "अपनी अगली जगह चुनें", "اختر موقعك التالي"),
    "drive_to": ("Drive to column {column}, row {row}", "Ir a columna {column}, fila {row}", "Aller en colonne {column}, ligne {row}",
                 "Fahre zu Spalte {column}, Zeile {row}", "Avançar para coluna {column}, linha {row}",
                 "驶向第 {column} 列、第 {row} 行", "स्तंभ {column}, पंक्ति {row} पर जाएँ", "قد إلى العمود {column}، الصف {row}"),
    "racer_progress": ("{name} · {location}/37 · Speed {speed}", "{name} · {location}/37 · Velocidad {speed}",
                       "{name} · {location}/37 · Vitesse {speed}", "{name} · {location}/37 · Tempo {speed}",
                       "{name} · {location}/37 · Velocidade {speed}", "{name} · {location}/37 · 速度 {speed}",
                       "{name} · {location}/37 · गति {speed}", "{name} · {location}/37 · السرعة {speed}"),
}
COLORS = ("#efd193", "#a0d9c0", "#eea7a0", "#b9c3e8")


def rebuild(package, source):
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: texts[i] for key, texts in TEXT.items()})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 599, "height": 788},
        "boards": [
            {"id": "backdrop", "kind": "free", "x": 0, "y": 0, "width": 599, "height": 788,
             "color": "#2b3d3e", "line_color": "#2b3d3e"},
            {"id": "overview", "kind": "free", "x": 21, "y": 96, "width": 557, "height": 64,
             "color": "#435852", "line_color": "#75827a"},
            {"id": "road", "kind": "free", "x": 35, "y": 183, "width": 528, "height": 528,
             "color": "#4d6155", "line_color": "#8d9e83"},
        ],
        "piece_types": {
            "road": piece("rect", 48, "#7f7a6c", "#a99f84"),
            "road_alt": piece("rect", 48, "#777367", "#a99f84"),
            "finish": piece("rect", 48, "#d8bc83", "#efe5cb"),
            "landing": piece("circle", 35, "#00000000", "#9de2c3"),
            **{f"{kind}_{i}": piece("rect", size, color, "#394543")
               for i, color in enumerate(COLORS) for kind, size in (("car", 33), ("marker", 12))},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 200},
    }


if __name__ == "__main__":
    path = PACKAGES / "racetrack.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    rebuild(package, (PACKAGES / "racetrack_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
