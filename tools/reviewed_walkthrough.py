"""Preserve a game's authored lesson when rebuilding its other package fields."""

import json
from pathlib import Path


def walkthrough_strings(source: dict, locale: str) -> dict:
    translated = source["translations"][locale]["tutorial_strings"]
    return {step["text"]: translated[step["text"]] for step in source["walkthrough"]["steps"] if step.get("text")}


def include_reviewed_walkthrough(payload: dict, source_path: Path) -> dict:
    source = json.loads(source_path.read_text(encoding="utf-8"))
    payload["walkthrough"] = source["walkthrough"]
    for locale, translation in payload["translations"].items():
        translation["tutorial_strings"].update(walkthrough_strings(source, locale))
    return payload
