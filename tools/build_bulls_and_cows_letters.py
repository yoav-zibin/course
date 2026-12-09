"""Embed the letters game's presentation and authoritative guess list."""
import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1] / "games" / "declarative"
PACKAGE = ROOT / "bulls_and_cows_letters.json"
SOURCE = ROOT / "bulls_and_cows_letters_ui.js"


def main():
    body = json.loads(PACKAGE.read_text(encoding="utf-8"))
    ui = body["declarative_ui"]
    words = json.loads(re.search(r"^const WORDS = (\[.*\]);$", body["server_code"], re.M)[1])
    assert "ABLE" in words
    strings = json.dumps(ui["strings"], ensure_ascii=False)
    ui["ui_code"] = (
        f"const SOURCE_STRINGS = {strings};\n"
        f"const GUESS_WORDS = new Set({json.dumps(words)});\n\n"
        + SOURCE.read_text(encoding="utf-8")
    )
    PACKAGE.write_text(json.dumps(body, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
