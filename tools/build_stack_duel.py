"""Rebuild Stack Duel's portable game UI."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, STRINGS, piece

TEXT = {
    **{key: STRINGS[key] for key in ("board_wins", "board_draw", "board_finished")},
    "stack_turn": ("{name}’s turn", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug",
                   "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "stack_choose": ("Tap a highlighted column", "Toca una columna resaltada", "Touchez une colonne en surbrillance",
                     "Tippe auf eine markierte Spalte", "Toque em uma coluna destacada", "点击高亮列",
                     "हाइलाइट किए गए कॉलम पर टैप करें", "اضغط على عمود مميز"),
    "stack_landing": ("Column {n} selected", "Columna {n} elegida", "Colonne {n} sélectionnée",
                      "Spalte {n} ausgewählt", "Coluna {n} selecionada", "已选第 {n} 列",
                      "कॉलम {n} चुना गया", "تم اختيار العمود {n}"),
    "stack_placed": ("{name} dropped {piece}", "{name} soltó {piece}", "{name} a posé {piece}",
                     "{name} legte {piece}", "{name} soltou {piece}", "{name} 放下了 {piece}",
                     "{name} ने {piece} गिराया", "أسقط {name} القطعة {piece}"),
    "stack_cleared": ("{name} cleared rows · +{n}", "{name} eliminó filas · +{n}",
                      "{name} a effacé des lignes · +{n}", "{name} löschte Reihen · +{n}",
                      "{name} eliminou linhas · +{n}", "{name} 消除了行 · +{n}",
                      "{name} ने पंक्तियाँ हटाईं · +{n}", "أزال {name} صفوفًا · +{n}"),
    "stack_column": ("Preview column {n}", "Vista previa de columna {n}", "Aperçu colonne {n}",
                     "Vorschau für Spalte {n}", "Prévia da coluna {n}", "预览第 {n} 列",
                     "कॉलम {n} का पूर्वावलोकन", "معاينة العمود {n}"),
    "stack_current": ("Current · {piece}", "Actual · {piece}", "Actuelle · {piece}", "Aktuell · {piece}",
                      "Atual · {piece}", "当前 · {piece}", "वर्तमान · {piece}", "الحالية · {piece}"),
    "stack_next": ("Next · {piece}", "Siguiente · {piece}", "Suivante · {piece}", "Nächster · {piece}",
                   "Próxima · {piece}", "下一个 · {piece}", "अगला · {piece}", "التالية · {piece}"),
    "stack_rotate_piece": ("Rotate piece", "Girar pieza", "Tourner la pièce", "Stein drehen",
                           "Girar peça", "旋转方块", "टुकड़ा घुमाएँ", "أدر القطعة"),
    "stack_drop": ("Drop piece", "Soltar pieza", "Poser la pièce", "Stein fallen lassen",
                   "Soltar peça", "落下方块", "टुकड़ा गिराएँ", "أسقط القطعة"),
    "server_match_is_over": ("match is over", "La partida terminó", "La partie est terminée", "Das Spiel ist vorbei",
                             "A partida terminou", "比赛已结束", "मैच खत्म हो गया है", "انتهت المباراة"),
    "server_unknown_player": ("unknown player", "Jugador desconocido", "Joueur inconnu", "Unbekannter Spieler",
                              "Jogador desconhecido", "未知玩家", "अनजान खिलाड़ी", "لاعب غير معروف"),
    "server_not_your_turn": ("not your turn", "No es tu turno", "Ce n’est pas votre tour", "Du bist nicht am Zug",
                             "Não é sua vez", "还未轮到你", "आपकी बारी नहीं है", "ليس دورك"),
    "server_missing_move": ("missing move", "Falta la jugada", "Coup manquant", "Zug fehlt",
                            "Falta a jogada", "缺少落子", "चाल गायब है", "الحركة مفقودة"),
    "server_bad_rotation": ("bad rotation", "Giro no válido", "Rotation invalide", "Ungültige Drehung",
                            "Rotação inválida", "旋转无效", "अमान्य घुमाव", "دوران غير صالح"),
    "server_bad_column": ("bad column", "Columna no válida", "Colonne invalide", "Ungültige Spalte",
                          "Coluna inválida", "列无效", "अमान्य कॉलम", "عمود غير صالح"),
    "server_does_not_fit": ("does not fit", "La pieza no cabe", "La pièce ne rentre pas", "Der Stein passt nicht",
                            "A peça não cabe", "方块放不下", "टुकड़ा नहीं समाता", "القطعة لا تتسع"),
    "server_no_room_there": ("no room there", "No hay sitio", "Pas de place", "Dort ist kein Platz",
                             "Não há espaço", "那里没有空间", "वहाँ जगह नहीं है", "لا مساحة هناك"),
    "server_no_moves": ("no moves", "No hay jugadas", "Aucun coup possible", "Keine Züge",
                        "Sem jogadas", "没有可走步", "कोई चाल नहीं", "لا حركات متاحة"),
}

if __name__ == "__main__":
    path = PACKAGES / "stack_duel.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    for strings in (package["declarative_ui"]["strings"],
                    *(bundle["client_strings"] for bundle in package["translations"].values())):
        for key in ("board_wait", "stack_aim", "stack_rows", "stack_rotate"):
            strings.pop(key, None)
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings.update({key: values[i] for key, values in TEXT.items()})
    palette = ("#f3b971", "#8ed5c7", "#c5aeef", "#ef9ca9")
    types = {f"seat_{i}": piece("rect", 36, color) for i, color in enumerate(palette)}
    types.update(light=piece("rect", 36, "#31505a"), dark=piece("rect", 36, "#294751"),
                 preview=piece("rect", 13, "#8dc8d1"))
    source = (PACKAGES / "stack_duel_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 400, "height": 641, "camera_controls": True},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 400, "height": 641, "color": "#162e39"},
            {"id": "stack", "kind": "zone", "x": 19, "y": 177, "width": 361, "height": 412,
             "color": "#1f3e49", "line_color": "#407180"},
        ],
        "piece_types": types, "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
