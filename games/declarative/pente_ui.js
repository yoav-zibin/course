// Positions are the centers of the 19 × 19 playable intersections.
const SIZE = 19;
const MID = 9;
const PITCH = 37;
const LEFT = 47;
const TOP = 159;
const LAST_ROW = SIZE - 1;
const COLUMNS = 'ABCDEFGHJKLMNOPQRST';
const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]];

function point(row, column) {
  return {x: LEFT + column * PITCH, y: TOP + row * PITCH};
}

function coordinate(row, column) {
  return COLUMNS[column] + (SIZE - row);
}

function winningStones(board, last, winner) {
  const stones = new Set();
  if (board[last] !== winner) return stones;
  for (const [dr, dc] of DIRECTIONS) {
    const line = [last];
    for (const sign of [-1, 1]) {
      let row = Math.floor(last / SIZE) + dr * sign;
      let column = last % SIZE + dc * sign;
      while (row >= 0 && row < SIZE && column >= 0 && column < SIZE &&
             board[row * SIZE + column] === winner) {
        line.push(row * SIZE + column);
        row += dr * sign;
        column += dc * sign;
      }
    }
    if (line.length >= 5) for (const cell of line) stones.add(cell);
  }
  return stones;
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const board = view.board || [];
    const caps = view.caps || [0, 0];
    const turn = state.turn_of_player_indices?.[0] ?? view.turn;
    const ongoing = state.status === 'ongoing' && !view.over;
    const canAct = ongoing && !state.replay && turn != null &&
      turn === state.acting_for_player_index;
    // Each pair captured by White removes two of Black's placements.
    const blackPlacements = board.filter(stone => stone === 0).length + 2 * caps[1];
    const first = ongoing && turn === 0 && blackPlacements === 0;
    const second = ongoing && turn === 0 && blackPlacements === 1;
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g,
      (token, name) => values[name] ?? token);
    function nameOf(seat) {
      const name = state.players?.[seat]?.name ||
        (seat === 1 && view.solo ? text('computer') : text('seat', {n: seat + 1}));
      const characters = Array.from(name);
      return characters.length > 20 ? characters.slice(0, 19).join('') + '…' : name;
    }
    const scene = {pieces: [], labels: [], paths: []};
    const label = (id, value, x, y, font_size, color = '#fff2db') => {
      scene.labels.push({id, text: value, x, y, font_size, color});
    };
    const piece = (id, type, position, extra = {}) => {
      scene.pieces.push({id, type, board: 'play', position, actions: [], ...extra});
    };
    const path = (id, points, color = '#825d39', width = 2) => {
      scene.paths.push({id, points, color, width});
    };

    let status = text('waiting');
    let hint = text('legend');
    if (view.over) {
      status = view.winner === -1 ? text('draw') :
        text('player_wins', {name: nameOf(view.winner)});
      if (view.win_by === 'five') hint = text('win_five');
      if (view.win_by === 'pairs') hint = text('win_pairs');
      if (view.winner === -1) hint = text('board_full');
    } else if (state.replay) {
      status = text('replay');
    } else if (ongoing && turn != null) {
      status = text('player_turn', {name: nameOf(turn)});
      if (first) hint = text('opening_center');
      else if (second) hint = text('opening_outside');
      else if (canAct) hint = text('place_hint');
    }
    label('status', status, 15, 7, 31);
    label('hint', hint, 16, 46, 22, '#f2d595');

    for (const seat of [0, 1]) {
      const x = 32 + seat * 365;
      piece('seat_' + seat, seat === 0 ? 'black' : 'white', {x, y: 95}, {scale: .7});
      const color = ongoing && !state.replay && turn === seat ? '#ffd060' : '#fff2db';
      label('player_' + seat, nameOf(seat), x + 22, 76, 23, color);
      label('pairs_' + seat, text('pair_count', {pairs: caps[seat]}), x + 22, 103, 19);
    }

    for (let index = 0; index < SIZE; index++) {
      path('row_' + index, [point(index, 0), point(index, LAST_ROW)]);
      path('column_' + index, [point(0, index), point(LAST_ROW, index)]);
      label('file_' + index, COLUMNS[index], point(0, index).x - 5, TOP - 25, 16, '#3c2816');
      label('rank_' + index, String(SIZE - index), LEFT - 31, point(index, 0).y - 10, 16, '#3c2816');
    }
    for (const row of [3, MID, 15]) {
      for (const column of [3, MID, 15]) {
        piece('star_' + row + '_' + column, 'star', point(row, column), {z: -1});
      }
    }
    if (second) {
      path('opening_limit', [point(6.5, 6.5), point(6.5, 11.5), point(11.5, 11.5),
        point(11.5, 6.5), point(6.5, 6.5)], '#743712', 4);
    }

    const winners = view.win_by === 'five' && view.over
      ? winningStones(board, view.last, view.winner) : new Set();
    const event = message.event?.type === 'tap' ? message.event.id : null;
    let makeMove;
    for (let cell = 0; cell < board.length; cell++) {
      const row = Math.floor(cell / SIZE);
      const column = cell % SIZE;
      const position = point(row, column);
      const square = coordinate(row, column);
      const stone = board[cell];
      if (stone === 0 || stone === 1) {
        piece('stone_' + cell, stone === 0 ? 'black' : 'white', position);
        if (winners.has(cell) || view.last === cell) {
          piece('mark_' + cell, winners.has(cell) ? 'winning' : 'recent', position, {z: 1});
        }
        continue;
      }
      if (!canAct || stone !== -1 ||
          (first && cell !== MID * SIZE + MID) ||
          (second && Math.max(Math.abs(row - MID), Math.abs(column - MID)) < 3)) continue;
      const id = 'cell_' + cell;
      piece(id, first ? 'opening' : 'legal', position, {
        actions: ['tap'], aria_label: text('place_at', {point: square}),
      });
      if (event === id) makeMove = {place: cell};
    }
    if (board[view.last] === 0 || board[view.last] === 1) {
      label('last', text('last_at', {point: coordinate(Math.floor(view.last / SIZE), view.last % SIZE)}),
        16, 852, 22);
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
