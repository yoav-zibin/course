const UNIT = 69;
const BOARD_X = 25;
const BOARD_Y = 122;
const SPECIES = 'PNBRQK';
const PROMOTIONS = 'QRBNK';

const position = square => ({
  x: (square % 8 + 0.5) * UNIT,
  y: (7.5 - Math.floor(square / 8)) * UNIT,
});
const coordinate = square => String.fromCharCode(97 + square % 8) + (1 + Math.floor(square / 8));

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const over = state.status === 'over' || view.over;
    const active = state.status === 'ongoing' && !over && !state.replay && Number.isInteger(seat) && seat === turn;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const sideName = side => text(side === 0 ? 'white' : 'black');
    const pieceName = token => text('piece_' + token.toLowerCase());
    const moves = active ? (view.options || []) : [];
    const sources = new Set(moves.map(move => move.from));
    const local = {count: state.move_count, seat, from: null, to: null, submitted: false};
    if (active && previous && previous.count === local.count && previous.seat === seat && sources.has(previous.from)) {
      local.from = previous.from;
      local.to = previous.to;
      local.submitted = message.type === 'ui_event' && previous.submitted;
    }

    const choices = square => moves.filter(move => move.from === local.from && move.to === square);
    const event = active && !local.submitted && message.event?.type === 'tap' ? message.event.id : '';
    const origin = /^from_(\d+)$/.exec(event);
    const destination = /^to_(\d+)$/.exec(event);
    const promotion = /^promote_([QRBNK])$/.exec(event);
    let makeMove;
    if (origin && local.to === null && sources.has(Number(origin[1]))) {
      const square = Number(origin[1]);
      local.from = local.from === square ? null : square;
    } else if (destination && local.to === null) {
      const square = Number(destination[1]);
      const legal = choices(square);
      if (legal.length === 1) makeMove = legal[0];
      else if (legal.length > 1) local.to = square;
    } else if (promotion && local.to !== null) {
      makeMove = choices(local.to).find(move => move.promo === promotion[1]);
    } else if (event === 'clear') {
      local.from = null;
      local.to = null;
    }
    if (makeMove) local.submitted = true;

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f6efdb') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, square, extra = {}) =>
      scene.pieces.push({id, type, board: 'board_0', position: position(square), actions: [], ...extra});
    const control = (id, value) => scene.controls.push({id, label: value, kind: 'button'});
    const last = view.last_move;
    const canChoose = active && !local.submitted && local.to === null;
    const destinations = new Set(moves.filter(move => move.from === local.from).map(move => move.to));
    const isCapture = square => board[square] !== '.' ||
      (board[local.from]?.toUpperCase() === 'P' && square % 8 !== local.from % 8);

    label('title', text('title'), 24, 13, 32);
    let instruction;
    if (over) {
      const winner = view.winner;
      if (winner === 0 || winner === 1) {
        label('status', text('wins', {side: sideName(winner)}), 24, 52, 27);
        const missing = [...SPECIES].find(type => !board.includes(winner === 0 ? type.toLowerCase() : type));
        if (missing) instruction = text('extinct_' + missing.toLowerCase(), {side: sideName(1 - winner)});
      } else if (view.draw) {
        label('status', text('board_draw'), 24, 52, 27);
        instruction = text(view.plies_left === 0 ? 'draw_limit' : 'draw_blocked');
      } else {
        label('status', text('board_finished'), 24, 52, 27);
      }
    } else if (turn === 0 || turn === 1) {
      label('status', text('turn', {side: sideName(turn)}), 24, 52, 27);
      if (!active) instruction = text('goal');
      else if (local.submitted) instruction = text('played');
      else if (local.to !== null) {
        const pawn = seat === 0 ? 'P' : 'p';
        instruction = text(board.filter(token => token === pawn).length === 1 ? 'last_pawn' : 'choose_promotion');
      } else if (local.from !== null) instruction = text('choose_destination', {square: coordinate(local.from)});
      else instruction = text(state.move_count === 0 ? 'opening' : 'choose_piece');
    }
    if (instruction) label('instruction', instruction, 24, 87, 20, '#e8d6a9');

    for (let index = 0; index < 8; index++) {
      label('file_' + index, coordinate(index)[0], BOARD_X + (index + 0.5) * UNIT - 5, BOARD_Y + 8 * UNIT + 4, 17);
      label('rank_' + index, String(8 - index), 7, BOARD_Y + (index + 0.5) * UNIT - 9, 17);
    }
    for (const [square, token] of board.entries()) {
      const source = canChoose && sources.has(square);
      const target = canChoose && destinations.has(square);
      const selected = square === local.from || square === local.to;
      const lastSquare = last && (square === last.from || square === last.to);
      if (selected || target || source || lastSquare) {
        const marker = selected ? 'selected' : target ? (isCapture(square) ? 'capture' : 'hint') :
          source ? 'movable' : 'last_square';
        piece('mark_' + square, marker, square);
      }
      if (token !== '.') {
        const type = token.toUpperCase();
        const color = token === type ? 'white' : 'black';
        piece('man_' + square, 'chess_piece', square, {asset: color + '_' + (SPECIES.indexOf(type) + 1)});
      }
      if (!source && !target) continue;
      scene.targets.push({
        id: (target ? 'to_' : 'from_') + square,
        board: 'board_0',
        position: position(square),
        hit_area: {x: -UNIT / 2, y: -UNIT / 2, width: UNIT, height: UNIT},
        color: '#00000000',
        aria_label: text(source ? 'select_piece' : isCapture(square) ? 'capture_on' : 'chess_destination',
          {square: coordinate(square), ...(source ? {piece: pieceName(token)} : {})}),
      });
    }

    if (last) {
      label('last_move', text(last.capture ? 'last_capture' : 'last_move', {
        from: coordinate(last.from), to: coordinate(last.to),
      }), 24, 704, 20);
    }
    if (active && local.to !== null && !local.submitted) {
      for (const type of PROMOTIONS) {
        if (choices(local.to).some(move => move.promo === type)) {
          control('promote_' + type, text('chess_promote', {piece: pieceName(type)}));
        }
      }
    }
    if (active && local.from !== null && !local.submitted) control('clear', text('chess_reset'));
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
