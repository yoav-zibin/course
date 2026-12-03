const SIZE = 5;
const CELL = 64;
const COLORS = ['#9fd1ff', '#ff9b9b'];
const MARKS = ['●', '▲'];

function touchesOpponent(board, cell, seat) {
  const col = cell % SIZE;
  const opponent = 1 - seat;
  return board[cell - SIZE] === opponent || board[cell + SIZE] === opponent ||
    (col > 0 && board[cell - 1] === opponent) ||
    (col < SIZE - 1 && board[cell + 1] === opponent);
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const winner = view.winner;
    const over = state.status === 'over' || winner === 0 || winner === 1;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(state.acting_for_player_index);
    const legal = new Set(active ? view.legal : []);
    const words = {...WORDS, ...state.strings};
    const t = (key, parts = {}) =>
      words[key].replace(/\{(\w+)\}/g, (_, name) => parts[name]);
    const square = cell => 'ABCDE'[cell % SIZE] + (Math.floor(cell / SIZE) + 1);
    const colorName = seat => t(seat === 0 ? 'blue' : 'red');
    const scene = {pieces: [], targets: [], labels: []};
    const label = (id, text, x, y, font_size, color = '#f1f5fb') =>
      scene.labels.push({id, text, x, y, font_size, color});

    let recent = null;
    if (previous?.board && previous.move_count === state.move_count &&
        board.every((value, i) => value === previous.board[i])) {
      recent = previous.recent;
    } else if (previous && previous.move_count + 1 === state.move_count) {
      const changed = board.flatMap((value, cell) => value !== previous.board[cell] ? [cell] : []);
      if (changed.length === 1 && previous.board[changed[0]] === -1 && board[changed[0]] >= 0) {
        recent = changed[0];
      }
    }

    const seat = over ? winner : turn;
    const hasColor = seat === 0 || seat === 1;
    const color = hasColor ? colorName(seat) : '';
    const name = state.players?.[seat]?.name;
    const status = over
      ? (name ? t('board_wins', {name}) : hasColor ? t('board_wins', {name: color}) : t('board_finished'))
      : state.replay ? t('history')
      : active ? t('board_turn')
      : name ? t('board_wait', {name}) : '';
    if (status) label('status', status, 22, 13, 24);
    if (hasColor) label('color', MARKS[seat] + '  ' + color, 22, 47, 21, COLORS[seat]);
    if (over && hasColor) {
      label('hint', t('no_moves', {color: colorName(1 - winner)}), 22, 77, 17);
    } else if (active) {
      label('hint', t('place_hint'), 22, 77, 17);
    }

    for (let i = 0; i < SIZE; i++) {
      label('column_' + i, 'ABCDE'[i], 52 + CELL * i, 109, 14);
      label('row_' + i, String(i + 1), 13, 154 + CELL * i, 14);
    }
    for (let cell = 0; cell < SIZE * SIZE; cell++) {
      const position = {x: 57 + CELL * (cell % SIZE), y: 162 + CELL * Math.floor(cell / SIZE)};
      const owner = board[cell];
      const occupied = owner === 0 || owner === 1;
      const available = legal.has(cell);
      const blocked = !over && !occupied && (turn === 0 || turn === 1) &&
        touchesOpponent(board, cell, turn);
      const tile = available ? 'legal' : 'empty';
      const text = available ? '·' : blocked ? '×' : '';
      scene.pieces.push({id: 'tile_' + cell, type: tile, board: 'board', position, text, actions: [],
        ...(blocked ? {aria_label: t('blocked_at', {square: square(cell)})} : {})});
      if (occupied) {
        if (recent === cell) {
          scene.pieces.push({id: 'recent', type: 'recent', board: 'board', position, actions: []});
        }
        scene.pieces.push({id: 'mark_' + cell, type: owner === 0 ? 'blue' : 'red', board: 'board',
          position, text: MARKS[owner], actions: [],
          aria_label: t('piece_at', {color: colorName(owner), square: square(cell)})});
      }
      if (available) {
        scene.targets.push({id: 'point_' + cell, board: 'board', position,
          hit_area: {x: -31, y: -31, width: 62, height: 62},
          aria_label: t('play_at', {square: square(cell)}), color: '#00000000'});
      }
    }
    if (!over) label('edge_rule', t('edge_rule'), 22, 464, 16, '#bdcce1');

    const click = message.event?.type === 'tap' && /^point_(\d+)$/.exec(message.event.id);
    const result = {scene, local_state: {board, move_count: state.move_count, recent}};
    if (click && legal.has(Number(click[1]))) result.make_move = {cell: Number(click[1])};
    return result;
  }
};
