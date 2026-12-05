const friedrich = gridSpec({ cols: 4, rows: 4, units: [3, 2, 1], limit: 30, title: "board_title" });
const game = defineGame({
  ...friedrich,
  setup(options) {
    const state = friedrich.setup(options);
    state.cell.forEach((unit, cell) => { if (unit) unit.id = cell; });
    return state;
  },
  apply(state, seat, move, random) {
    const attacker = state.cell[move.from];
    const defender = state.cell[move.to];
    friedrich.apply(state, seat, move, random);
    if (attacker) {
      state.last.unit = attacker.id;
      state.last.attack = Boolean(defender);
    }
  },
  panels(state) {
    const [board] = friedrich.panels(state);
    board.items.forEach((item, cell) => {
      if (state.cell[cell]) item.unit = state.cell[cell].id;
    });
    return [board];
  },
});
