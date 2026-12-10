// Route taps through the legal moves in the current player's filtered view.
const UNIT = 72;
const BOARD_X = 24;
const BOARD_Y = 79;
const point = square => ({x: (square % 5 + 0.5) * UNIT, y: (Math.floor(square / 5) + 0.5) * UNIT});
const coordinate = square => 'abcde'[square % 5] + (5 - Math.floor(square / 5));
const sides = ['white', 'black'];
const pieces = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && turn != null && seat === turn;
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const moves = active ? view.legal || [] : [];
    const sources = new Set(moves.map(move => move.from));
    const key = state.move_count + ':' + seat;
    const local = {key, from: null, to: null};
    if (previous?.key === key && sources.has(previous.from)) {
      local.from = previous.from;
      local.to = previous.to;
    }

    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const tap = /^(from|to)_0_(\d+)$/.exec(event);
    const promotion = /^choose_([2-5])$/.exec(event);
    let makeMove;
    if (event === 'reset') {
      local.from = local.to = null;
    } else if (tap) {
      const square = Number(tap[2]);
      if (tap[1] === 'from' && sources.has(square)) {
        local.from = square === local.from && local.to === null ? null : square;
        local.to = null;
      } else if (tap[1] === 'to' && local.to === null) {
        const options = moves.filter(move => move.from === local.from && move.to === square);
        if (options.length === 1) makeMove = options[0];
        else if (options.length > 1) local.to = square;
      }
    } else if (promotion && local.to !== null) {
      makeMove = moves.find(move => move.from === local.from && move.to === local.to &&
        move.promote === Number(promotion[1]));
    }

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f5eee0') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position, z, extra = {}) =>
      scene.pieces.push({id, type, board: 'board_0', position, z, actions: [], ...extra});
    const button = (id, label) => scene.controls.push({id, label, kind: 'button'});
    const last = view.last_move;
    const winner = view.winners?.[0];
    const checkedKing = view.check ? (view.seat === 0 ? 6 : -6) : 0;
    const side = index => text(sides[index]);
    if (state.status === 'over') {
      const result = winner != null ? text('board_wins', {side: side(winner)}) :
        text(view.result ? 'board_draw' : 'board_finished');
      label('status', result, BOARD_X, 12, 25);
      if (view.result) label('instruction', text(view.result), BOARD_X, 45, 17);
    } else if (turn != null) {
      label('status', text(active ? 'board_turn' : 'board_wait', {side: side(turn)}), BOARD_X, 12, 25);
      const instruction = local.to !== null ? 'choose_promotion' : local.from !== null ? 'choose_destination' :
        view.check ? 'in_check' : active ? 'choose_piece' : null;
      if (instruction) label('instruction', text(instruction), BOARD_X, 45, 17);
    }

    const selectedMoves = moves.filter(move => move.from === local.from);
    const destinations = new Set(selectedMoves.map(move => move.to));
    for (const [square, value] of board.entries()) {
      const position = point(square);
      const destination = local.to === null && destinations.has(square);
      const source = local.to === null && sources.has(square);
      if (last && (square === last.from || square === last.to)) {
        piece('last_' + square, 'last_square', position, 0);
      }
      if (checkedKing && value === checkedKing) piece('check_' + square, 'check_square', position, 1);
      if (square === local.from || square === local.to) piece('selected_' + square, 'selected', position, 2);
      if (value) {
        const color = value > 0 ? 'white' : 'black';
        piece('man_0_' + square, 'chess_piece', position, 3, {asset: color + '_' + Math.abs(value)});
      }
      if (source && local.from === null) {
        piece('source_' + square, 'source_mark', {x: position.x - 25, y: position.y - 25}, 4);
      }
      if (destination) {
        piece('hint_' + square, value ? 'capture_mark' : 'hint',
          value ? {x: position.x + 25, y: position.y - 25} : position, 4);
      }
      if (destination || source) {
        scene.targets.push({id: (destination ? 'to' : 'from') + '_0_' + square,
          board: 'board_0', position, color: '#00000000',
          aria_label: text(destination ? (value ? 'capture_on' : 'chess_destination') : 'chess_origin',
            {square: coordinate(square), piece: value ? text(pieces[Math.abs(value)]) : ''})});
      }
    }
    for (let i = 0; i < 5; i++) {
      label('file_' + i, 'abcde'[i], BOARD_X + point(i).x - 4, 444, 15);
      label('rank_' + i, String(5 - i), 7, BOARD_Y + point(i * 5).y - 9, 15);
    }
    if (last) {
      label('last_move', text(last.capture ? 'last_capture' : 'last_move',
        {side: side(1 - view.seat), from: coordinate(last.from), to: coordinate(last.to)}), BOARD_X, 468, 17);
    }
    if (local.to !== null) {
      for (const move of selectedMoves.filter(move => move.to === local.to)) {
        button('choose_' + move.promote, text('chess_promote', {piece: text(pieces[move.promote])}));
      }
    }
    if (local.from !== null) button('reset', text('chess_reset'));
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return [];
    return [{piece_id: 'man_0_' + last.to,
      path: [last.from, last.to].map(square => ({board: 'board_0', position: point(square)}))}];
  }
};
