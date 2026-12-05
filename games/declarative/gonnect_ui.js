function connection(board, stone) {
  const {columns: size, cells} = BOARD;
  for (const stride of [1, size]) {
    const axis = stride === 1 ? i => i % size : i => Math.floor(i / size);
    const previous = new Map();
    const queue = [];
    for (let i = 0; i < cells.length; i++) {
      if (axis(i) === 0 && board[i] === stone) {
        queue.push(i);
        previous.set(i, null);
      }
    }
    for (const i of queue) {
      if (axis(i) === size - 1) {
        const chain = [];
        for (let at = i; at !== null; at = previous.get(at)) chain.push(at);
        return chain;
      }
      const column = i % size;
      const adjacent = [i - size, i + size];
      if (column > 0) adjacent.push(i - 1);
      if (column < size - 1) adjacent.push(i + 1);
      for (const next of adjacent) {
        if (board[next] === stone && !previous.has(next)) {
          previous.set(next, i);
          queue.push(next);
        }
      }
    }
  }
  return [];
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || '';
    const draw = view.draw === true;
    const winner = view.winner;
    const over = state.status === 'over' || winner != null || draw;
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0] ?? view.to_move;
    const active = state.status === 'ongoing' && !over && !state.replay &&
      Number.isInteger(seat) && seat === turn;
    const options = new Map((active ? view.options || [] : []).map(move => [move.at, move]));
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], targets: [], labels: [], paths: []};
    const label = (id, value, x, y, font_size, color = '#fff4df') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position, aria_label) =>
      scene.pieces.push({id, type, board: 'play', position, ...(aria_label ? {aria_label} : {})});
    const {cells, columns: size, unit, left, top} = BOARD;
    const stagePoint = i => ({x: cells[i].x + left, y: cells[i].y + top});
    const coordinate = i => String.fromCharCode(65 + i % size) + (size - Math.floor(i / size));
    const color = i => text(i === 0 ? 'black' : 'white');
    const chain = new Set(winner != null ? connection(board, String(winner + 1)) : []);
    const status = state.replay ? text('history')
      : over ? draw ? text('draw') : winner != null ? text('color_wins', {color: color(winner)}) : text('over')
      : turn == null ? text('waiting_platform')
      : text(active ? 'your_color' : 'color_turn', {color: color(turn)});
    label('status', status, 18, 12, 28);
    for (const [index, count] of [view.cap_b || 0, view.cap_w || 0].entries()) {
      const chars = Array.from(state.players?.[index]?.name || '');
      const name = chars.length > 19 ? chars.slice(0, 18).join('') + '…' : chars.join('');
      const score = text('side_captures', {side: color(index), count});
      label('seat_' + index, name ? score + ' · ' + name : score, 18, 47 + index * 25, 20,
        index === (over ? winner : turn) ? '#f9d784' : '#f2e4ce');
    }
    const lastColor = Number(board[view.last]);
    const feedback = chain.size ? text('connected')
      : draw ? text('cap_tie')
      : winner != null && view.moves < 600 ? text('no_move', {color: color(1 - winner)})
      : lastColor ? text('last_point', {color: color(lastColor - 1), point: coordinate(view.last)})
      : text('goal');
    label('feedback', feedback, 18, 98, 20);
    if (active) label('hint', text('legal_hint'), 18, 124, 20, '#f9d784');

    for (let i = 0; i < size; i++) {
      const edge = i === 0 || i === size - 1;
      const stroke = edge ? '#ffe599' : '#61432e';
      const width = edge ? 4 : 1.3;
      scene.paths.push(
        {id: 'rank_' + i, points: [stagePoint(i * size), stagePoint(i * size + size - 1)], color: stroke, width},
        {id: 'file_' + i, points: [stagePoint(i), stagePoint((size - 1) * size + i)], color: stroke, width}
      );
      label('file_label_' + i, String.fromCharCode(65 + i), stagePoint(i).x - 4, top + 2, 12, '#342519');
      label('rank_label_' + i, String(size - i), left + 3, stagePoint(i * size).y - 6, 12, '#342519');
    }
    let makeMove;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    for (const [index, position] of cells.entries()) {
      const value = Number(board[index]);
      const point = coordinate(index);
      if (value) {
        piece('stone_' + index, value === 1 ? 'first' : 'second', position,
          text(value === 1 ? 'black_on_point' : 'white_on_point', {point}));
        if (chain.has(index)) piece('win_' + index, 'winning', position);
        if (index === view.last) piece('last_' + index, 'last', position);
      }
      const move = options.get(index);
      if (move) {
        piece('legal_' + index, 'legal', position);
        const id = 'at_' + index;
        scene.targets.push({id, board: 'play', position, color: '#00000000',
          aria_label: text('place_on_point', {point}),
          hit_area: {x: -unit / 2, y: -unit / 2, width: unit, height: unit}});
        if (event === id) makeMove = move;
      }
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
