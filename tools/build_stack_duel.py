"""Rebuild Stack Duel's portable game UI."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

TEXT = {
    **{key: STRINGS[key] for key in ("board_wait", "board_wins", "board_draw")},
    "stack_aim": ("Choose a rotation and column", "Elige un giro y una columna",
                  "Choisis une rotation et une colonne", "Wähle eine Drehung und Spalte",
                  "Escolha uma rotação e coluna", "选择旋转方向和列", "घुमाव और कॉलम चुनें", "اختر اتجاهًا وعمودًا"),
    "stack_column": ("Preview column {n}", "Vista previa de columna {n}", "Aperçu colonne {n}",
                     "Vorschau für Spalte {n}", "Prévia da coluna {n}", "预览第 {n} 列",
                     "कॉलम {n} का पूर्वावलोकन", "معاينة العمود {n}"),
    "stack_current": ("Current · {piece}", "Actual · {piece}", "Actuelle · {piece}", "Aktuell · {piece}",
                      "Atual · {piece}", "当前 · {piece}", "वर्तमान · {piece}", "الحالية · {piece}"),
    "stack_next": ("Next · {piece}", "Siguiente · {piece}", "Suivante · {piece}", "Nächster · {piece}",
                   "Próxima · {piece}", "下一个 · {piece}", "अगला · {piece}", "التالية · {piece}"),
    "stack_rows": ("Cleared rows · {n}", "Filas eliminadas · {n}", "Lignes effacées · {n}",
                   "Gelöschte Reihen · {n}", "Linhas eliminadas · {n}", "已消除行数 · {n}",
                   "मिटाई गई कतारें · {n}", "الصفوف المكتملة · {n}"),
    "stack_rotate": ("Rotation {n}", "Giro {n}", "Rotation {n}", "Drehung {n}", "Rotação {n}",
                     "方向 {n}", "घुमाव {n}", "الاتجاه {n}"),
    "stack_drop": ("Drop piece", "Soltar pieza", "Poser la pièce", "Stein fallen lassen",
                   "Soltar peça", "落下方块", "टुकड़ा गिराएँ", "أسقط القطعة"),
}

if __name__ == "__main__":
    path = PACKAGES / "stack_duel.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: values[i] for key, values in TEXT.items()})
    palette = ("#f3b971", "#8ed5c7", "#c5aeef", "#ef9ca9")
    types = {f"seat_{i}": piece("rect", 36, color) for i, color in enumerate(palette)}
    types.update(light=piece("rect", 36, "#31505a"), dark=piece("rect", 36, "#294751"),
                 preview=piece("rect", 29, "#8dc8d1"))
    source = (PACKAGES / "stack_duel_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 638, "height": 528},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 638, "height": 528, "color": "#162e39"},
            {"id": "stack", "kind": "zone", "x": 23, "y": 119, "width": 331, "height": 406,
             "color": "#1f3e49", "line_color": "#407180"},
            {"id": "tray", "kind": "zone", "x": 365, "y": 93, "width": 255, "height": 429,
             "color": "#203d49", "line_color": "#407180"},
        ],
        "piece_types": types, "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
