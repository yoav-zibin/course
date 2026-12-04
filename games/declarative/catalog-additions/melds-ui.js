const symbols = ['◆', '●', '▲', '■'];
const accent = '#13624f';

function tileLabel(tile) {
  return symbols[suit(tile)] + ' ' + rank(tile);
}

function displayTile(tile, board, x, y) {
  return piece('tile_' + tile, 'color' + suit(tile), board, x, y, tileLabel(tile), {actions: []});
}

function moveId(move) {
  return move.tiles.length ? 'meld_' + move.tiles.join('_') : 'draw';
}

function moveLabel(move, state, t) {
  if (!move.tiles.length) {
    return state.hand.length === 9
      ? t('draw_replace', {tile: tileLabel(state.hand[0])})
      : t('draw_tile');
  }
  const kind = suit(move.tiles[0]) === suit(move.tiles[1]) ? 'play_run' : 'play_group';
  return t(kind, {tiles: move.tiles.map(tileLabel).join('  '), count: meldPoints(move.tiles, state.bonus)});
}

const gameUI = {
  reduce(message) {
    const frame = messageState(message);
    const state = frame.view || frame.state;
    const t = translate(frame);
    const active = canInteract(frame) && frame.acting_for_player_index === state.turn;
    const finished = frame.status === 'over' || state.winner !== null;
    const moves = active && !finished ? state.legal : [];
    const seated = Number.isInteger(frame.my_player_index);
    let headline = status(state, t);
    if (finished && state.winner === null) headline = t('ended_early');
    else if (!finished && frame.replay) headline = t('replay_turn', {n: state.turn + 1});
    else if (moves.length) headline = t('your_turn', {n: state.turn + 1});

    let goal = t('goal');
    if (state.winner !== null) goal = t(state.remaining ? 'target_reached' : 'stock_empty');

    const labels = [
      text('turn', headline, 12, 8, 25, moves.length || finished ? accent : foreground),
      text('goal', goal, 12, 41, 18, muted),
      text('bonus', t('bonus', {n: state.bonus}), 12, 127, 19, accent),
      text('remaining', t('stock', {n: state.remaining}), 199, 127, 19),
      text('rack', seated ? t('rack_seat', {n: frame.my_player_index + 1}) : t('private_racks'), 12, 163, 19),
      text('last', state.last ? t('last', {n: state.last.seat + 1, count: state.last.points}) : t('no_meld'), 12, 307, 19),
    ];
    state.scores.forEach((score, seat) => {
      const x = 12 + (seat % 2) * 187;
      const y = 72 + Math.floor(seat / 2) * 25;
      const highlighted = seat === (finished ? state.winner : state.turn);
      labels.push(text('score_' + seat, t('score_count', {n: seat + 1, count: score, tiles: state.counts[seat]}),
        x, y, 17, highlighted ? accent : foreground));
    });
    const pieces = state.hand.map((tile, index) => displayTile(tile, 'rack',
      42 + 71 * (index % 5), 29 + 51 * Math.floor(index / 5)));
    if (!state.hand.length && seated) labels.push(text('empty', t('empty_rack'), 23, 228, 19, muted));

    if (state.last) {
      state.last.tiles.forEach((tile, index) => pieces.push(displayTile(tile, 'last', 42 + 71 * index, 27)));
    }

    const previous = frame.presentation_history?.find(item => item.move_count === frame.move_count - 1)?.view;
    if (previous?.remaining === state.remaining + 1 && Number.isInteger(frame.last_move_player_index)) {
      labels.push(text('draw_feedback', t('drew_tile', {n: frame.last_move_player_index + 1}), 12, 393, 18, muted));
    }
    if (moves.length === 1 && !moves[0].tiles.length) {
      labels.push(text('draw_hint', t('no_legal_meld'), 12, 419, 18, accent));
    }
    const controls = moves.map(move => button(moveId(move), moveLabel(move, state, t)));
    const output = {scene: {pieces, labels, controls}, local_state: {}};
    const move = moves.find(option => moveId(option) === tapped(message));
    if (move) output.make_move = move;
    return output;
  },
};
