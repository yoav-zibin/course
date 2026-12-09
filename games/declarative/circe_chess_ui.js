const BOARD = 'board_0';
const CELL = 69;
const position = square => ({x: (square % 8 + 0.5) * CELL, y: (Math.floor(square / 8) + 0.5) * CELL});
const coordinate = square => 'abcdefgh'[square % 8] + (8 - Math.floor(square / 8));
const pieceKeys = ['','pawn','knight','bishop','rook','queen','king'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const color = seat => text(seat === 0 ? 'white' : 'black');
    const pieceName = kind => text(pieceKeys[kind]);
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const actor = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && Number.isInteger(actor) &&
      state.turn_of_player_indices?.includes(actor);
    const moves = active ? view.legal || [] : [];
    const origins = new Set(moves.map(move => move.from));
    const local = {count: state.move_count, actor, from: null, to: null};
    if (previous?.count === local.count && previous.actor === actor && origins.has(previous.from)) {
      local.from = previous.from;
      local.to = previous.to;
    }
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const squareTap = /^(from|to)_0_(\d+)$/.exec(event);
    if (event === 'reset') {
      local.from = local.to = null;
    } else if (squareTap?.[1] === 'from' && local.to === null && origins.has(Number(squareTap[2]))) {
      const square = Number(squareTap[2]);
      local.from = square === local.from ? null : square;
    }
    const routes = moves.filter(move => move.from === local.from);
    const destinations = new Set(routes.map(move => move.to));
    const choseDestination = squareTap?.[1] === 'to' && local.to === null && destinations.has(Number(squareTap[2]));
    if (choseDestination) {
      local.to = Number(squareTap[2]);
    }
    const choices = routes.filter(move => move.to === local.to);
    const choiceTap = /^choose_(\d+)$/.exec(event);
    const makeMove = choiceTap ? choices[Number(choiceTap[1])] :
      choseDestination && choices.length === 1 ? choices[0] : null;

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, y, font_size = 25, x = 25, color = '#fff3d9') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, square, z, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: position(square), z, actions: [], ...extra});
    const control = (id, label) => scene.controls.push({id, label, kind: 'button'});
    const ended = state.status === 'over' || Boolean(view.end_reason);
    const winner = view.winners?.[0];
    const last = view.last_move;

    if (ended) {
      label('status', winner !== undefined ? text('board_wins', {name: color(winner)}) :
        text(view.end_reason ? 'board_draw' : 'board_finished'), 12, 32);
      if (view.end_reason) label('prompt', text(view.end_reason), 53);
    } else if (turn !== undefined) {
      label('status', text('turn_color', {color: color(turn)}) +
        (active ? ' · ' + text('board_turn') : ''), 12, 32);
      const prompt = local.to !== null ? ('choose_promotion') :
        local.from !== null ? 'choose_destination' : active ? 'choose_piece' : null;
      if (view.check) label('check', text('in_check'), 13, 25, 420, '#ffc6ba');
      if (prompt) label('prompt', text(prompt), 53);
    }

    for (let i = 0; i < 8; i++) {
      label('file_' + i, 'abcdefgh'[i], 649, 19, 54 + i * CELL);
      label('rank_' + i, String(8 - i), 118 + i * CELL, 19, 7);
    }
    (view.board || []).forEach((value, square) => {
      const kind = Math.abs(value);
      const pieceColor = value > 0 ? 'white' : 'black';
      const destination = local.to === null && destinations.has(square);
      const source = local.to === null && origins.has(square);
      if (square === last?.from || square === last?.to) piece('last_' + square, 'last', square, 1);
      if (view.check && value === (view.seat === 0 ? 6 : -6)) piece('check_' + square, 'checked', square, 2);
      if (square === last?.reborn) piece('reborn_' + square, 'reborn', square, 2);
      if (source && square !== last?.reborn) piece('source_' + square, 'source', square, 3);
      if (square === local.from || square === local.to) piece('selected_' + square, 'selected', square, 4);
      const capture = destination && (Boolean(value) ||
        Math.abs(view.board[local.from]) === 1 && square % 8 !== local.from % 8);
      if (capture && value) piece('hint_' + square, 'capture_hint', square, 4);
      if (value) {
        piece('man_' + square, 'chess_piece', square, 5, {
          asset: pieceColor + '_' + kind,
          aria_label: color(value > 0 ? 0 : 1) + ' · ' + pieceName(kind) + ' · ' + coordinate(square),
        });
      }
      if (destination && !value) {
        const darkSquare = (square + Math.floor(square / 8)) % 2;
        piece('hint_' + square, capture ? 'en_passant_hint' : darkSquare ? 'hint_light' : 'hint', square, 6);
      }
      if (destination || source) {
        const key = destination ? (capture ? 'capture_on' : 'chess_destination') : 'chess_origin';
        scene.targets.push({id: (destination ? 'to' : 'from') + '_0_' + square, board: BOARD,
          position: position(square), color: '#00000000',
          aria_label: text(key, {square: coordinate(square), piece: value ? pieceName(kind) : ''})});
      }
    });

    if (last) {
      const route = coordinate(last.from) + (last.capture !== null ? ' × ' : ' → ') + coordinate(last.to);
      label('last_move', text('last_move', {route}), 677, 23);
      if (last.capture !== null) {
        const piece = pieceName(Math.abs(last.victim));
        const detail = last.reborn === null ? text('removed_piece', {piece}) :
          text('reborn_piece', {piece, square: coordinate(last.reborn)});
        label('capture_result', detail, 707, 23);
      }
    }
    if (choices.length > 1) {
      choices.forEach((move, i) => control('choose_' + i, text('chess_promote', {piece: pieceName(move.promote)})));
    }
    if (local.from !== null && !makeMove) control('reset', text('chess_reset'));
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view, scene) {
    const last = view.last_move;
    if (!last) return [];
    const moves = [last];
    const distance = last.to - last.from;
    if (Math.abs(view.board[last.to]) === 6 && Math.abs(distance) === 2) {
      const direction = Math.sign(distance);
      moves.push({from: last.from - 4 + (direction > 0 ? 7 : 0), to: last.to - direction});
    }
    if (last.reborn !== null) moves.push({from: last.capture, to: last.reborn});
    return moves.filter(move => scene.pieces.some(piece => piece.id === 'man_' + move.to))
      .map(move => ({piece_id: 'man_' + move.to, path: [move.from, move.to].map(square =>
        ({board: BOARD, position: position(square)}))}));
  },
};
