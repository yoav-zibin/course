const UNIT = 60;
const SIZE = 9;
const BOARD_X = 24;
const BOARD_Y = 130;
const SIDES = ['#fff0cb', '#bce4e7'];
const PIECES = ['', 'K', 'S', 'G', 'B', 'P', 'L', 'R', '+P', 'N', '', '+B', '+R', '', '+S', '+L', '+N'];

const position = cell => ({
  x: (cell % SIZE + 0.5) * UNIT,
  y: (Math.floor(cell / SIZE) + 0.5) * UNIT
});
const square = cell => String.fromCharCode(97 + cell % SIZE) + (SIZE - Math.floor(cell / SIZE));
const face = value => PIECES[Math.abs(value)];
const sourceId = move => move.from === -1 ? 'hand_' + move.drop : 'piece_' + move.from;
const targetId = cell => 'to_0_' + cell;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const seat = state.acting_for_player_index;
    const ended = view.over || state.status === 'over';
    const active = state.status === 'ongoing' && !ended && !state.replay &&
      Number.isInteger(seat) && state.turn_of_player_indices?.includes(seat);
    const text = (key, values = {}) => (state.strings?.[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const board = view.board || [];
    const bySource = new Map();
    for (const move of active ? view.legal || [] : []) {
      const id = sourceId(move);
      if (!bySource.has(id)) bySource.set(id, []);
      bySource.get(id).push(move);
    }
    const event = active ? message.event : null;
    const tap = event?.type === 'tap' ? event.id : null;
    const sameTurn = previous?.turn === state.move_count && previous?.seat === seat && !state.error;
    let source = sameTurn && bySource.has(previous?.source) ? previous.source : null;
    let destination = source ? previous.destination : null;
    if (bySource.has(tap) || tap === 'clear') {
      source = tap === source || tap === 'clear' ? null : tap;
      destination = null;
    }
    let makeMove;
    const dropSource = event?.type === 'drop' ? event.piece_id : null;
    const landing = /^to_0_(\d+)$/.exec(tap || (dropSource ? event.target_id : '') || '');
    if (landing && (destination === null || dropSource)) {
      const from = dropSource || source;
      const cell = Number(landing[1]);
      const matches = (bySource.get(from) || []).filter(move => move.to === cell);
      if (matches.length) {
        source = from;
        destination = cell;
        if (matches.length === 1) makeMove = matches[0];
      }
    }
    const selectedMoves = bySource.get(source) || [];
    const choices = selectedMoves.filter(move => move.to === destination);
    if (choices.length === 2 && (tap === 'promote' || tap === 'keep')) {
      makeMove = choices.find(move => move.promote === (tap === 'promote'));
    }

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f7f1e5') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const mark = (id, type, cell) => scene.pieces.push({
      id, type, board: 'board_0', position: position(cell), actions: []
    });
    const actor = (id, type, boardId, pos, value, aria_label) => {
      const legal = bySource.get(id);
      const piece = {id, type, board: boardId, position: pos, text: value, aria_label, actions: []};
      if (source === id) piece.selected = true;
      if (legal) {
        piece.actions = destination === null ? ['tap', 'move'] : ['tap'];
        if (destination === null) piece.move_targets = [...new Set(legal.map(move => targetId(move.to)))];
      }
      scene.pieces.push(piece);
    };
    const player = index => {
      const name = state.players?.find(p => p.player_index === index)?.name ||
        state.players?.[index]?.name || text(index === 0 ? 'bottom_player' : 'top_player');
      return [...name].length > 24 ? [...name].slice(0, 23).join('') + '…' : name;
    };
    const winner = view.winners?.[0];
    const status = ended ? (Number.isInteger(winner) ? text('board_wins', {name: player(winner)}) :
      text(view.over ? 'board_draw' : 'board_finished')) :
      state.replay ? text('replay') : Number.isInteger(turn) ?
      text('turn_name', {name: player(turn)}) : text('title');
    label('status', status, 24, 8, 29, SIDES[ended ? winner : turn]);
    const first = selectedMoves[0];
    const support = first?.from >= 0 ? first.from + (board[first.from] > 0 ? SIZE : -SIZE) : -1;
    const borrowing = support >= 0 && board[support] &&
      Math.sign(board[support]) === Math.sign(board[first.from]);
    const hint = ended ? view.end_reason : choices.length === 2 ? 'choose_promotion' :
      active && borrowing ? 'borrowed_move' : active && source ? 'choose_destination' :
      active ? 'choose_piece' : null;
    if (hint) label('prompt', text(hint, {piece: face(board[support])}), 24, 44, 23);
    const last = view.last_move;
    if (view.in_check && !ended) label('feedback', text('in_check'), 24, 72, 22, '#ffbfac');
    else if (last) {
      const moved = face(board[last.to]);
      const route = last.from < 0 ? square(last.to) : square(last.from) + (last.captured ? ' × ' : ' → ') + square(last.to);
      label('feedback', text(last.from < 0 ? 'last_drop' : 'last_route', {piece: moved, route}), 24, 72, 22);
    }

    const landings = new Set(destination === null ? selectedMoves.map(move => move.to) : []);
    const dragTargets = destination === null ? new Set([...bySource.values()].flat().map(move => move.to)) : new Set();
    for (const [cell, raw] of board.entries()) {
      const id = 'piece_' + cell;
      if (last?.from === cell || last?.to === cell) mark('last_' + cell, 'recent', cell);
      if (bySource.has(id) && !source) mark('ready_' + cell, 'ready', cell);
      if (source === id || destination === cell) mark('selected_' + cell, 'selected', cell);
      if (borrowing && support === cell) mark('support_' + cell, 'support', cell);
      if (view.in_check && raw === (turn === 0 ? 1 : -1)) mark('check_' + cell, 'check', cell);
      if (landings.has(cell)) mark('hint_' + cell, raw ? 'capture' : 'hint', cell);
      if (raw) actor(id, raw > 0 ? 'bottom' : 'top', 'board_0', position(cell), face(raw),
        text('select_at', {piece: face(raw), square: square(cell)}));
      if (dragTargets.has(cell)) scene.targets.push({
        id: targetId(cell), board: 'board_0', position: position(cell), color: '#00000000',
        hit_area: {x: -30, y: -30, width: UNIT, height: UNIT},
        aria_label: text(raw ? 'capture_at' : 'shogi_to', {square: square(cell)})
      });
    }
    for (let i = 0; i < SIZE; i++) {
      label('file_' + i, String.fromCharCode(97 + i), BOARD_X + (i + 0.5) * UNIT - 5, 671, 17);
      label('rank_' + i, String(SIZE - i), 6, BOARD_Y + (i + 0.5) * UNIT - 10, 17);
    }
    for (const [index, reserve] of (view.hands || []).entries()) {
      const y = index === 0 ? 716 : 105;
      label('reserve_' + index, text(index === 0 ? 'bottom_hand' : 'top_hand'), 24, y - 11, 20, SIDES[index]);
      const counts = new Map();
      for (const value of reserve) counts.set(value, (counts.get(value) || 0) + 1);
      for (const [i, [value, count]] of [...counts.entries()].sort((a,b) => a[0] - b[0]).entries()) {
        const id = 'hand_' + (index === 0 ? value : -value);
        const kind = source === id ? 'hand_selected' : bySource.has(id) ? 'hand_ready' :
          index === 0 ? 'hand_bottom' : 'hand_top';
        actor(id, kind, 'background', {x: 228 + 51 * i, y}, face(value) + (count > 1 ? '·' + count : ''),
          text('shogi_drop', {piece: face(value)}));
      }
    }
    const control = (id, key) => scene.controls.push({id, kind: 'button', label: text(key)});
    if (choices.length === 2) {
      control('promote', 'shogi_promote');
      control('keep', 'shogi_plain');
    }
    if (source) control('clear', 'shogi_clear');
    return {scene, local_state: {turn: state.move_count, seat, source, destination},
      ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view?.last_move;
    return last && last.from >= 0 ? [{
      piece_id: 'piece_' + last.to,
      path: [last.from, last.to].map(cell => ({board: 'board_0', position: position(cell)}))
    }] : [];
  }
};
