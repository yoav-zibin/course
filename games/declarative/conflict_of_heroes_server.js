const conflictOfHeroes = gridSpec({ cols: 4, rows: 4, units: [3, 3, 1], limit: 30, title: "board_title" });
const game = defineGame({
  ...conflictOfHeroes,
  setup(options) {
    const state = conflictOfHeroes.setup(options);
    state.cell.forEach((unit, cell) => { if (unit) unit.id = cell; });
    return state;
  },
  apply(state, seat, move, random) {
    const attacker = state.cell[move.from];
    const defender = state.cell[move.to];
    const result = move.pass ? "pass" : !defender ? "step" :
      attacker.s > defender.s ? "capture" : attacker.s === defender.s ? "trade" : "repelled";
    conflictOfHeroes.apply(state, seat, move, random);
    state.last.result = result;
    if (attacker) state.last.unit = attacker.id;
  },
  panels(state) {
    const [board] = conflictOfHeroes.panels(state);
    board.items.forEach((item, cell) => {
      if (state.cell[cell]) item.unit = state.cell[cell].id;
    });
    return [board];
  },
});
