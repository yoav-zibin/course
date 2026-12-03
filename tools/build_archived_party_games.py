"""Rebuild the reveal and ticket tables for archived party games."""
import argparse
import json

from build_archived_abstract_games import LOCALES, PACKAGES, piece

GAMES = ("rock_paper_scissors", "tombola")
TEXT = {
    "board_turn": ("Your turn to draw", "Te toca sacar un número", "À vous de tirer", "Du ziehst die nächste Zahl",
                   "Sua vez de sortear", "轮到你抽号", "नंबर निकालने की आपकी बारी", "دورك لسحب رقم"),
    "board_wait": ("{name} draws next", "{name} saca el siguiente", "{name} tire le prochain numéro",
                   "{name} zieht als Nächstes", "{name} faz o próximo sorteio", "接下来由 {name} 抽号",
                   "अगला नंबर {name} निकालेंगे", "{name} يسحب الرقم التالي"),
    "ticket_prev": ("Previous ticket", "Cartón anterior", "Carton précédent", "Vorherige Karte",
                    "Cartela anterior", "上一张号码卡", "पिछला टिकट", "البطاقة السابقة"),
    "ticket_next": ("Next ticket", "Siguiente cartón", "Carton suivant", "Nächste Karte",
                    "Próxima cartela", "下一张号码卡", "अगला टिकट", "البطاقة التالية"),
    "goal": ("First full row wins", "Gana la primera fila completa", "La première ligne complète gagne",
             "Die erste volle Reihe gewinnt", "A primeira linha completa vence", "先集齐一行即获胜",
             "पहली पूरी पंक्ति जीतती है", "أول صف مكتمل يفوز"),
    "last_ball": ("Latest number: {number}", "Último número: {number}", "Dernier numéro : {number}",
                  "Letzte Zahl: {number}", "Último número: {number}", "最新号码：{number}",
                  "नया नंबर: {number}", "آخر رقم: {number}"),
    "draw_count": ("Numbers drawn: {count}/90", "Números sorteados: {count}/90",
                   "Numéros tirés : {count}/90", "Gezogene Zahlen: {count}/90",
                   "Números sorteados: {count}/90", "已抽号码数：{count}/90",
                   "निकले नंबर: {count}/90", "الأرقام المسحوبة: {count}/90"),
    "row_progress": ("Row {row}: {count} of 5 marked", "Fila {row}: {count} de 5 marcados",
                     "Ligne {row} : {count} sur 5 cochés", "Reihe {row}: {count} von 5 markiert",
                     "Linha {row}: {count} de 5 marcados", "第 {row} 行已标记 {count}/5",
                     "पंक्ति {row}: 5 में से {count} चिह्नित", "الصف {row}: تم تحديد {count} من 5"),
    "shared_win": ("Shared win", "Victoria compartida", "Victoire partagée", "Geteilter Sieg",
                   "Vitória compartilhada", "共同获胜", "साझा जीत", "فوز مشترك"),
    "best_rows": ("Best row on each ticket", "Mejor fila de cada cartón", "Meilleure ligne par carton",
                  "Beste Reihe je Karte", "Melhor linha de cada cartela", "各卡进度最快的一行",
                  "हर टिकट की सबसे आगे की पंक्ति", "أفضل صف في كل بطاقة"),
    "results": ("✓ Winning tickets", "✓ Cartones ganadores", "✓ Cartons gagnants", "✓ Gewinnerkarten",
                "✓ Cartelas vencedoras", "✓ 获胜号码卡", "✓ विजेता टिकट", "✓ البطاقات الفائزة"),
}


def rebuild(kind, package, source):
    tombola = kind == "tombola"
    width, height = (384, 486) if tombola else (620, 431)
    english = package["declarative_ui"]["strings"]
    if tombola:
        for i, locale in enumerate(LOCALES):
            strings = english if locale == "en" else package["translations"][locale]["client_strings"]
            strings.update({key: values[i] for key, values in TEXT.items()})
        types = {
            "ticket": {**piece("rect", 352, "#eee1c4"), "height": 174},
            "winning_ticket": {**piece("rect", 352, "#f6dda7"), "height": 174},
            "ball": {**piece("circle", 58, "#f3d698", "#28322e"), "font_size": 28},
            "number": {**piece("rect", 40, "#faf3e4", "#293d39"), "font_size": 22},
            "hit": {**piece("circle", 40, "#27584b", "#ffffff"), "font_size": 22},
            "latest": {**piece("circle", 40, "#e5aa50", "#262d29"), "font_size": 22},
            "row_progress": {**piece("rect", 60, "#fff8e9", "#293d39"), "height": 34, "font_size": 18},
            "row_complete": {**piece("rect", 60, "#27584b", "#ffffff"), "height": 34, "font_size": 18},
        }
    else:
        types = {
            "jade": {**piece("circle", 127, "#a2cdb8", "#385150"), "font_size": 62},
            "cream": {**piece("circle", 127, "#ebce9f", "#634e61"), "font_size": 62},
        }
    package["declarative_ui"] = {
        "format": "buildplay-ui", "version": 1,
        "viewport": {"width": width, "height": height, **({"camera_controls": True} if tombola else {})},
        "boards": [
            {"id": "table", "kind": "free", "x": 0, "y": 0, "width": width, "height": height,
             "color": "#304743" if tombola else "#35314a", "line_color": "#514960"},
        ],
        "piece_types": types,
        "strings": english,
        "ui_code": f"const WORDS = {json.dumps(english, ensure_ascii=False)};\n\n" + source,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("games", nargs="*", default=list(GAMES))
    args = parser.parse_args()
    for kind in args.games:
        path = PACKAGES / (kind + ".json")
        package = json.loads(path.read_text(encoding="utf-8"))
        rebuild(kind, package, (PACKAGES / f"{kind}_ui.js").read_text(encoding="utf-8"))
        path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
