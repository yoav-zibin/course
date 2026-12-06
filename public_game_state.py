"""Validate and recognize versions with a public rules-state wire format."""
import re

from game_platform.game_logic import GameLogic, GameLogicError

# Keep this suffix in sync with the package generator and Portal. A declaration
# on its own predates the wire format and cannot authorize bypassing projection.
IDENTITY_VIEW = "\nObject.defineProperty(game, 'viewFor', {value: function (state) { return state; }});\n"


def uses_public_rules_state(all_state_public: bool, server_code: str | None, *, verified: bool = False) -> bool:
    return all_state_public is True and (verified is True or bool(server_code and server_code.endswith(IDENTITY_VIEW)))


# Accept a direct return of the first parameter. Avoid running the callback on
# sample states, which cannot establish identity on states outside the samples.
_IDENTIFIER = r"[$a-zA-Z_][$a-zA-Z0-9_]*"
_PARAMETERS = rf"(?P<parameters>{_IDENTIFIER}(?:\s*,\s*{_IDENTIFIER})*)\s*,?"
_FUNCTION = re.compile(rf"(?:function(?:\s+{_IDENTIFIER})?|viewFor)\s*\(\s*{_PARAMETERS}\s*\)\s*(?P<body>.+)", re.S)
_ARROW = re.compile(rf"(?:\(\s*{_PARAMETERS}\s*\)|(?P<single>{_IDENTIFIER}))\s*=>\s*(?P<body>.+)", re.S)


def verify_public_view(server_code: str) -> None:
    """Raise unless viewFor is absent or directly returns the unmodified state."""
    logic = GameLogic(server_code, game_schemas={"state": True, "move": True, "view": True})
    source = logic.view_for_source()
    if source is None:
        return
    if isinstance(source, str):
        callback = re.sub(r"/\*[\s\S]*?\*/|//[^\r\n\u2028\u2029]*",
                          lambda match: "\n" if re.search(r"[\r\n\u2028\u2029]", match[0]) else " ",
                          source).strip()
        function = _FUNCTION.fullmatch(callback)
        arrow = _ARROW.fullmatch(callback) if function is None else None
        declaration = function or arrow
        if declaration:
            parameters = declaration["parameters"] or declaration.groupdict().get("single")
            names = [name.strip() for name in parameters.split(",")]
            state = re.escape(names[0])
            value = rf"(?:{state}|\(\s*{state}\s*\))"
            body = declaration["body"]
            if len(set(names)) != len(names):
                raise GameLogicError("Public games must omit viewFor or return the state directly")
            if re.fullmatch(rf"\{{\s*return(?=[ \t(])[ \t]*{value}\s*;?\s*\}}", body):
                return
            if arrow and re.fullmatch(value, body):
                return
    raise GameLogicError("Public games must omit viewFor or return the state directly")
