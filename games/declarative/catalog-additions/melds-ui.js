const symbols = ['◆', '●', '▲', '■'];
function tileLabel(tile) {
  return symbols[suit(tile)] + ' ' + rank(tile);
}

function moveId(move) {
  return move.tiles.length ? 'meld_' + move.tiles.join('_') : 'draw';
}

const gameUI = {
  reduce(message) {
    const frame = messageState(message);
    const state = frame.view || frame.state;
    const t = translate(frame);
    const moves = canInteract(frame) ? state.legal : [];
    const labels = [
      text('turn', status(state, t), 18, 12, 26),
      text('bonus', t('bonus', {n: state.bonus}), 18, 51, 20),
      text('remaining', t('stock', {n: state.remaining}), 18, 80, 18, muted),
      text('rack', t('rack'), 18, 157, 19),
      text('last', state.last ? t('last', {n: state.last.seat + 1, count: state.last.points}) : t('no_meld'), 18, 284, 19),
    ];
    state.scores.forEach((score, seat) => {
      const x = 18 + (seat % 2) * 229;
      const y = 111 + Math.floor(seat / 2) * 26;
      labels.push(text('score_' + seat, t('score_count', {n: seat + 1, count: score, tiles: state.counts[seat]}),
        x, y, 16));
    });
    const pieces = state.hand.map((tile, index) => piece('tile_' + tile, 'color' + suit(tile), 'rack',
      24 + 48 * index, 29, tileLabel(tile)));
    if (state.last) {
      state.last.tiles.forEach((tile, index) => pieces.push(piece('played_' + tile, 'color' + suit(tile),
        'last', 24 + 48 * index, 29, tileLabel(tile))));
    }
    const controls = moves.map(move => button(moveId(move), move.tiles.length
      ? move.tiles.map(tileLabel).join('   ') + '   +' + meldPoints(move.tiles, state.bonus)
      : t('draw_tile')));
    const output = {scene: {pieces, labels, controls}, local_state: {}};
    const move = moves.find(option => moveId(option) === tapped(message));
    if (move) output.make_move = move;
    return output;
  },
};
