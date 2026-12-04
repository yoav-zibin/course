const BOARD = 'board_0';
const UNIT = 55;
const LEFT = 25;
const TOP = 81;
const FILES = 'abcdefghij';
const STANDARD = '.PNBRQK';
const NAMES = {P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen',
  K: 'king', M: 'marshal', C: 'cardinal'};

const position = square => ({
  x: (square % 10 + .5) * UNIT,
  y: (7.5 - Math.floor(square / 10)) * UNIT,
});
const coordinate = square => FILES[square % 10] + (Math.floor(square / 10) + 1);
const pieceId = square => 'man_0_' + square;
const castle = move => move.to > move.from ? '0-0' : '0-0-0';
const rookSquares = (from, to) => to > from ? [from + 5, to - 1] : [from - 4, to + 1];

function outline(id, square, color, width, inset) {
  const pos = position(square);
  const x = LEFT + pos.x, y = TOP + pos.y, r = UNIT / 2 - inset;
  return {id, color, width, points: [
    {x: x - r, y: y - r}, {x: x + r, y: y - r},
    {x: x + r, y: y + r}, {x: x - r, y: y + r},
    {x: x - r, y: y - r},
  ]};
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const board = view.board || '';
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && turn != null && seat === turn;
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const side = index => text(index === 0 ? 'white' : 'black');
    const pieceName = token => text(NAMES[token.toUpperCase()]);
    const isCastle = move => board[move.from]?.toUpperCase() === 'K' && Math.abs(move.to - move.from) === 3;
    const isCapture = move => board[move.to] !== '_' ||
      (board[move.from]?.toUpperCase() === 'P' && move.to === view.ep && move.from % 10 !== move.to % 10);
    const sources = new Map();
    for (const move of active ? view.moves : []) {
      if (!sources.has(move.from)) sources.set(move.from, []);
      sources.get(move.from).push(move);
    }

    const sameTurn = active && previous?.count === state.move_count && previous?.seat === seat;
    let selected = sameTurn && sources.has(previous.selected) ? previous.selected : null;
    let destination = selected != null ? previous.destination : null;
    let offer = sameTurn && previous.offer === true;
    let resign = sameTurn && previous.resign === true;
    let makeMove;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const squareEvent = /^(from|to)_0_(\d+)$/.exec(event);
    const choicesAt = square => sources.get(selected)?.filter(move => move.to === square) || [];
    if (event === 'reset') {
      selected = null;
      destination = null;
    } else if (squareEvent && destination == null) {
      const square = Number(squareEvent[2]);
      if (squareEvent[1] === 'from' && sources.has(square)) {
        selected = selected === square ? null : square;
      } else if (squareEvent[1] === 'to') {
        const choices = choicesAt(square);
        if (choices.length === 1) makeMove = choices[0];
        else if (choices.length) destination = square;
      }
    } else if (/^choose_\d+$/.test(event) && destination != null) {
      makeMove = choicesAt(destination)[Number(event.slice(7))];
    } else if (event === 'offer_draw' && view.ply > 0) {
      offer = !offer;
    } else if (event === 'confirm_resign') {
      resign = !resign;
    }

    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f7f2e7') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const control = (id, value) => scene.controls.push({id, label: value, kind: 'button'});
    const last = view.last;
    const [from, to] = last || [-1, -1];
    const lastCastle = from >= 0 && board[to]?.toUpperCase() === 'K' && Math.abs(to - from) === 3;

    if (view.result || state.status === 'over') {
      label('status', view.winner >= 0 ? text('board_wins', {name: side(view.winner)}) :
        text(view.result ? 'board_draw' : 'board_finished'), LEFT, 8, 31);
      if (view.result) label('guide', text(view.result === 'resign' ? 'resigned' : view.result), LEFT, 47, 23, '#ffdf9a');
    } else if (view.active != null) {
      label('status', text(view.check ? 'embassy_turn_check' : 'embassy_turn', {side: side(view.active)}), LEFT, 8, 31);
      if (active) {
        const guide = destination != null ? 'embassy_promotion' : selected == null ? 'embassy_select' : 'embassy_destination';
        label('guide', text(guide), LEFT, 47, 23, '#ffdf9a');
      }
    }

    for (let i = 0; i < 10; i++) {
      label('file_' + i, FILES[i], LEFT + (i + .5) * UNIT - 5, TOP + 8 * UNIT + 2, 19);
    }
    for (let i = 0; i < 8; i++) {
      label('rank_' + i, String(8 - i), 6, TOP + (i + .5) * UNIT - 10, 18);
    }
    if (from >= 0) {
      const squares = lastCastle ? [from, to, ...rookSquares(from, to)] : [from, to];
      for (const square of squares) scene.paths.push(outline('last_' + square, square, '#ffd770', 3, 3));
      const move = lastCastle ? castle({from, to}) : coordinate(from) + ' → ' + coordinate(to);
      label('last', text('embassy_last', {move}), LEFT, 550, 22);
    }
    label('marshal', text('embassy_marshal'), LEFT, 580, 21);
    label('cardinal', text('embassy_cardinal'), LEFT, 604, 21);
    if (view.check && (!view.result || view.result === 'checkmate')) {
      const king = board.indexOf(view.active === 0 ? 'K' : 'k');
      if (king >= 0) scene.paths.push(outline('check', king, '#ff7769', 5, 6));
    }

    const targets = new Map((sources.get(selected) || []).map(move => [move.to, move]));
    for (const [square, value] of Array.from(board).entries()) {
      const pos = position(square);
      const move = destination == null ? targets.get(square) : undefined;
      const source = destination == null && sources.has(square);
      let pieceLabel;
      if (value !== '_') {
        const token = value.toUpperCase();
        const white = value === token;
        const color = white ? 'white' : 'black';
        const standard = STANDARD.indexOf(token);
        pieceLabel = text('embassy_piece', {side: side(white ? 0 : 1), piece: pieceName(token), square: coordinate(square)});
        scene.pieces.push({id: pieceId(square), board: BOARD, position: pos,
          actions: [], aria_label: pieceLabel, type: standard > 0 ? 'chess_piece' : color + '_fairy',
          ...(standard > 0 ? {asset: color + '_' + standard} : {text: token})});
      }
      if (square === selected || square === destination) {
        scene.paths.push(outline('selection_' + square, square, '#fff2a4', 5, 7));
      } else if (move && (isCapture(move) || isCastle(move))) {
        scene.paths.push(outline('target_' + square, square, '#92f8dd', 5, 7));
      } else if (move) {
        scene.pieces.push({id: 'hint_' + square, type: 'hint', board: BOARD, position: pos, actions: []});
      } else if (source) {
        scene.pieces.push({id: 'available_' + square, type: 'available', board: BOARD,
          position: {x: pos.x + 19, y: pos.y + 19}, z: 1, actions: []});
      }
      if (!move && !source) continue;
      const targetLabel = move ? isCastle(move) ? 'embassy_castle' : isCapture(move)
        ? 'embassy_capture' : 'chess_destination' : 'embassy_choose_piece';
      scene.targets.push({
        id: (move ? 'to' : 'from') + '_0_' + square, board: BOARD, position: pos,
        hit_area: {x: 0, y: 0, width: UNIT - 1, height: UNIT - 1}, color: '#00000000',
        aria_label: text(targetLabel, {square: coordinate(square), castle: move ? castle(move) : '', piece: pieceLabel}),
      });
    }
    if (destination != null) {
      choicesAt(destination).forEach((move, i) =>
        control('choose_' + i, text('chess_promote', {piece: pieceName(move.promote)})));
    }
    if (selected != null) control('reset', text('chess_reset'));
    if (active) {
      const actions = [];
      if (view.claim_now) actions.push([text('claim'), {type: 'claim'}]);
      for (const index of view.claim_moves) {
        const {from, to, promote} = view.moves[index];
        const args = {from: coordinate(from), to: coordinate(to)};
        const description = promote ? text('embassy_claim_promotion', {...args, piece: pieceName(promote)}) :
          text('claim_after', args);
        actions.push([description, {type: 'claim', from, to, promote}]);
      }
      if (view.offer === 1 - seat && view.ply >= 2) actions.push([text('accept'), {type: 'accept'}]);
      if (view.ply > 0) control('offer_draw', text(offer ? 'embassy_cancel_offer' : 'offer_draw'));
      control('confirm_resign', text(resign ? 'embassy_keep_playing' : 'resign'));
      if (resign) actions.push([text('chess_resign_confirm'), {type: 'resign'}]);
      actions.forEach(([description, move], index) => {
        const id = 'draw_action_' + index;
        control(id, description);
        if (event === id) makeMove = move;
      });
    }
    if (makeMove) {
      if (offer && !makeMove.type) makeMove = {...makeMove, offer: true};
      selected = null;
      destination = null;
      offer = false;
      resign = false;
    }
    return {scene, local_state: {count: state.move_count, seat, selected, destination, offer, resign},
      ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const [from, to] = view.last || [-1, -1];
    if (from < 0) return [];
    const moves = [[from, to]];
    if (view.board[to]?.toUpperCase() === 'K' && Math.abs(to - from) === 3) moves.push(rookSquares(from, to));
    return moves.map(([start, end]) => ({
      piece_id: pieceId(end),
      path: [start, end].map(square => ({board: BOARD, position: position(square)})),
    }));
  },
};
