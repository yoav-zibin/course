// Older pinned versions can declare public gameplay while still deriving
// presentation data in their server callback.
const identityView = "\nObject.defineProperty(game, 'viewFor', {value: function (state) { return state; }});\n";

export function usesPublicRulesState(
  game: {all_state_public?: boolean; public_rules_state?: boolean; server_code?: string},
): boolean {
  return game.all_state_public === true &&
    (game.public_rules_state === true || game.server_code?.endsWith(identityView) === true);
}

export function requiresPassAndPlayHandoff(game?: {all_state_public?: boolean; pass_and_play_handoff?: boolean}): boolean {
  return game?.all_state_public !== true && game?.pass_and_play_handoff !== false;
}
