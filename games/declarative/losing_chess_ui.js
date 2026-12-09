const BOARD = 'board_0';
const UNIT = 69;
const TYPES = '.PNBRQK';
const square = point => String.fromCharCode(97 + point % 8) + (1 + Math.floor(point / 8));
const position = point => ({x: (point % 8 + 0.5) * UNIT, y: (7.5 - Math.floor(point / 8)) * UNIT});
const destination = point => `to_0_${point}`;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !view.over && !state.replay &&
      Number.isInteger(seat) && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const side = index => text(index === 0 ? 'white' : 'black');
    const name = index => {
      const full = state.players?.[index]?.name || '';
      const letters = Array.from(full);
      return letters.length > 18 ? letters.slice(0, 17).join('') + '…' : full;
    };

    const moves = active ? view.options || [] : [];
    const bySource = new Map();
    for (const move of moves) {
      if (!bySource.has(move.from)) bySource.set(move.from, []);
      bySource.get(move.from).push(move);
    }
    const isCapture = move => board[move.to] !== '.' ||
      (board[move.from]?.toUpperCase() === 'P' && move.to === view.ep && move.from % 8 !== move.to % 8);
    const forced = moves.some(isCapture);

    const local = {count: state.move_count, seat, from: null, to: null};
    if (previous?.count === local.count && previous?.seat === seat && bySource.has(previous.from)) {
      local.from = previous.from;
      local.to = previous.to;
    }
    const choices = (from, to) => (bySource.get(from) || []).filter(move => move.to === to);
    let makeMove;
    const stage = (from, to) => {
      const options = choices(from, to);
      if (!options.length) return;
      if (options.length === 1) {
        makeMove = options[0];
        local.from = local.to = null;
      } else {
        local.from = from;
        local.to = to;
      }
    };

    const event = active ? message.event : null;
    if (event?.type === 'tap') {
      const source = /^man_0_(\d+)$/.exec(event.id);
      const target = /^to_0_(\d+)$/.exec(event.id);
      const promotion = /^choose_(\d+)$/.exec(event.id);
      if (event.id === 'reset') {
        local.from = local.to = null;
      } else if (local.to !== null && promotion) {
        makeMove = choices(local.from, local.to)[Number(promotion[1])];
        if (makeMove) local.from = local.to = null;
      } else if (local.to === null && source && bySource.has(Number(source[1]))) {
        const point = Number(source[1]);
        local.from = point === local.from ? null : point;
      } else if (local.to === null && target) {
        stage(local.from, Number(target[1]));
      }
    } else if (event?.type === 'drop' && local.to === null) {
      const source = /^man_0_(\d+)$/.exec(event.piece_id ?? event.id);
      const target = /^to_0_(\d+)$/.exec(event.target_id);
      if (source && target) stage(Number(source[1]), Number(target[1]));
    }

    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#fff5e3') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, point, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: position(point), actions: [], ...extra});
    const control = (id, label) => scene.controls.push({id, label, kind: 'button'});
    const light = board.filter(piece => piece !== '.' && piece === piece.toUpperCase()).length;
    const dark = board.filter(piece => piece !== '.' && piece === piece.toLowerCase()).length;
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const last = view.last_move;
    if (view.over && view.winner != null) {
      label('status', text(view.winner === 0 ? 'white_wins' : 'black_wins'), 25, 8, 27);
      const winnerName = name(view.winner);
      if (winnerName) label('name', winnerName, 310, 9, 23);
      label('hint', text((view.winner === 0 ? light : dark) === 0 ? 'lost_all' : 'no_moves'), 25, 42, 22);
    } else if (view.over && view.draw) {
      label('status', text('board_draw'), 25, 8, 27);
      label('hint', text('limit_reached'), 25, 42, 22);
    } else if (state.status === 'over') {
      label('status', text('board_finished'), 25, 8, 27);
    } else if (state.status === 'ongoing' || state.replay) {
      label('status', text(turn === 0 ? 'white_turn' : 'black_turn'), 25, 8, 27);
      if (name(turn)) label('name', name(turn), 310, 9, 23);
      const hint = state.replay ? 'read_only'
        : !active ? null
        : local.to !== null ? 'pick_promotion'
        : forced ? (local.from === null ? 'forced_piece' : 'forced_square')
        : local.from === null ? 'pick_piece' : 'pick_square';
      if (hint) label('hint', text(hint), 25, 42, 22, forced ? '#ffda96' : '#e3eadd');
    } else {
      label('status', text('title'), 25, 8, 27);
    }

    const selectedMoves = bySource.get(local.from) || [];
    const selectedTargets = new Set(selectedMoves.map(move => move.to));
    for (let i = 0; i < 8; i++) {
      label(`rank_${i}`, String(8 - i), 6, 72 + (i + 0.5) * UNIT - 9, 17);
      label(`file_${i}`, String.fromCharCode(97 + i), 25 + (i + 0.5) * UNIT - 4, 627, 17);
    }
    for (const [point, value] of board.entries()) {
      const sourceMoves = local.to === null ? bySource.get(point) || [] : [];
      if (last && (point === last.from || point === last.to)) piece(`recent_${point}`, 'recent', point);
      if (point === local.from || point === local.to) piece(`selected_${point}`, 'selected', point);
      if (local.to === null && selectedTargets.has(point)) {
        piece(`hint_${point}`, forced ? 'capture_square' : 'move_dot', point);
      }
      const captureTarget = local.to === null && forced && selectedTargets.has(point);
      if (captureTarget || (sourceMoves.length && point !== local.from)) {
        const pos = position(point);
        piece(`mark_${point}`, 'marker', point, {
          position: {x: pos.x + 23, y: pos.y + 23},
          text: captureTarget ? '×' : '•',
          z: 1,
        });
      }
      if (value === '.') continue;
      const token = value.toUpperCase();
      const color = value === token ? 'white' : 'black';
      piece(`man_0_${point}`, 'chess_piece', point, {
        asset: `${color}_${TYPES.indexOf(token)}`,
        aria_label: text('piece_at', {square: square(point), piece: text(`${color}_${token.toLowerCase()}`)}),
        ...(sourceMoves.length ? {
          actions: ['tap', 'move'],
          move_targets: [...new Set(sourceMoves.map(move => destination(move.to)))],
        } : {}),
      });
    }

    if (local.to === null) {
      // A drag can start on any eligible piece. Each piece references only its own targets.
      for (const point of new Set(moves.map(move => move.to))) {
        const selectedTarget = selectedTargets.has(point);
        // Center the tap bounds on the square. Unselected destinations still
        // provide a transparent drag zone without drawing the target outline.
        const geometry = selectedTarget
          ? {hit_area: {x: -34, y: -34, width: 68, height: 68}}
          : {hit_shape: {kind: 'line', from: {x: -2, y: 0}, to: {x: 2, y: 0}, width: 64}};
        scene.targets.push({
          id: destination(point), board: BOARD, position: position(point),
          ...geometry,
          color: '#00000000',
          aria_label: text(forced ? 'capture_at' : 'chess_destination', {square: square(point)}),
        });
      }
    } else {
      const color = seat === 0 ? 'white' : 'black';
      choices(local.from, local.to).forEach((move, i) => {
        control(`choose_${i}`, text('chess_promote', {piece: text(`${color}_${move.promo.toLowerCase()}`)}));
      });
    }
    if (local.from !== null) control('reset', text('chess_reset'));

    label('white_count', `${side(0)} · ${light}`, 25, 654, 22);
    label('black_count', `${side(1)} · ${dark}`, 310, 654, 22);
    if (last) {
      const move = `${square(last.from)} ${last.captured ? '×' : '→'} ${square(last.to)}`;
      label('last_move', text('last_move', {move: '\u2066' + move + '\u2069'}), 25, 684, 21);
    } else {
      label('objective', text('goal'), 25, 684, 21);
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const move = view.last_move;
    if (!move) return [];
    return [{
      piece_id: `man_0_${move.to}`,
      path: [move.from, move.to].map(point => ({board: BOARD, position: position(point)})),
    }];
  },
};
