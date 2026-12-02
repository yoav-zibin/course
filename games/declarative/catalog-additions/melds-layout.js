function rank(tile) { return tile % 12 + 1; }
function suit(tile) { return Math.floor(tile / 12); }

function meldPoints(tiles, bonus) {
  const values = tiles.map(rank).sort((a,b) => a - b);
  const suits = new Set(tiles.map(suit)).size;
  const group = values[0] === values[2] && suits === 3;
  const run = suits === 1 && values[1] === values[0] + 1 && values[2] === values[1] + 1;
  if (!run && !group) return 0;
  return (group ? 4 : 3) + (values.includes(bonus) ? 2 : 0);
}

