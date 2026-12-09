"""Rebuild the Tiddlywinks board and its localized instructions."""
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

TEXT = {
    "clear_aim": ("Cancel aim", "Cancelar el tiro", "Annuler la visée", "Zielen abbrechen",
                  "Cancelar a mira", "取消瞄准", "निशाना रद्द करें", "ألغِ التصويب"),
    "select_wink": ("Choose a highlighted wink", "Elige una ficha resaltada", "Choisissez un jeton en surbrillance",
                    "Wähle ein markiertes Plättchen", "Escolha uma ficha destacada", "选择高亮的弹片",
                    "चमकती गोटी चुनें", "اختر قرصًا مميزًا"),
    "select_landing": ("Choose a marked landing square", "Elige una casilla marcada", "Choisissez une case marquée",
                       "Wähle ein markiertes Zielfeld", "Escolha uma casa marcada", "选择标出的落点",
                       "चिह्नित खाने को चुनें", "اختر خانة هبوط مميزة"),
    "seat_name": ("Player {number}", "Jugador {number}", "Joueur {number}", "Spieler {number}",
                  "Jogador {number}", "玩家 {number}", "खिलाड़ी {number}", "اللاعب {number}"),
    "named_turn": ("{name}’s turn", "Turno de {name}", "Tour de {name}", "{name} ist am Zug",
                   "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "goal": ("First to pot four wins", "Gana quien emboque cuatro", "Quatre jetons dans le pot pour gagner",
             "Wer zuerst vier Plättchen versenkt, gewinnt", "Quem encaçapar quatro primeiro vence",
             "先入杯四枚者获胜", "चार गोटियाँ पहले कप में डालने वाला जीतेगा", "أول من يُدخل أربعة أقراص يفوز"),
    "potted": ("{name} · {score}/4",) * len(LOCALES),
    "shots_left": ("Shots left: {count}", "Tiros restantes: {count}", "Tirs restants : {count}",
                   "Verbleibende Schüsse: {count}", "Tacadas restantes: {count}", "剩余弹射：{count}",
                   "बाकी शॉट: {count}", "الرميات المتبقية: {count}"),
    "cup": ("Centre cup", "Copa central", "Pot central", "Becher in der Mitte", "Taça central",
            "中央杯", "बीच का कप", "الكأس الوسطى"),
    "choose_owned": ("Flick {name}’s wink at {cell} (stack: {count})",
                     "Lanza la ficha de {name} en {cell} (pila: {count})",
                     "Propulser le jeton de {name} en {cell} (pile : {count})",
                     "{name}s Plättchen auf {cell} schnippen (Stapel: {count})",
                     "Lance a ficha de {name} em {cell} (pilha: {count})",
                     "弹射 {name} 在 {cell} 的弹片（共 {count} 枚）",
                     "{cell} पर {name} की गोटी उछालें (ढेर: {count})",
                     "اقذف قرص {name} في {cell} (عدد الأقراص في الكومة: {count})"),
    "owned_wink": ("{name}’s wink at {cell} (stack: {count})", "Ficha de {name} en {cell} (pila: {count})",
                   "Jeton de {name} en {cell} (pile : {count})", "{name}s Plättchen auf {cell} (Stapel: {count})",
                   "Ficha de {name} em {cell} (pilha: {count})", "{name} 在 {cell} 的弹片（共 {count} 枚）",
                   "{cell} पर {name} की गोटी (ढेर: {count})", "قرص {name} في {cell} (عدد الأقراص في الكومة: {count})"),
    "last_pot": ("{name} potted a wink", "{name} embocó una ficha", "{name} a mis un jeton dans le pot",
                 "{name} versenkte ein Plättchen", "{name} encaçapou uma ficha", "{name} 弹进一枚",
                 "{name} ने एक गोटी कप में डाली", "أدخل {name} قرصًا في الكأس"),
    "last_land": ("{name} landed on {cell}", "{name} cayó en {cell}", "{name} a atterri en {cell}",
                  "{name} landete auf {cell}", "{name} pousou em {cell}", "{name} 落在 {cell}",
                  "{name} की गोटी {cell} पर उतरी", "هبط {name} في {cell}"),
    "last_cover": ("{name} covered a wink on {cell}", "{name} tapó una ficha en {cell}",
                   "{name} a recouvert un jeton en {cell}", "{name} deckte auf {cell} ein Plättchen ab",
                   "{name} cobriu uma ficha em {cell}", "{name} 盖住了 {cell} 的弹片",
                   "{name} ने {cell} पर एक गोटी ढक दी", "غطّى {name} قرصًا في {cell}"),
    "all_potted": ("All four winks in the cup", "Cuatro fichas en la copa", "Quatre jetons dans le pot",
                   "Alle vier Plättchen im Becher", "Quatro fichas na taça", "四枚弹片全部入杯",
                   "चारों गोटियाँ कप में", "الأقراص الأربعة في الكأس"),
    "shot_limit": ("120 shots played", "120 tiros jugados", "120 tirs joués", "120 Schüsse gespielt",
                   "120 tacadas feitas", "已弹射 120 次", "120 शॉट खेले गए", "انتهت الرميات الـ١٢٠"),
    "history": ("Move history", "Historial de jugadas", "Historique des coups", "Zugverlauf",
                "Histórico de jogadas", "走棋记录", "चालों का इतिहास", "سجل اللعب"),
    "match_ended": ("Match ended", "Partida terminada", "Partie terminée", "Partie beendet",
                    "Partida encerrada", "对局结束", "मैच समाप्त", "انتهت المباراة"),
}

INSTRUCTIONS = (
    "Tap a highlighted wink, then tap a marked landing square. You can also drag the selected wink to a legal square. "
    "The centre cup pots it. Match the ● and ◆ symbols to the score, and read the small badge for the stack height.",
    "Toca una ficha resaltada y luego una casilla de destino marcada. También puedes arrastrar la ficha seleccionada a una casilla válida. "
    "La copa central la recibe. Los símbolos ● y ◆ identifican a cada jugador y el número pequeño indica la altura de la pila.",
    "Touchez un jeton en surbrillance, puis une case marquée. Vous pouvez aussi faire glisser le jeton choisi sur une case autorisée. "
    "La case centrale est le pot. Les symboles ● et ◆ correspondent aux scores et le petit nombre indique la hauteur de la pile.",
    "Tippe auf ein markiertes Plättchen und dann auf ein markiertes Zielfeld. Du kannst das gewählte Plättchen auch auf ein gültiges Feld ziehen. "
    "Auf dem Mittelfeld wird es versenkt. ● und ◆ ordnen die Punktestände zu. Die kleine Zahl zeigt die Stapelhöhe.",
    "Toque numa ficha destacada e depois numa casa de destino marcada. Também pode arrastar a ficha selecionada até uma casa válida. "
    "A taça ao centro recebe a ficha. Os símbolos ● e ◆ identificam os jogadores e o número pequeno indica a altura da pilha.",
    "点选高亮的弹片，再点击标出的落点格。也可以把选中的弹片拖到合法格。落在中央格即入杯。"
    "用 ● 和 ◆ 对照比分，小数字表示叠堆中的弹片数。",
    "चमकती गोटी पर टैप करें, फिर चिह्नित खाने पर। आप चुनी हुई गोटी को किसी वैध खाने पर खींचकर भी छोड़ सकते हैं। "
    "बीच के खाने में गोटी कप में जाती है। ● और ◆ को स्कोर से मिलाएँ। छोटा अंक ढेर की ऊँचाई दिखाता है।",
    "اضغط على قرص مميز ثم على خانة هبوط مميزة. يمكنك أيضًا سحب القرص المختار إلى خانة صالحة. "
    "تدخل الأقراص في الكأس عند الوصول إلى الوسط. طابق الرمزين ● و◆ مع النتيجة، واقرأ الرقم الصغير لمعرفة ارتفاع الكومة.",
)
TURN_RULE = (
    "The first seat starts. Turns alternate after each shot, including a pot. A player with every remaining wink covered is skipped.",
    "Empieza el primer jugador. El turno cambia tras cada tiro, incluso si se emboca. Se salta al jugador cuyas fichas restantes estén todas tapadas.",
    "Le premier joueur commence. Le tour change après chaque tir, même si le jeton entre dans le pot. Un joueur passe son tour si tous ses jetons restants sont recouverts.",
    "Der erste Spieler beginnt. Nach jedem Schuss wechselt der Zug, auch beim Versenken. Sind alle übrigen Plättchen eines Spielers bedeckt, setzt er aus.",
    "O primeiro jogador começa. A vez passa depois de cada tacada, mesmo ao encaçapar. Quem tiver todas as fichas restantes cobertas perde a vez.",
    "第一位玩家先手。每次弹射后交换回合，入杯也一样。若一方剩余弹片全部被盖住，则跳过其回合。",
    "पहला खिलाड़ी शुरू करता है। हर शॉट के बाद बारी बदलती है, कप में गोटी जाने पर भी। जिसकी बची हुई सभी गोटियाँ ढकी हैं, उसकी बारी छूट जाती है।",
    "يبدأ اللاعب الأول. ينتقل الدور بعد كل رمية حتى عند إدخال قرص في الكأس. يُتخطّى دور من كانت جميع أقراصه المتبقية مغطاة.",
)


def rebuild(package, source):
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        translation = package["translations"].get(locale)
        strings = english if locale == "en" else translation["client_strings"]
        for key in ("your_move", "waiting_for", "cell_wink"):
            strings.pop(key, None)
        strings.update({key: words[i] for key, words in TEXT.items()})
        if locale == "en":
            package["ui_instructions"] = INSTRUCTIONS[i]
            if not package["rules"].endswith(TURN_RULE[i]):
                package["rules"] += "\n\n" + TURN_RULE[i]
        else:
            translation["game_ui_rules"] = INSTRUCTIONS[i]
            if not translation["game_logic_rules"].endswith(TURN_RULE[i]):
                translation["game_logic_rules"] += "\n\n" + TURN_RULE[i]

    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 600, "height": 801},
        "boards": [
            {"id": "background", "kind": "free", "x": 0, "y": 0, "width": 600, "height": 801,
             "color": "#263b39", "line_color": "#263b39"},
            {"id": "table", "kind": "grid", "x": 20, "y": 157, "width": 560, "height": 560,
             "rows": 7, "columns": 7, "color": "#3c6155", "alternate_color": "#4a6e61", "line_color": "#729486"},
        ],
        "piece_types": {
            "cup_rim": piece("circle", 66, "#e0bd80"),
            "cup": piece("circle", 54, "#203936"),
            "origin": {**piece("rect", 73, "#f1e8cb15"), "border_color": "#e5e1c199"},
            "source": piece("circle", 68, "#f9e8af"),
            "selected": piece("circle", 73, "#fff9e5"),
            "first": {**piece("circle", 58, "#ffcf9d", "#4e3426"), "action_outline": "none", "font_size": 25},
            "second": {**piece("circle", 58, "#9ae8eb", "#25484d"), "action_outline": "none", "font_size": 25},
            "landing": {**piece("rect", 72, "#fff2bd1A"), "border_color": "#fff2bd"},
            "pot_landing": {**piece("rect", 75, "#ffefae33"), "border_color": "#fff6d0"},
            "badge": {**piece("circle", 26, "#213331", "#fff4dc"), "font_size": 19},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
        "motion": {"move_ms": 260},
    }


if __name__ == "__main__":
    path = PACKAGES / "tiddlywinks.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    package["server_code"] = (PACKAGES / "tiddlywinks_rules.js").read_text(encoding="utf-8")
    rebuild(package, (PACKAGES / "tiddlywinks_ui.js").read_text(encoding="utf-8"))
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
