const BOARD = 'board_0';
const UNIT = 55;
const LEFT = 21;
const TOP = 79;
const FILES = 'abcdefghij';
const PIECES = '.PNBRQK';

const position = square => ({
  x: (square % 10 + .5) * UNIT,
  y: (7.5 - Math.floor(square / 10)) * UNIT,
});
const coordinate = square => FILES[square % 10] + (Math.floor(square / 10) + 1);
const pieceId = square => 'chess_' + square;
const castle = move => move.to > move.from ? '0-0' : '0-0-0';

function frame(id, square, color, width, inset) {
  const pos = position(square);
  const x = LEFT + pos.x, y = TOP + pos.y, radius = UNIT / 2 - inset;
  return {id, color, width, points: [
    {x: x - radius, y: y - radius}, {x: x + radius, y: y - radius},
    {x: x + radius, y: y + radius}, {x: x - radius, y: y + radius},
    {x: x - radius, y: y - radius},
  ]};
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && turn != null && seat === turn;
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const side = index => text(index === 0 ? 'white' : 'black');
    const pieceName = token => text('piece_' + token.toUpperCase());
    const isCastle = move => board[move.from]?.toUpperCase() === 'K' && Math.abs(move.to - move.from) === 3;
    const isCapture = move => board[move.to] !== '.' ||
      (board[move.from]?.toUpperCase() === 'P' && move.from % 10 !== move.to % 10);
    const sources = new Map();
    for (const move of active ? view.options || [] : []) {
      if (!sources.has(move.from)) sources.set(move.from, []);
      sources.get(move.from).push(move);
    }

    let selected = null, destination = null, makeMove;
    if (previous?.count === state.move_count && previous?.seat === seat && sources.has(previous?.selected)) {
      selected = previous.selected;
      destination = previous.destination;
    }
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const squareEvent = /^(from|to)_0_(\d+)$/.exec(event);
    if (event === 'reset') {
      selected = null;
      destination = null;
    } else if (squareEvent && destination == null) {
      const square = Number(squareEvent[2]);
      if (squareEvent[1] === 'from' && sources.has(square)) {
        selected = selected === square ? null : square;
      } else if (squareEvent[1] === 'to') {
        const choices = sources.get(selected)?.filter(move => move.to === square) || [];
        if (choices.length === 1) makeMove = choices[0];
        else if (choices.length) destination = square;
      }
    } else if (/^choose_\d+$/.test(event) && destination != null) {
      makeMove = sources.get(selected)?.filter(move => move.to === destination)[Number(event.slice(7))];
    }
    if (makeMove) {
      selected = null;
      destination = null;
    }

    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f7f2e7') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const control = (id, value) => scene.controls.push({id, label: value, kind: 'button'});
    const finished = view.over || state.status === 'over';
    const sideToMove = turn ?? view.seat;
    if (finished) {
      const result = view.draw ? 'board_draw' : view.winner != null ? 'board_wins' : 'board_finished';
      label('status', text(result, {name: view.winner != null ? side(view.winner) : ''}), LEFT, 9, 31);
      if (view.end_reason) label('guide', text(view.end_reason), LEFT, 48, 24, '#ffdf9a');
    } else if (sideToMove != null) {
      const status = view.check_square != null ? 'turn_check' : 'turn_color';
      label('status', text(status, {side: side(sideToMove)}), LEFT, 9, 31);
      if (active) {
        const guide = destination != null ? 'select_promotion' : selected == null ? 'select_piece' : 'select_square';
        label('guide', text(guide), LEFT, 48, 24, '#ffdf9a');
      } else if (state.players?.[sideToMove]?.kind === 'computer') {
        label('guide', text('computer_thinking'), LEFT, 48, 24, '#ffdf9a');
      }
    }

    for (let i = 0; i < 10; i++) {
      label('file_' + i, FILES[i], LEFT + (i + .5) * UNIT - 5, TOP + 8 * UNIT + 2, 20);
    }
    for (let i = 0; i < 8; i++) {
      label('rank_' + i, String(8 - i), 4, TOP + (i + .5) * UNIT - 11, 19);
    }
    const last = view.last_move;
    if (last) {
      const squares = [last.from, last.to, last.rook_from, last.rook_to].filter(Number.isInteger);
      for (const square of squares) scene.paths.push(frame('last_' + square, square, '#ffd770', 4, 3));
      const move = last.rook_from == null
        ? coordinate(last.from) + (last.capture ? ' × ' : '–') + coordinate(last.to) + (last.promo ? '=' + last.promo : '')
        : castle(last);
      label('last', text('last_move', {move}), LEFT, 548, 20);
    }
    label('archbishop', text('archbishop_legend'), LEFT, 574, 21);
    label('chancellor', text('chancellor_legend'), LEFT, 597, 21);
    if (view.check_square != null) {
      scene.paths.push(frame('check', view.check_square, '#ff7769', 5, 6));
    }

    const options = sources.get(selected) || [];
    const targets = new Map(options.map(move => [move.to, move]));
    for (const [square, value] of board.entries()) {
      const pos = position(square);
      const move = destination == null ? targets.get(square) : undefined;
      const source = destination == null && sources.has(square);
      const occupied = value !== '.';
      let pieceLabel;
      if (occupied) {
        const token = value.toUpperCase();
        const white = value === token;
        const color = white ? 'white' : 'black';
        const standard = PIECES.indexOf(token);
        pieceLabel = text('named_piece', {side: side(white ? 0 : 1), piece: pieceName(token), square: coordinate(square)});
        scene.pieces.push({id: pieceId(square), board: BOARD, position: pos,
          actions: [], aria_label: pieceLabel, type: standard > 0 ? 'chess_piece' : color + '_fairy',
          ...(standard > 0 ? {asset: color + '_' + standard} : {text: token})});
      }
      if (square === selected || square === destination) {
        scene.paths.push(frame('selection_' + square, square, '#fff2a4', 5, 7));
      } else if (move && (isCapture(move) || isCastle(move))) {
        scene.paths.push(frame('target_' + square, square, '#92f8dd', 5, 7));
      } else if (move) {
        scene.pieces.push({id: 'hint_' + square, type: 'hint', board: BOARD, position: pos, actions: []});
      } else if (source) {
        scene.pieces.push({id: 'available_' + square, type: 'available', board: BOARD,
          position: {x: pos.x + 19, y: pos.y + 19}, z: 1, actions: []});
      }
      if (!move && !source) continue;
      const targetLabel = move ? isCastle(move) ? 'castle_target' : isCapture(move)
        ? 'capture_target' : 'chess_destination' : 'chess_origin';
      scene.targets.push({
        id: (move ? 'to' : 'from') + '_0_' + square, board: BOARD, position: pos,
        hit_area: {x: 0, y: 0, width: UNIT - 1, height: UNIT - 1}, color: '#00000000',
        aria_label: text(targetLabel, {square: coordinate(square), castle: move ? castle(move) : '',
          piece: pieceLabel || ''}),
      });
    }
    if (destination != null) {
      options.filter(move => move.to === destination).forEach((move, i) =>
        control('choose_' + i, text('chess_promote', {piece: pieceName(move.promo)})));
    }
    if (selected != null) control('reset', text('chess_reset'));
    return {scene, local_state: {count: state.move_count, seat, selected, destination},
      ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return [];
    const paths = [[last.from, last.to]];
    if (last.rook_from != null) paths.push([last.rook_from, last.rook_to]);
    return paths.map(([from, to]) => ({
      piece_id: pieceId(to),
      path: [from, to].map(square => ({board: BOARD, position: position(square)})),
    }));
  },
};
