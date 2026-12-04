const FILES = 'abcdefgh';
const CELL = 62;
const SIDES = ['red', 'blue'];
const SIDE_COLORS = ['#ffb5aa', '#b8d7ff'];
const position = square => ({x: 53 + CELL * (square % 8), y: 107 + CELL * Math.floor(square / 8)});
const coordinate = square => FILES[square % 8] + (3 - Math.floor(square / 8));
const pawnId = (view, square) => 'pawn_' + (view.pawnIds?.[square] ?? square);
const targetId = square => 'to_' + square;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0] ?? view.turn;
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(seat);
    const moves = active ? view.actions || [] : [];
    const bySource = new Map();
    for (const move of moves) {
      const options = bySource.get(move.a) || [];
      options.push(move);
      bySource.set(move.a, options);
    }

    const local = {ply: state.move_count ?? view.ply, seat, source: null};
    if (previous?.ply === local.ply && previous?.seat === seat && bySource.has(previous.source)) {
      local.source = previous.source;
    }

    const event = message.event;
    let makeMove;
    if (event?.type === 'drop' && event.id === event.piece_id) {
      makeMove = moves.find(move =>
        pawnId(view, move.a) === event.piece_id && targetId(move.b) === event.target_id);
    } else if (event?.type === 'tap') {
      const source = [...bySource.keys()].find(square => pawnId(view, square) === event.id);
      if (source !== undefined) {
        local.source = local.source === source ? null : source;
      } else {
        makeMove = bySource.get(local.source)?.find(move => targetId(move.b) === event.id);
      }
    }
    if (makeMove) local.source = null;

    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const scene = {labels: [], pieces: [], targets: []};
    const label = (id, content, x, y, font_size, color = '#f5f2ea') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const piece = (id, type, square, fields = {}) =>
      scene.pieces.push({id, type, board: 'board', position: position(square), actions: [], ...fields});
    const side = index => t(SIDES[index]);
    const last = view.lastMove;

    if (state.status === 'over') {
      label('status', view.winner == null ? t('board_finished') :
        t('side_wins', {side: side(view.winner)}), 23, 13, 30, SIDE_COLORS[view.winner]);
      if (view.winner != null) label('instruction', t('no_moves', {side: side(1 - view.winner)}), 24, 48, 24);
    } else {
      if (turn === 0 || turn === 1) {
        label('status', t(active ? 'side_your_turn' : 'side_turn', {side: side(turn)}),
          23, 13, 30, SIDE_COLORS[turn]);
      }
      if (state.replay) {
        label('instruction', t('replay'), 24, 48, 24);
      } else if (moves.length) {
        const capture = moves.some(move => board[move.b] !== 0);
        const hint = local.source === null
          ? (capture ? 'capture_required' : 'pick_pawn')
          : (capture ? 'pick_capture' : 'pick_square');
        label('instruction', t(hint), 24, 48, 24);
      }
    }

    const selected = new Set((bySource.get(local.source) || []).map(move => move.b));
    for (let square = 0; square < board.length; square++) {
      const row = Math.floor(square / 8);
      const column = square % 8;
      const color = (row + column) % 2 ? 'dark' : 'light';
      piece('cell_' + square, color, square);
      if (last && (square === last.from || square === last.to)) piece('last_' + square, 'last', square);
      if (bySource.has(square)) {
        piece('source_' + square, local.source === square ? 'selected' : 'source', square);
      }
      if (selected.has(square)) {
        piece('hint_' + square, board[square] ? 'capture' : 'destination', square);
      }
    }

    board.forEach((value, square) => {
      if (!value) return;
      const options = bySource.get(square) || [];
      piece(pawnId(view, square), SIDES[value - 1], square, {
        text: '♟', aria_label: t('pawn_at', {side: side(value - 1), square: coordinate(square)}),
        selected: local.source === square,
        ...(options.length ? {actions: ['tap', 'move'], move_targets: options.map(move => targetId(move.b))} : {})
      });
    });

    for (const square of new Set(moves.map(move => move.b))) {
      scene.targets.push({
        id: targetId(square), board: 'board', position: position(square),
        hit_area: {x: -30, y: -30, width: 60, height: 60}, color: '#00000000',
        aria_label: t(board[square] ? 'capture_at' : 'move_to', {square: coordinate(square)})
      });
    }

    for (let column = 0; column < 8; column++) {
      label('file_' + column, FILES[column], position(column).x - 5, 263, 17, '#c6d2df');
    }
    for (let row = 0; row < 3; row++) {
      label('rank_' + row, String(3 - row), 5, position(row * 8).y - 10, 17, '#c6d2df');
    }
    if (last) {
      label('last_move', t(last.capture ? 'last_capture' : 'last_step', {
        from: coordinate(last.from), to: coordinate(last.to)
      }), 24, 291, 22, '#c6d2df');
    } else if (view.ply === 0 && state.status !== 'over') {
      label('goal', t('goal'), 24, 291, 22, '#c6d2df');
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
