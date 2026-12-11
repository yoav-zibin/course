"""The opt-in scene typeface at the portable boundary.

The same fixture drives the portal's validation, so a game cannot be accepted
by one side and refused by the other. Which real face a family becomes is the
host's, covered in frontends/portal/tests/fonts.test.ts.
"""
import json
from pathlib import Path

import pytest

from game_platform.declarative_ui import DeclarativeUIError, validate_spec
from game_platform.tests.test_declarative_ui import spec

CASES = json.loads(
    (Path(__file__).parent / "fixtures/declarative/font-cases.json").read_text())


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_font_cases_validate_like_the_portal(case):
    candidate = spec()
    if "font" in case:
        candidate["font"] = case["font"]
    if case["valid"]:
        assert validate_spec(candidate) == candidate
    else:
        with pytest.raises(DeclarativeUIError):
            validate_spec(candidate)
