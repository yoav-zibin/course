function pawnCell(side, step, index) {
  if (step < 0) return rotatePoint([1.7 + 2.45 * (index % 2), 1.7 + 2.45 * Math.floor(index / 2)], side);
  if (step > 50) return rotatePoint([step - 50, 7], side);
  return track[trackIndex(side, step)];
}

const gameUI = {
  reduce(message) {
    const frame = messageState(message);
    const state = frame.view || frame.state;
    const t = translate(frame);
    const moves = canInteract(frame) ? state.legal : [];
    const activePawns = new Set(moves.map(move => move.pawn));
    const groups = new Map();
    state.pawns.forEach((pawns, seat) => pawns.forEach((step, index) => {
      const position = pawnCell(state.sides[seat], step, index);
      const key = position.join(',');
      if (!groups.has(key)) groups.set(key, {position, pawns: []});
      groups.get(key).pawns.push({seat, index});
    }));
    const pieces = [piece('die', 'die', 'status', 24, 24, '', {die_value: state.die})];
    for (const {position: [x, y], pawns} of groups.values()) {
      pawns.forEach(({seat, index}, place) => {
        const playable = seat === state.turn && activePawns.has(index);
        const column = pawns.length <= 4 ? place % 2 : place % 4;
        const row = Math.floor(place / (pawns.length <= 4 ? 2 : 4));
        const offsetX = pawns.length > 1 ? (column - (pawns.length <= 4 ? 0.5 : 1.5)) * 9 : 0;
        const offsetY = pawns.length > 1 ? (row - (Math.ceil(pawns.length / (pawns.length <= 4 ? 2 : 4)) - 1) / 2) * 9 : 0;
        pieces.push(piece('pawn_' + seat + '_' + index, 'pawn' + state.sides[seat], 'main',
          15 + 30 * x + offsetX, 15 + 30 * y + offsetY, index + 1, {
            scale: pawns.length > 1 ? (pawns.length > 4 ? 0.38 : 0.60) : 1,
            actions: playable ? ['tap'] : [], z: playable ? 2 : 1,
            aria_label: t('pawn', {n: index + 1}),
          }));
      });
    }
    const controls = moves.map(({pawn}) => button('move_' + pawn,
      pawn < 0 ? t('pass') : t('move_pawn', {n: pawn + 1})));
    const labels = [
      text('turn', status(state, t), 77, 22, 24),
      text('die_value', t('rolled', {n: state.die}), 77, 51, 17, muted),
    ];
    state.pawns.forEach((pawns, seat) => labels.push(text('home_' + seat,
      t('home', {n: seat + 1, count: pawns.filter(step => step === finish).length}),
      22 + (seat % 2) * 229, 545 + 26 * Math.floor(seat / 2), 17)));
    const output = {scene: {pieces, controls, labels}, local_state: {}};
    const id = tapped(message);
    const selected = moves.find(({pawn}) => id === 'move_' + pawn || id === 'pawn_' + state.turn + '_' + pawn);
    if (selected) output.make_move = selected;
    return output;
  },
};
