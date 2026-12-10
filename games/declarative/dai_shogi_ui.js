const BOARD = {columns: 15, unit: 38, left: 27, top: 174, size: 570};

function boardPosition(point) {
  return {
    x: (point % BOARD.columns + 0.5) * BOARD.unit,
    y: (Math.floor(point / BOARD.columns) + 0.5) * BOARD.unit
  };
}

function coordinate(point) {
  return String.fromCharCode(97 + point % BOARD.columns) +
    (BOARD.columns - Math.floor(point / BOARD.columns));
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const ended = view.over || state.status === 'over';
    const active = !ended && state.status === 'ongoing' && !state.replay && seat === turn && Number.isInteger(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const name = index => String(state.players?.[index]?.name || index + 1).slice(0, 22);
    const options = active ? view.options || [] : [];
    const sourceId = move => move.from === -1 ? 'drop_' + move.piece : 'from_0_' + move.from;
    const sources = new Set(options.map(sourceId));
    const prior = previous && previous.turn === state.move_count && previous.seat === seat ? previous : null;
    const local = {turn: state.move_count, seat, source: null, destination: null};
    if (sources.has(prior?.source)) {
      local.source = prior.source;
      local.destination = prior.destination;
    }

    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    if (sources.has(event) || event === 'clear') {
      local.source = event === 'clear' || local.source === event ? null : event;
      local.destination = null;
    }
    const moves = options.filter(move => sourceId(move) === local.source);
    const destinations = new Set(moves.map(move => move.to));
    const destination = /^to_0_(\d+)$/.exec(event);
    let makeMove;
    if (destination && destinations.has(Number(destination[1]))) {
      local.destination = Number(destination[1]);
      const choices = moves.filter(move => move.to === local.destination);
      if (choices.length === 1) makeMove = choices[0];
    }
    const choices = moves.filter(move => move.to === local.destination);
    if (choices.length > 1 && (event === 'promote' || event === 'keep')) {
      makeMove = choices.find(choice => choice.promote === (event === 'promote'));
    }

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#fff4de') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, board, position, z, value) =>
      scene.pieces.push({id, type, board, position, z, actions: [], ...(value ? {text: value} : {})});
    const target = (id, board, position, size, aria_label) =>
      scene.targets.push({id, board, position, color: '#00000000', aria_label,
        hit_area: {x: -size / 2, y: -size / 2, width: size, height: size}});
    const control = (id, label) => scene.controls.push({id, label, kind: 'button'});

    const cells = view.cells || [];
    const last = view.last_move;
    const mover = Number.isInteger(turn) ? turn : view.seat;
    let status = text('board_finished');
    let subtitle = '';
    if (ended) {
      if (view.draw) status = text('shogi_limit_draw');
      else if (Number.isInteger(view.winner)) status = text('board_wins', {name: name(view.winner)});
      if (view.over && !view.draw) {
        const kingCaptured = Number.isInteger(view.winner) &&
          !cells.includes(String(1 - view.winner) + 'K');
        subtitle = text(kingCaptured ? 'shogi_king_taken' : 'shogi_no_moves');
      }
    } else if (Number.isInteger(mover)) {
      status = text('shogi_turn', {name: name(mover)});
      if (active) subtitle = text(choices.length > 1 ? 'shogi_choose_promotion' :
        local.source ? 'shogi_pick_square' : 'shogi_pick_piece');
      if (state.replay) subtitle = text('shogi_replay');
    }
    label('status', status, 27, 12, 27);
    if (subtitle) label('prompt', subtitle, 27, 47, 21);
    if (!ended && Number.isInteger(view.plies_left)) {
      label('remaining', text('shogi_remaining', {count: view.plies_left}), 27, 75, 17, '#c9d6d5');
    }
    for (const [point, raw] of cells.entries()) {
      const pos = boardPosition(point);
      const source = 'from_0_' + point;
      const landing = destinations.has(point);
      const selected = local.source === source || local.destination === point;
      const latest = last && (last.from === point || last.to === point);
      const owner = raw ? Number(raw[0]) : null;
      const promoted = raw?.[1] === '+';
      const base = raw?.slice(promoted ? 2 : 1);
      const value = promoted ? (PROMOTIONS[base] || base) : base;
      if (latest) piece('last_' + point, last.captured && last.to === point ? 'last_capture' : 'last', 'board_0', pos, 1);
      if (selected || (landing && raw)) {
        piece('mark_' + point, selected ? 'selected' : 'capture', 'board_0', pos, 2);
      }
      if (raw) {
        const type = (owner === 0 ? 'piece' : 'opponent') + (promoted ? '_promoted' : '');
        piece('piece_' + point, type, 'board_0', pos, 3, value);
      } else if (landing) {
        piece('hint_' + point, 'hint', 'board_0', pos, 3);
      }
      const square = coordinate(point);
      if (landing) {
        target('to_0_' + point, 'board_0', pos, BOARD.unit, text(raw ? 'shogi_capture' : 'shogi_to', {square}));
      } else if (sources.has(source)) {
        if (!local.source) piece('ready_' + point, 'ready', 'board_0', {x: pos.x + 12, y: pos.y + 12}, 4);
        target(source, 'board_0', pos, BOARD.unit, text('shogi_from_piece', {piece: value, square}));
      }
    }
    for (let i = 0; i < BOARD.columns; i++) {
      const offset = (i + 0.5) * BOARD.unit;
      label('file_' + i, String.fromCharCode(97 + i), BOARD.left + offset - 4, BOARD.top + BOARD.size + 2, 14);
      label('rank_' + i, String(BOARD.columns - i), 6, BOARD.top + offset - 9, 14);
    }
    for (const [owner, hand] of (view.hands || []).entries()) {
      const counts = new Map();
      for (const type of hand) counts.set(type, (counts.get(type) || 0) + 1);
      const y = owner === 1 ? 107 : 780;
      const empty = counts.size === 0;
      label('reserve_' + owner, text(empty ? 'shogi_empty_reserve' : 'shogi_reserve', {name: name(owner)}),
        27, y - 11, 17, owner ? '#bce4e8' : '#ffe1a0');
      [...counts].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).forEach(([type, count], index) => {
        const pos = {x: 47 + (index % 12) * 47, y: y + 16 + Math.floor(index / 12) * 31};
        const source = 'drop_' + type;
        const usable = owner === seat && sources.has(source);
        const style = usable ? (local.source === source ? 'hand_selected' : 'hand_ready') : 'hand';
        piece('hand_' + owner + '_' + type, style, 'background', pos, 3, type + (count > 1 ? '×' + count : ''));
        if (usable) target(source, 'background', pos, 31, text('shogi_drop', {piece: type}));
      });
    }

    if (choices.length > 1) {
      control('promote', text('shogi_promote'));
      control('keep', text('shogi_plain'));
    }
    if (local.source) control('clear', text('shogi_clear'));
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last || last.from < 0) return [];
    return [{
      piece_id: 'piece_' + last.to,
      path: [last.from, last.to].map(point => ({board: 'board_0', position: boardPosition(point)})),
      duration_ms: 230
    }];
  }
};
