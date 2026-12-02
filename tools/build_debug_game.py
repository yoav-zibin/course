"""Rebuild the portable developer state and move viewer."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES

TEXT = {
    "snapshot": ("Match snapshot", "Estado de la partida", "État de la partie", "Spielstatus",
                 "Estado da partida", "对局快照", "मैच की स्थिति", "حالة المباراة"),
    "command": ("Move JSON", "JSON de jugada", "JSON du coup", "Zug-JSON", "JSON da jogada",
                "走法 JSON", "चाल का JSON", "JSON للحركة"),
    "invalid_json": ("Enter JSON with new_state and next_turn_player_indices.",
                     "Introduce JSON con new_state y next_turn_player_indices.",
                     "Saisissez un JSON avec new_state et next_turn_player_indices.",
                     "Gib JSON mit new_state und next_turn_player_indices ein.",
                     "Digite JSON com new_state e next_turn_player_indices.",
                     "输入包含 new_state 和 next_turn_player_indices 的 JSON。",
                     "new_state और next_turn_player_indices वाला JSON दर्ज करें।",
                     "أدخل JSON يحتوي على new_state وnext_turn_player_indices."),
    "server_payouts": ("payouts must map seat indices to non-negative integers",
                       "payouts debe asignar un entero no negativo a cada índice de asiento",
                       "payouts doit associer un entier positif ou nul à chaque indice de place",
                       "payouts muss Sitznummern nichtnegativen Ganzzahlen zuordnen",
                       "payouts deve associar um inteiro não negativo a cada índice de assento",
                       "payouts 必须将座位索引映射为非负整数",
                       "payouts में हर सीट इंडेक्स के लिए एक गैर-ऋणात्मक पूर्णांक होना चाहिए",
                       "يجب أن يربط payouts فهارس المقاعد بأعداد صحيحة غير سالبة"),
    "server_move": ("send {new_state, next_turn_player_indices}",
                    "envía {new_state, next_turn_player_indices}",
                    "envoyez {new_state, next_turn_player_indices}",
                    "Sende {new_state, next_turn_player_indices}",
                    "envie {new_state, next_turn_player_indices}",
                    "请发送 {new_state, next_turn_player_indices}",
                    "{new_state, next_turn_player_indices} भेजें",
                    "أرسل {new_state, next_turn_player_indices}"),
    "server_turn": ("next_turn_player_indices must be null or a non-empty list of seat indices",
                    "next_turn_player_indices debe ser null o una lista no vacía de índices de asiento",
                    "next_turn_player_indices doit être null ou une liste non vide d’indices de places",
                    "next_turn_player_indices muss null oder eine nicht leere Liste von Sitznummern sein",
                    "next_turn_player_indices deve ser null ou uma lista não vazia de índices de assento",
                    "next_turn_player_indices 必须为 null 或非空的座位索引列表",
                    "next_turn_player_indices या तो null होना चाहिए या सीट इंडेक्स की एक गैर-खाली सूची",
                    "يجب أن تكون next_turn_player_indices هي null أو قائمة غير فارغة من فهارس المقاعد"),
    "submit": ("Send move", "Enviar jugada", "Envoyer le coup", "Zug senden", "Enviar jogada",
               "提交走法", "चाल भेजें", "أرسل الحركة"),
    "next_turn": ("Pass to next seat", "Pasar al siguiente jugador", "Passer au joueur suivant",
                  "Zum nächsten Platz wechseln", "Passar ao próximo jogador", "让下一位行动",
                  "अगले खिलाड़ी की बारी", "مرّر إلى المقعد التالي"),
    "finish": ("End match", "Finalizar partida", "Terminer la partie", "Spiel beenden",
               "Encerrar partida", "结束对局", "मैच समाप्त करें", "أنه المباراة"),
    "reset": ("Clear JSON", "Borrar JSON", "Effacer le JSON", "JSON löschen", "Limpar JSON",
              "清空 JSON", "JSON मिटाएँ", "امسح JSON"),
    "previous": ("Previous page", "Página anterior", "Page précédente", "Vorige Seite",
                 "Página anterior", "上一页", "पिछला पृष्ठ", "الصفحة السابقة"),
    "next": ("Next page", "Página siguiente", "Page suivante", "Nächste Seite", "Próxima página",
             "下一页", "अगला पृष्ठ", "الصفحة التالية"),
    "sheet": ("Page {n} of {total}", "Página {n} de {total}", "Page {n} sur {total}",
              "Seite {n} von {total}", "Página {n} de {total}", "第 {n}/{total} 页",
              "पृष्ठ {n}/{total}", "صفحة {n} من {total}"),
}

if __name__ == "__main__":
    path = PACKAGES / "debug_game.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if i == 0 else package["translations"][locale]["client_strings"]
        strings.update({key: localized[i] for key, localized in TEXT.items()})
    reducer = (PACKAGES / "debug_game_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1, "viewport": {"width":650, "height":515},
        "boards": [
            {"id":"main","kind":"free","x":0,"y":0,"width":650,"height":515,
             "color":"#233649","line_color":"#536b83"},
            {"id":"snapshot","kind":"zone","x":17,"y":97,"width":616,"height":362,
             "color":"#1a2a39","line_color":"#526d86"},
        ],
        "piece_types": {
            "turn": {"shape":"circle","width":15,"height":15,"color":"#e5c27a"},
            "read_only": {"shape":"circle","width":15,"height":15,"color":"#7896a9"},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + reducer,
    }
    path.write_text(json.dumps(package,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
