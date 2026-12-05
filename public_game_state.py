"""Recognize versions with a public rules-state wire format."""

# Keep this suffix in sync with the package generator and Portal. A declaration
# on its own predates the wire format and cannot authorize bypassing projection.
IDENTITY_VIEW = "\nObject.defineProperty(game, 'viewFor', {value: function (state) { return state; }});\n"


def uses_public_rules_state(all_state_public: bool, server_code: str | None) -> bool:
    return all_state_public is True and bool(server_code and server_code.endswith(IDENTITY_VIEW))
