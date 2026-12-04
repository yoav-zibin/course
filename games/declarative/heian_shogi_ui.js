const UNIT = 63;
const COLUMNS = 9;
const ROWS = 8;
const BOARD_X = 25;
const BOARD_Y = 106;
const PIECES = {1:'K', 2:'S', 3:'G', 5:'P', 6:'L', 8:'+G', 9:'N'};
const NAMES = {1:'king', 2:'silver', 3:'gold', 5:'pawn', 6:'lance', 8:'promoted_gold', 9:'knight'};
const SIDE_COLORS = ['#f9e3b6', '#cbdbae'];

const position = cell => ({
  x: (cell % COLUMNS + 0.5) * UNIT,
  y: (Math.floor(cell / COLUMNS) + 0.5) * UNIT
});
const square = cell => String.fromCharCode(97 + cell % COLUMNS) + (ROWS - Math.floor(cell / COLUMNS));

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const text = (key, values = {}) => (state.strings?.[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const active = state.status === 'ongoing' && !view.over && !state.replay &&
      Number.isInteger(seat) && state.turn_of_player_indices?.includes(seat);
    const options = active ? view.legal || [] : [];
    const sources = new Set(options.map(move => move.from));
    const prior = previous?.turn === state.move_count && previous?.seat === seat ? previous : null;
    const local = {
      turn: state.move_count, seat,
      source: sources.has(prior?.source) ? prior.source : null,
      destination: sources.has(prior?.source) ? prior.destination : null
    };

    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const sourceTap = /^from_0_(\d+)$/.exec(event);
    if (sourceTap && local.source === null && sources.has(Number(sourceTap[1]))) {
      local.source = Number(sourceTap[1]);
    } else if (event === 'clear' || (sourceTap && Number(sourceTap[1]) === local.source)) {
      local.source = null;
      local.destination = null;
    }

    const sourceMoves = options.filter(move => move.from === local.source);
    const destinationTap = /^to_0_(\d+)$/.exec(event);
    let makeMove;
    if (destinationTap && local.destination === null) {
      const cell = Number(destinationTap[1]);
      const choices = sourceMoves.filter(move => move.to === cell);
      if (choices.length === 1) makeMove = choices[0];
      if (choices.length > 1) local.destination = cell;
    }
    const choices = sourceMoves.filter(move => move.to === local.destination);
    if (choices.length === 2 && (event === 'promote' || event === 'keep')) {
      makeMove = choices.find(move => move.promote === (event === 'promote'));
    }

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f9f3e8') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const mark = (id, type, cell) => scene.pieces.push({
      id, type, board: 'board_0', position: position(cell), actions: []
    });
    const target = (id, cell, aria_label) => scene.targets.push({
      id, board: 'board_0', position: position(cell), aria_label, color: '#00000000',
      hit_area: {x: -(UNIT - 1) / 2, y: -(UNIT - 1) / 2, width: UNIT - 1, height: UNIT - 1}
    });
    const control = (id, key) => scene.controls.push({id, label: text(key), kind: 'button'});
    const player = index => state.players?.find(p => p.player_index === index)?.name ||
      state.players?.[index]?.name || text('seat_name', {number: index + 1});
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const winner = view.winners?.[0];
    const ended = view.over || state.status === 'over';
    if (ended) {
      const status = Number.isInteger(winner) ? text('board_wins', {name: player(winner)}) :
        text(view.over ? 'board_draw' : 'board_finished');
      label('status', status, 25, 10, 27, SIDE_COLORS[winner]);
    } else if (state.replay) {
      label('status', text('history'), 25, 10, 27);
    } else if (state.status === 'ongoing' && Number.isInteger(turn)) {
      label('status', text('seat_turn', {name: player(turn)}), 25, 10, 27, SIDE_COLORS[turn]);
      if (active) {
        const hint = choices.length ? 'hint_promote' : local.source !== null ? 'hint_destination' : 'hint_source';
        label('instruction', text(hint), 25, 44, 23);
      }
    } else {
      label('status', text('title'), 25, 10, 27);
    }

    const last = view.last_move;
    if (last) {
      label('last_move', text('last_move', {
        from: square(last.from), separator: last.captured ? '×' : '→',
        to: square(last.to), promotion: last.promote ? ' (+G)' : ''
      }), 25, 75, 21);
    }
    const destinations = new Set(local.destination === null ? sourceMoves.map(move => move.to) : []);
    for (const [cell, raw] of (view.board || []).entries()) {
      if (last?.from === cell || last?.to === cell) mark('last_' + cell, 'recent', cell);
      if (sources.has(cell) && local.source === null) mark('ready_' + cell, 'ready', cell);
      if (local.source === cell || local.destination === cell) mark('selected_' + cell, 'selected', cell);
      const landing = destinations.has(cell);
      if (landing) mark('hint_' + cell, raw ? 'capture' : 'hint', cell);
      if (raw) {
        const kind = Math.abs(raw);
        scene.pieces.push({
          id: 'piece_' + cell, type: raw < 0 ? 'opponent' : 'piece', board: 'board_0',
          position: position(cell), text: PIECES[kind], actions: [],
          aria_label: text('piece_at', {piece: text(NAMES[kind]), square: square(cell)})
        });
      }
      if (landing) {
        const key = raw ? 'capture_at' : 'shogi_to';
        target('to_0_' + cell, cell, text(key, {square: square(cell)}));
      } else if (sources.has(cell) && (local.source === null || (local.source === cell && local.destination === null))) {
        target('from_0_' + cell, cell, text('select_at', {piece: text(NAMES[Math.abs(raw)]), square: square(cell)}));
      }
    }
    for (let col = 0; col < COLUMNS; col++) {
      label('file_' + col, String.fromCharCode(97 + col), BOARD_X + (col + 0.5) * UNIT - 5, BOARD_Y + ROWS * UNIT + 3, 17);
    }
    for (let row = 0; row < ROWS; row++) {
      label('rank_' + row, String(ROWS - row), 7, BOARD_Y + (row + 0.5) * UNIT - 10, 17);
    }
    if (choices.length > 1) {
      control('promote', 'shogi_promote');
      control('keep', 'shogi_plain');
    }
    if (local.source !== null) control('clear', 'shogi_clear');
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    if (!view?.last_move) return [];
    const {from, to} = view.last_move;
    return [{
      piece_id: 'piece_' + to,
      path: [from, to].map(cell => ({board: 'board_0', position: position(cell)}))
    }];
  }
};
