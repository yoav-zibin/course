const COLUMNS = 'ABCDEFGHIJKLMNO';
const SIZE = COLUMNS.length;
const STEP = 34;
const LEFT = 40;
const TOP = 104;
const BOARD_TOP = 82;
const STONES = ['gold', 'teal'];
const COLORS = ['#f3d49a', '#8bd1c9'];
const AXES = [[0, 1], [1, 0], [1, 1], [1, -1]];

function coordinate(cell) {
  return COLUMNS[cell % SIZE] + (Math.floor(cell / SIZE) + 1);
}

function winningCells(view) {
  const cells = new Uint8Array(view.board.length);
  for (const cell of view.winLine) cells[cell] = 1;
  const last = view.last;
  if (view.winner == null || view.winner < 0 || last == null) return cells;

  // The rules report the first winning line. A single stone can complete several.
  const row = Math.floor(last / SIZE);
  const column = last % SIZE;
  const stone = view.winner + 1;
  for (const [dr, dc] of AXES) {
    const line = [last];
    for (const sign of [-1, 1]) {
      let r = row + dr * sign;
      let c = column + dc * sign;
      while (r >= 0 && r < SIZE && c >= 0 && c < SIZE && view.board[r * SIZE + c] === stone) {
        line.push(r * SIZE + c);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (line.length >= 5) for (const cell of line) cells[cell] = 1;
  }
  return cells;
}

const gameUI = {
  reduce(message) {
    const isEvent = message.type === 'ui_event';
    const state = isEvent ? message.state_changed : message;
    const {view, strings} = state;
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g,
      (_, name) => String(values[name]));
    const side = seat => t(STONES[seat]);
    const turn = state.turn_of_player_indices?.[0];
    const winner = view.winner;
    const live = state.status === 'ongoing' && winner == null;
    const active = live && !state.replay && turn != null && turn === state.acting_for_player_index;
    const scene = {pieces: [], labels: [], paths: []};
    const result = {scene};
    const label = (id, text, x, y, font_size, color = '#faf2e4') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const line = (id, x1, y1, x2, y2) => scene.paths.push({
      id, points: [{x: x1, y: y1}, {x: x2, y: y2}], color: '#634726', width: 1.6,
    });

    if (winner === -1) label('status', t('board_draw'), 16, 12, 30);
    else if (winner != null) label('status', t('board_wins', {side: side(winner)}), 16, 12, 30, COLORS[winner]);
    else if (live && turn != null) label('status', t('board_turn', {side: side(turn)}), 16, 12, 30, COLORS[turn]);
    else if (state.status === 'over') label('status', t('board_finished'), 16, 12, 30);
    if (active) label('hint', t('hint'), 16, 49, 23);

    for (let index = 0; index < SIZE; index++) {
      const x = LEFT + index * STEP;
      const y = TOP + index * STEP;
      label('column_' + index, COLUMNS[index], x - 6, TOP - 22, 18, '#3a2616');
      label('row_' + index, String(index + 1), LEFT - (index < 9 ? 24 : 29), y - 9, 18, '#3a2616');
      line('vertical_' + index, x, TOP, x, TOP + (SIZE - 1) * STEP);
      line('horizontal_' + index, LEFT, y, LEFT + (SIZE - 1) * STEP, y);
    }

    const winners = winningCells(view);
    for (let cell = 0; cell < view.board.length; cell++) {
      const value = view.board[cell];
      const id = 'cell_' + cell;
      const position = {x: LEFT + cell % SIZE * STEP, y: TOP - BOARD_TOP + Math.floor(cell / SIZE) * STEP};
      const add = (id, type, details = {}) => scene.pieces.push({
        id, type, board: 'play', position, actions: [], ...details,
      });
      const point = coordinate(cell);
      if (value === 0) {
        if (!active) continue;
        add(id, 'legal', {actions: ['tap'], text: '·', aria_label: t('place', {cell: point})});
        if (isEvent && message.event.type === 'tap' && message.event.id === id) {
          result.make_move = {cell};
        }
        continue;
      }

      const won = winners[cell];
      const latest = cell === view.last;
      const description = latest && won ? 'last_winning_stone' : latest ? 'last_stone' : won ? 'winning_stone' : 'stone';
      if (won) add('win_' + cell, 'winRing');
      add('stone_' + cell, STONES[value - 1], {aria_label: t(description, {side: side(value - 1), cell: point})});
      if (latest) add('last_' + cell, 'lastMark', {z: 1});
    }
    if (view.last != null) {
      label('last_move', t('last_move', {side: side(view.board[view.last] - 1), cell: coordinate(view.last)}),
        16, 604, 23);
    }
    return result;
  },
};
