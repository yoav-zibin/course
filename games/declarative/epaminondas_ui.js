const COLS = 14;
const ROWS = 12;
const UNIT = 40;
const LEFT = 26;
const TOP = 110;
const BOARD = 'board_0';

const row = cell => Math.floor(cell / COLS);
const col = cell => cell % COLS;
const square = cell => String.fromCharCode(97 + col(cell)) + (row(cell) + 1);
const point = cell => ({x: (col(cell) + .5) * UNIT, y: (ROWS - .5 - row(cell)) * UNIT});
const direction = move => Math.sign(row(move.to) - row(move.from)) * COLS +
  Math.sign(col(move.to) - col(move.from));
const tail = move => move.from - (move.count - 1) * direction(move);

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0] ?? view.to_move;
    const over = state.status === 'over' || view.draw || Number.isInteger(view.winner);
    const active = state.status === 'ongoing' && !over && !state.replay && seat === turn &&
      Number.isInteger(seat);
    const options = active ? view.options || [] : [];
    const origins = new Set(options.map(move => move.from));
    const local = {ply: view.moves, seat, from: null, to: null};
    if (previous?.ply === local.ply && previous.seat === seat && origins.has(previous.from)) {
      local.from = previous.from;
      if (options.some(move => move.from === local.from && move.to === previous.to)) {
        local.to = previous.to;
      }
    }

    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const match = /^(from|to|tail)_(\d+)$/.exec(event);
    let makeMove;
    if (event === 'reset') {
      if (local.to === null) local.from = null;
      local.to = null;
    } else if (match) {
      const [, step, index] = match;
      const cell = Number(index);
      if (step === 'from' && local.to === null && origins.has(cell)) {
        local.from = local.from === cell ? null : cell;
      } else if (step === 'to' && local.to === null) {
        const choices = options.filter(move => move.from === local.from && move.to === cell);
        if (choices.length === 1) makeMove = choices[0];
        else if (choices.length > 1) local.to = cell;
      } else if (step === 'tail' && local.to !== null) {
        makeMove = options.find(move => move.from === local.from && move.to === local.to && tail(move) === cell);
      }
    }

    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size = 21, color = '#eeeada') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, cell, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: point(cell), actions: [], ...extra});
    const target = (id, cell, aria_label) =>
      scene.targets.push({id, board: BOARD, position: point(cell), aria_label,
        color: '#00000000', hit_area: {x: -20, y: -20, width: UNIT, height: UNIT}});

    const side = player => text(player === 0 ? 'white' : 'black');
    const player = index => {
      const name = state.players?.[index]?.name;
      const clipped = name ? Array.from(name).slice(0, 24).join('') : '';
      return clipped ? text('seat_name', {name: clipped, color: side(index)}) : side(index);
    };
    const crossed = view.crossed || [0, 0];
    let status;
    let hint;
    if (over) {
      status = Number.isInteger(view.winner) ? text('board_wins', {name: player(view.winner)}) :
        text(view.draw ? 'board_draw' : 'board_finished');
      if (Number.isInteger(view.winner)) {
        hint = view.winner === view.to_move ? 'win_crossing' : 'win_blocked';
      }
      else if (view.draw) hint = 'draw_cap';
    } else if (state.status === 'ongoing' && Number.isInteger(turn)) {
      status = text('turn', {name: player(turn)});
      if (active) hint = local.to !== null ? 'pick_tail' : local.from !== null ? 'pick_destination' : 'pick_source';
    }
    if (status) label('status', status, LEFT, 10, 25);
    if (hint) label('hint', text(hint), LEFT, 41, 20, '#f8d789');

    label('black_home', text('home', {color: side(1)}), LEFT, 82, 19);
    label('white_home', text('home', {color: side(0)}), LEFT, 616, 19);
    label('crossings', text('crossings', {white: crossed[0], black: crossed[1]}), LEFT, 645, 21);
    for (let file = 0; file < COLS; file++) {
      label('file_' + file, String.fromCharCode(97 + file), LEFT + point(file).x - 5, 593, 15);
    }
    for (let rank = 0; rank < ROWS; rank++) {
      label('rank_' + rank, String(rank + 1), rank >= 9 ? 4 : 11,
        TOP + point(rank * COLS).y - 8, 15);
    }

    const last = view.last_move;
    if (last) {
      const step = direction(last);
      for (let i = 0; i < last.count; i++) {
        piece('last_from_' + i, 'last_from', last.from - i * step, {z: 1});
        piece('last_to_' + i, 'last_to', last.to - i * step, {z: 2});
      }
      label('last_move', text('last_move', {from: square(last.from), to: square(last.to), count: last.count}),
        LEFT, 675, 20);
      if (last.captured) label('capture', text('capture_count', {count: last.captured}), LEFT, 702, 20);
    }

    const routes = options.filter(move => move.from === local.from);
    const destinations = new Set(routes.map(move => move.to));
    const sizeChoices = routes.filter(move => move.to === local.to);
    const longest = sizeChoices.reduce((max, move) => Math.max(max, move.count), 0);
    if (local.from !== null) piece('selected', 'selected', local.from, {z: 4});
    if (local.to !== null) {
      piece('selected_destination', 'selected', local.to, {z: 4});
      const step = direction(sizeChoices[0]);
      for (let i = 1; i < longest; i++) piece('group_' + i, 'group', local.from - i * step, {z: 3});
    }

    const board = view.board || [];
    board.forEach((owner, cell) => {
      if (owner === -1) return;
      piece('man_' + cell, owner === 0 ? 'light_man' : 'dark_man', cell, {z: 5});
    });
    if (local.to !== null) {
      for (const move of sizeChoices) {
        const cell = tail(move);
        piece('size_' + cell, 'size', cell, {text: String(move.count), z: 6});
        target('tail_' + cell, cell, text('phalanx_size', {count: move.count}));
      }
    } else {
      for (const cell of origins) {
        if (local.from === null) piece('origin_' + cell, 'origin', cell, {z: 4});
        target('from_' + cell, cell, text('chess_origin', {square: square(cell)}));
      }
      for (const cell of destinations) {
        const capture = board[cell] !== -1;
        piece('destination_' + cell, capture ? 'capture' : 'destination', cell,
          capture ? {text: '×', z: 6} : {z: 4});
        target('to_' + cell, cell, text(capture ? 'capture_at' : 'chess_destination', {square: square(cell)}));
      }
    }
    if (local.from !== null) {
      scene.controls.push({id: 'reset', kind: 'button', label: text(local.to === null ? 'chess_reset' : 'back')});
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },
  getLastMoveAnimations(view) {
    const move = view.last_move;
    if (!move) return [];
    const step = direction(move);
    // Run from the head toward the rear so each stone clears the path ahead.
    return Array.from({length: move.count}, (_, i) => ({
      piece_id: 'man_' + (move.to - i * step),
      duration_ms: 85,
      path: [move.from - i * step, move.to - i * step].map(cell => ({board: BOARD, position: point(cell)}))
    }));
  }
};
