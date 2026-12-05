"""Rebuild the archived 3×3-box Dots and Boxes presentation."""
import json
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "games" / "declarative"


def main():
    path = DEST / "dots_boxes_3x3.json"
    package = json.loads(path.read_text(encoding="utf-8"))
    presentation = package["declarative_ui"]
    source = (DEST / "dots_boxes_3x3_ui.js").read_text(encoding="utf-8")
    strings = json.dumps(presentation["strings"], ensure_ascii=False)
    presentation["ui_code"] = f"const SOURCE_STRINGS = {strings};\n{source}"
    path.write_text(json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
