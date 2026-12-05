"""Regenerate Gettysburg's board presentation and localized interface."""

import json

from build_battle_cry import PACKAGES, PUBLIC_PROJECTION, rebuild as build_grid_tactics

INSTRUCTIONS = {
    "en": "Select a highlighted unit, then select a marked square. The markers preview the result of moving or attacking. Select the same unit again to clear your choice.",
    "es": "Selecciona una unidad resaltada y luego una casilla marcada. Las marcas anticipan el resultado del movimiento o del ataque. Vuelve a seleccionar la misma unidad para cancelar.",
    "fr": "Sélectionnez une unité en surbrillance, puis une case marquée. Les marques indiquent le résultat du déplacement ou de l’attaque. Sélectionnez de nouveau la même unité pour annuler.",
    "de": "Wähle eine hervorgehobene Einheit und dann ein markiertes Feld. Die Markierungen zeigen das Ergebnis einer Bewegung oder eines Angriffs. Wähle dieselbe Einheit erneut, um die Auswahl aufzuheben.",
    "pt": "Selecione uma unidade destacada e depois uma casa marcada. As marcas indicam o resultado do movimento ou do ataque. Selecione a mesma unidade novamente para cancelar.",
    "zh": "先选择高亮的单位，再选择标记的格子。标记会预告移动或攻击的结果。再次选择同一单位可取消选择。",
    "hi": "हाइलाइट की गई इकाई चुनें, फिर किसी चिह्नित खाने को चुनें। निशान चाल या हमले का नतीजा दिखाते हैं। चयन हटाने के लिए उसी इकाई को फिर चुनें।",
    "ar": "اختر وحدة مميزة ثم اختر مربعًا عليه علامة. توضح العلامات نتيجة التحرك أو الهجوم. اختر الوحدة نفسها مرة أخرى لإلغاء الاختيار.",
}


def rebuild(package):
    # The two games use the same unit tokens, combat previews, and board styles.
    build_grid_tactics(package)
    viewport = {"width": 384, "height": 584}
    presentation = package["declarative_ui"]
    presentation["viewport"] = viewport
    presentation["boards"][0].update(viewport)
    strings = json.dumps(presentation["strings"], ensure_ascii=False)
    source = (PACKAGES / "gettysburg_ui.js").read_text()
    _, marker, projection = presentation["ui_code"].partition(PUBLIC_PROJECTION)
    presentation["ui_code"] = f"const WORDS = {strings};\n\n{source}{marker}{projection}"
    package["all_state_public"] = True
    package["ui_instructions"] = INSTRUCTIONS["en"]
    for locale, bundle in package["translations"].items():
        bundle["game_ui_rules"] = INSTRUCTIONS[locale]


if __name__ == "__main__":
    path = PACKAGES / "gettysburg.json"
    package = json.loads(path.read_text())
    rebuild(package)
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n")
