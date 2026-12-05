"""Rebuild collection boards for archived spinner and dice games."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

GAMES = {
    "cootie": ("cootie", [1, 1, 2, 2, 1, 6]),
    "hi_ho_cherry_o": ("cherries", []),
    "pretty_pretty_princess": ("princess", [1, 2, 1, 1, 1, 1]),
}
PARTS = {
    "cootie": (
        ("Body", "Cuerpo", "Corps", "Körper", "Corpo", "身体", "शरीर", "الجسم"),
        ("Head", "Cabeza", "Tête", "Kopf", "Cabeça", "头", "सिर", "الرأس"),
        ("Antennae", "Antenas", "Antennes", "Fühler", "Antenas", "触角", "स्पर्शक", "قرون الاستشعار"),
        ("Eyes", "Ojos", "Yeux", "Augen", "Olhos", "眼睛", "आँखें", "العينان"),
        ("Snout", "Trompa", "Trompe", "Rüssel", "Tromba", "口器", "सूंड", "الخرطوم"),
        ("Legs", "Patas", "Pattes", "Beine", "Pernas", "腿", "पैर", "الأرجل"),
    ),
    "princess": (
        ("Ring", "Anillo", "Bague", "Ring", "Anel", "戒指", "अंगूठी", "الخاتم"),
        ("Earrings", "Pendientes", "Boucles", "Ohrringe", "Brincos", "耳环", "बालियाँ", "الأقراط"),
        ("Necklace", "Collar", "Collier", "Kette", "Colar", "项链", "हार", "العقد"),
        ("Bracelet", "Pulsera", "Bracelet", "Armband", "Pulseira", "手链", "कंगन", "السوار"),
        ("Crown", "Corona", "Couronne", "Krone", "Coroa", "王冠", "मुकुट", "التاج"),
        ("Black ring", "Anillo negro", "Bague noire", "Schwarzer Ring", "Anel preto", "黑戒指", "काली अंगूठी", "الخاتم الأسود"),
    ),
}
LAST = ("Last result · {name}", "Último resultado · {name}", "Dernier résultat · {name}", "Letztes Ergebnis · {name}",
        "Último resultado · {name}", "上次结果 · {name}", "पिछला नतीजा · {name}", "آخر نتيجة · {name}")


CHERRY_WORDS = {
    "collection_last": ("Last spin · {name}", "Último giro · {name}", "Dernier tour · {name}", "Letzter Dreh · {name}", "Último giro · {name}", "上次转盘 · {name}", "पिछला घुमाव · {name}", "آخر دورة · {name}"),
    "cherry_turn": ("{name}’s turn", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug", "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "cherry_your_turn": ("Your turn · {name}", "Tu turno · {name}", "À vous · {name}", "Du bist dran · {name}", "Sua vez · {name}", "轮到你 · {name}", "आपकी बारी · {name}", "دورك · {name}"),
    "cherry_ended": ("Match ended", "Partida terminada", "Partie terminée", "Partie beendet", "Partida encerrada", "对局结束", "मैच समाप्त", "انتهت المباراة"),
    "cherry_goal": ("First to 10 cherries wins!", "¡Gana quien junte 10 cerezas!", "10 cerises pour gagner !", "10 Kirschen für den Sieg!", "Quem juntar 10 cerejas ganha!", "先收集 10 颗樱桃就赢了！", "10 चेरी पहले जुटाकर जीतें!", "أول من يجمع 10 حبات كرز يفوز!"),
    "cherry_buckets": ("Cherries in each bucket", "Cerezas en cada cubo", "Cerises dans chaque seau", "Kirschen in jedem Eimer", "Cerejas em cada balde", "每个桶里的樱桃", "हर बाल्टी में चेरी", "الكرز في كل دلو"),
    "cherry_pick": ("Pick {n}", "Recoge {n}", "Cueillez {n}", "{n} pflücken", "Colha {n}", "摘 {n} 颗", "{n} तोड़ें", "اقطف {n}"),
    "cherry_bird": ("Bird", "Pájaro", "Oiseau", "Vogel", "Pássaro", "小鸟", "चिड़िया", "طائر"),
    "cherry_dog": ("Dog", "Perro", "Chien", "Hund", "Cão", "小狗", "कुत्ता", "كلب"),
    "cherry_spill": ("Spilled bucket", "Cubo volcado", "Seau renversé", "Eimer umgekippt", "Balde virado", "桶翻了", "बाल्टी उलट गई", "انقلب الدلو"),
    "cherry_result": ("{face} · {delta}", "{face} · {delta}", "{face} · {delta}", "{face} · {delta}", "{face} · {delta}", "{face} · {delta}", "{face} · {delta}", "{face} · {delta}"),
}


def rebuild_cherry_o(package):
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        for obsolete in ("pos_label", "your_move", "waiting_for"):
            strings.pop(obsolete, None)
        strings.update({key: versions[i] for key, versions in CHERRY_WORDS.items()})
    source = (PACKAGES / "hi_ho_cherry_o_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 384, "height": 394},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 384, "height": 394,
             "color": "#202e29", "line_color": "#202e29"},
        ],
        "piece_types": {
            "bucket": {**piece("rect", 352, "#304338"), "height": 58, "border_color": "#61776a"},
            "active_bucket": {**piece("rect", 352, "#48553c"), "height": 58, "border_color": "#f3d880"},
            "filled": {**piece("circle", 18, "#f47d86"), "border_color": "#ffd0c9"},
            "blank": {**piece("circle", 18, "#202e29"), "border_color": "#90aa99"},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


PRINCESS_WORDS = {
    "collection_last": ("Last spin · {name}", "Último giro · {name}", "Dernier résultat · {name}", "Letzter Dreh · {name}", "Último giro · {name}", "上次转盘 · {name}", "पिछला नतीजा · {name}", "آخر دورة · {name}"),
    "princess_turn": ("{name}’s turn", "Turno de {name}", "Au tour de {name}", "{name} ist am Zug", "Vez de {name}", "轮到 {name}", "{name} की बारी", "دور {name}"),
    "princess_ended": ("Match ended", "Partida terminada", "Partie terminée", "Partie beendet", "Partida encerrada", "对局结束", "मैच समाप्त", "انتهت المباراة"),
    "princess_goal": ("Collect all 6 pieces to win", "Reúne las 6 piezas para ganar", "Réunis les 6 bijoux pour gagner", "Sammle alle 6 Schmuckstücke", "Junte as 6 peças para vencer", "集齐 6 件饰品即可获胜", "जीतने के लिए सभी 6 गहने जुटाएँ", "اجمع قطع الحلي الست لتفوز"),
    "princess_penalty": ("The black ring blocks a win", "El anillo negro impide ganar", "La bague noire empêche de gagner", "Der schwarze Ring verhindert den Sieg", "O anel preto impede a vitória", "戴着黑戒指时无法获胜", "काली अंगूठी जीतने नहीं देती", "الخاتم الأسود يمنع الفوز"),
    "princess_earring": ("Earring", "Pendiente", "Boucle d’oreille", "Ohrring", "Brinco", "耳环", "बाली", "قرط"),
    "princess_return": ("Black ring return", "Devolución del anillo negro", "Retour de la bague noire", "Schwarzen Ring zurückgeben", "Devolução do anel preto", "归还黑戒指", "काली अंगूठी की वापसी", "إرجاع الخاتم الأسود"),
    "princess_sparkle": ("Sparkle · next missing piece", "Brillo · siguiente pieza que falte", "Éclat · prochain bijou manquant", "Glitzer · nächstes fehlendes Stück", "Brilho · próxima peça que faltar", "闪耀 · 下一件缺少的饰品", "चमक · अगला बाकी गहना", "بريق · قطعة الحلي الناقصة التالية"),
}

PRINCESS_INSTRUCTIONS = (
    "Select Spin on your turn. The result is applied automatically. Each card shows the pieces collected out of six. "
    "A black-ring label means that player cannot win yet.",
    "Selecciona Girar en tu turno. El resultado se aplica automáticamente. Cada tarjeta muestra cuántas de las seis piezas ha reunido el jugador. Si aparece el anillo negro, ese jugador aún no puede ganar.",
    "Sélectionne Tourner à ton tour. Le résultat est appliqué automatiquement. Chaque fiche indique combien de bijoux sur six ont été réunis. La mention Bague noire signale que le joueur ne peut pas encore gagner.",
    "Wähle Drehen, wenn du am Zug bist. Das Ergebnis wird automatisch angewendet. Jede Karte zeigt, wie viele der sechs Schmuckstücke gesammelt wurden. Wer den schwarzen Ring trägt, kann noch nicht gewinnen.",
    "Selecione Girar na sua vez. O resultado é aplicado automaticamente. Cada cartão mostra quantas das seis peças foram reunidas. Quem estiver com o anel preto ainda não pode vencer.",
    "轮到你时选择“转盘”。结果会自动生效。每张卡片显示已收集的饰品数，总共六件。标有黑戒指的玩家暂时无法获胜。",
    "अपनी बारी पर घुमाएँ चुनें। नतीजा अपने आप लागू होता है। हर कार्ड बताता है कि छह में से कितने गहने जुटाए गए हैं। काली अंगूठी वाला खिलाड़ी अभी जीत नहीं सकता।",
    "اختر «أدِر» في دورك. تُطبَّق النتيجة تلقائيًا. تعرض كل بطاقة عدد قطع الحلي التي جُمعت من أصل ست. من يرتدي الخاتم الأسود لا يمكنه الفوز بعد.",
)


def rebuild_princess(package):
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        for obsolete in ("pos_label", "your_move", "waiting_for"):
            strings.pop(obsolete, None)
        strings.update({key: versions[i] for key, versions in PRINCESS_WORDS.items()})
        if locale != "en":
            package["translations"][locale]["game_ui_rules"] = PRINCESS_INSTRUCTIONS[i]
    package["ui_instructions"] = PRINCESS_INSTRUCTIONS[0]
    source = (PACKAGES / "pretty_pretty_princess_ui.js").read_text(encoding="utf-8")
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 384, "height": 418},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 384, "height": 418,
             "color": "#292238", "line_color": "#292238"},
        ],
        "piece_types": {
            "card": {**piece("rect", 360, "#382c48"), "height": 72, "border_color": "#776888"},
            "active_card": {**piece("rect", 360, "#4b3558"), "height": 72, "border_color": "#ffe0a6"},
            "blank": {**piece("rect", 32, "#2c2338", "#e0cbec"), "height": 21, "font_size": 14},
            "partial": {**piece("rect", 32, "#cba5ed", "#2c2338"), "height": 21, "font_size": 14},
            "filled": {**piece("rect", 32, "#ffe0a6", "#2c2338"), "height": 21, "font_size": 14},
        },
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def rebuild(kind, package, source):
    if kind == "hi_ho_cherry_o":
        rebuild_cherry_o(package)
        return
    if kind == "pretty_pretty_princess":
        rebuild_princess(package)
        return
    mode, caps = GAMES[kind]
    settings = {"kind": mode, "caps": caps}
    english = package["declarative_ui"]["strings"]
    for i, locale in enumerate(LOCALES):
        strings = english if locale == "en" else package["translations"][locale]["client_strings"]
        strings["collection_last"] = LAST[i]
        strings.update({f"collection_part_{j}": label[i] for j, label in enumerate(PARTS.get(mode, ()))})
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": 620, "height": 577},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": 620, "height": 577,
             "color": "#30374d", "line_color": "#30374d"},
        ],
        "piece_types": {
            "panel": {**piece("rect", 272, "#44536a"), "height": 197, "border_color": "#7c879a"},
            "filled": {**piece("circle", 40, "#f2cc81", "#352e42"), "font_size": 15},
            "partial": {**piece("circle", 40, "#8fd1b7", "#203c3b"), "font_size": 15},
            "blank": {**piece("circle", 40, "#606b84", "#f2e9d5"), "font_size": 15},
            "blocked": {**piece("circle", 40, "#231f2f", "#f5a9ac"), "font_size": 19},
            "rolled": {**piece("rect", 43, "#efd199", "#322c40"), "font_size": 22},
        },
        "strings": english,
        "ui_code": f"const BOARD = {json.dumps(settings)};\n"
                   f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    source = (PACKAGES / "archived_collection_ui.js").read_text(encoding="utf-8")
    for kind in args.games:
        if kind not in GAMES:
            parser.error(f"Unknown game: {kind}")
        path = PACKAGES / f"{kind}.json"
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, source)
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
