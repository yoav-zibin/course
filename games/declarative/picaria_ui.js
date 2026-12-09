const POINTS = Array.from({length: 9}, (_, n) => ({x: 73 + n % 3 * 127, y: 139 + Math.floor(n / 3) * 112}));
const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];
const MARKS = ['', '●', '◆'];
const targetId = point => `point_${point}`;

function changes(before, after) {
  const from = before.findIndex((value, point) => value && !after[point]);
  const to = after.findIndex((value, point) => value && !before[point]);
  return {from, to};
}

function stoneIds(board, count, previous) {
  const nearby = previous?.board?.length === board.length && Math.abs(previous.count - count) <= 1;
  const moved = nearby ? changes(previous.board, board) : null;
  const ids = board.map((value, point) =>
    nearby && value && previous.board[point] === value ? previous.ids[point] : null);
  if (moved?.from >= 0 && moved.to >= 0 && previous.board[moved.from] === board[moved.to]) {
    ids[moved.to] = previous.ids[moved.from];
  }
  // Carry the same visual stone through a slide. On reload, assign each side
  // the first available identifiers in board order.
  board.forEach((value, point) => {
    if (!value || ids[point]) return;
    ids[point] = [1, 2, 3].map(n => `stone_${value}_${n}`).find(id => !ids.includes(id));
  });
  return ids;
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || Array(9).fill(0);
    const count = view.moves ?? state.move_count;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(turn) && turn === state.acting_for_player_index;
    const placing = view.placed?.some(n => n < 3);
    const centreClosed = placing && view.placed.includes(0);
    const moves = active ? view.actions || [] : [];
    const destinations = new Set(moves.map(move => move.to));
    const ids = stoneIds(board, count, previous);
    const history = state.presentation_history?.find(entry => entry.move_count === count - 1);
    const before = history?.view?.board ?? (previous?.count === count - 1 ? previous.board : null);
    const last = before ? changes(before, board) : previous?.count === count ? previous.last : null;
    const event = message.event;
    const makeMove = event && moves.find(move => move.from === undefined
      ? event.type === 'tap' && event.id === targetId(move.to)
      : event.type === 'drop' && event.piece_id === ids[move.from] && event.target_id === targetId(move.to));

    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const playerName = seat => state.players?.[seat]?.name || text('player', {n: seat + 1});
    const boardName = seat => {
      const chars = Array.from(playerName(seat));
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : chars.join('');
    };
    const side = seat => ({mark: MARKS[seat + 1], name: boardName(seat)});
    const scene = {labels: [], paths: [], pieces: [], targets: []};
    const label = (id, key, y, size, args) => scene.labels.push({
      id, text: text(key, args), x: 18, y, font_size: size, color: '#fff4df',
    });
    const path = (id, line, color, width) => scene.paths.push({
      id, points: line.map(point => POINTS[point]), color, width,
    });
    const marker = (type, point, text) => scene.pieces.push({
      id: `${type}_${point}`, type, board: 'board', position: POINTS[point], actions: [], ...(text ? {text} : {}),
    });
    const winner = view.winner;
    const winningLines = Number.isInteger(winner)
      ? LINES.filter(line => line.every(point => board[point] === winner + 1)) : [];

    if (Number.isInteger(winner)) {
      label('status', 'board_wins', 17, 25, {name: `${MARKS[winner + 1]} ${boardName(winner)}`});
      if (winningLines.length) label('hint', 'winning_line', 54, 20);
    } else if (view.draw) {
      label('status', 'board_draw', 17, 25);
      label('hint', 'draw_limit', 54, 20);
    } else if (state.replay) {
      label('status', 'history', 17, 25);
    } else if (state.status === 'over') {
      label('status', 'board_finished', 17, 25);
    } else if (Number.isInteger(turn)) {
      label('status', 'turn', 17, 25, side(turn));
      label('hint', active ? (placing ? 'place_hint' : 'move_hint') : (placing ? 'placing' : 'moving'), 54, 20);
    }
    if (state.status === 'ongoing' && !state.replay) {
      if (centreClosed) label('footer', 'centre_closed', 414, 20);
      else if (placing) label('footer', 'board_reserve', 414, 20, {a: 3 - view.placed[0], b: 3 - view.placed[1]});
      else label('footer', 'goal', 414, 20);
    }

    LINES.forEach((line, index) => path(`line_${index}`, line, '#c8a77f', 3));
    if (last?.from >= 0 && last.to >= 0) path('last_slide', [last.from, last.to], '#eaaa53', 5);
    winningLines.forEach((line, index) => path(`winning_line_${index}`, line, '#f9d66f', 10));

    board.forEach((value, point) => {
      const position = POINTS[point];
      if (value) {
        const options = moves.filter(move => move.from === point);
        if (winningLines.some(line => line.includes(point))) marker('win', point);
        else if (last?.to === point) marker('last', point);
        scene.pieces.push({
          id: ids[point], type: value === 1 ? 'first' : 'second', board: 'board', position,
          text: MARKS[value], aria_label: text('stone_at', {name: playerName(value - 1), n: point + 1}),
          actions: options.length ? ['move'] : [],
          ...(options.length ? {move_targets: options.map(move => targetId(move.to))} : {}),
        });
      } else {
        if (point === 4 && centreClosed) marker('closed', point, '×');
        else marker('socket', point);
      }
      if (destinations.has(point)) {
        scene.targets.push({
          id: targetId(point), board: 'board', position,
          hit_area: {x: -42, y: -42, width: 84, height: 84},
          color: '#00000000', aria_label: text(placing ? 'board_position' : 'landing', {n: point + 1}),
        });
      }
    });
    return {scene, local_state: {board, count, ids, last}, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
