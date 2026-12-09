const CC_HARBOR = 8;
const CC_ROUNDS = 10;
const CC_SUPPLY = [0, 1, 2, 0, 1, 2, 0, 1];
const CC_LANES = CC_SUPPLY.flatMap((_, island) => [
  [island, (island + 1) % CC_HARBOR, false],
  [island, CC_HARBOR, island % 2 === 1],
]);

function ccLegal(state) {
  if (state.winners !== null) return [];
  const seat = state.ply % state.positions.length;
  const at = state.positions[seat];
  const [timber, canvas, spice] = state.cargo[seat];
  const moves = [];
  for (const [a, b, shortcut] of CC_LANES) {
    if (shortcut && !state.rigged[seat]) continue;
    if (at === a) moves.push({action: 'sail', target: b});
    if (at === b) moves.push({action: 'sail', target: a});
  }
  if (at !== CC_HARBOR && state.hideouts[at] === -1 && timber && canvas) {
    moves.push({action: 'build'});
  }
  if (at === CC_HARBOR) {
    if (timber && spice) moves.push({action: 'deliver'});
    if (!state.rigged[seat] && canvas >= 2) moves.push({action: 'rig'});
    state.cargo[seat].forEach((count, give) => {
      if (count < 2) return;
      for (let take = 0; take < 3; take++) {
        if (take !== give) moves.push({action: 'trade', give, take});
      }
    });
  }
  return moves;
}

function ccScore(state, seat) {
  return state.hideouts.filter(owner => owner === seat).length * 2 + state.deliveries[seat] * 3;
}
