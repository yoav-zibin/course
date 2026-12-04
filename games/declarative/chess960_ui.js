const BOARD = 'board_0';
const UNIT = 69;
const LEFT = 25;
const TOP = 95;
const PIECES = '.PNBRQK';

const position = square => ({
  x: (square % 8 + .5) * UNIT,
  y: (7.5 - Math.floor(square / 8)) * UNIT,
});
const coordinate = square => 'abcdefgh'[square % 8] + (Math.floor(square / 8) + 1);
const pieceId = square => 'chess_' + square;
const castle = move => move.to > move.from ? '0-0' : '0-0-0';

function frame(id, square, color, width, inset = 5) {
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
    const isCastle = move => (board[move.from] === 'K' && board[move.to] === 'R') ||
      (board[move.from] === 'k' && board[move.to] === 'r');
    const sources = new Map();
    for (const move of active ? view.options || [] : []) {
      if (!sources.has(move.from)) sources.set(move.from, []);
      sources.get(move.from).push(move);
    }

    let selected = null, destination = null, makeMove;
    if (previous && previous.count === state.move_count && previous.seat === seat && sources.has(previous.selected)) {
      selected = previous.selected;
      destination = previous.destination;
    }
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const squareEvent = /^(from|to)_0_(\d+)$/.exec(event);
    if (event === 'reset') {
      selected = null;
      destination = null;
    } else if (squareEvent) {
      const square = Number(squareEvent[2]);
      if (squareEvent[1] === 'from' && sources.has(square)) {
        selected = selected === square ? null : square;
        destination = null;
      } else if (squareEvent[1] === 'to' && sources.get(selected)?.some(move => move.to === square)) {
        destination = square;
        const choices = sources.get(selected).filter(move => move.to === square);
        if (choices.length === 1) makeMove = choices[0];
      }
    } else if (/^choose_\d+$/.test(event) && destination != null) {
      makeMove = sources.get(selected)?.filter(move => move.to === destination)[Number(event.slice(7))];
    }

    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f7f2e7') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const control = (id, value) => scene.controls.push({id, label: value, kind: 'button'});
    const side = index => text(index === 0 ? 'white' : 'black');
    const finished = state.status === 'over';
    const sideToMove = turn ?? view.seat;

    if (finished) {
      label('status', view.draw ? text('board_draw') : view.winner != null
        ? text('board_wins', {name: side(view.winner)}) : text('board_finished'), LEFT, 12, 34);
    } else if (sideToMove != null) {
      label('status', text(view.in_check ? 'turn_check' : 'turn_color', {side: side(sideToMove)}), LEFT, 12, 34);
      if (active) {
        const hint = destination != null ? 'select_promotion' : selected == null ? 'select_piece' :
          sources.get(selected).some(isCastle) ? 'select_castle' : 'select_square';
        label('hint', text(hint), LEFT, 56, 24);
      }
    }
    for (let i = 0; i < 8; i++) {
      label('file_' + i, 'abcdefgh'[i], LEFT + (i + .5) * UNIT - 5, TOP + 8 * UNIT + 4, 18);
      label('rank_' + i, String(8 - i), 6, TOP + (i + .5) * UNIT - 10, 18);
    }
    if (view.last_move) {
      const last = view.last_move;
      for (const square of new Set(Object.values(last))) {
        scene.paths.push(frame('last_' + square, square, '#ecc773', 4, 3));
      }
      const move = last.rook_from == null ? coordinate(last.from) + '–' + coordinate(last.to) :
        castle({from: last.from, to: last.rook_from});
      label('last', text('last_move', {move}), LEFT, 675, 20);
    }
    if (view.in_check && sideToMove != null) {
      const king = board.indexOf(sideToMove === 0 ? 'K' : 'k');
      if (king >= 0) scene.paths.push(frame('check', king, '#fd6c60', 5, 8));
    }

    const options = sources.get(selected) || [];
    const targets = new Map(options.map(move => [move.to, move]));
    for (const [square, value] of board.entries()) {
      const pos = position(square);
      if (value !== '.') {
        const upper = value.toUpperCase();
        const color = value === upper ? 'white' : 'black';
        scene.pieces.push({id: pieceId(square), type: 'chess_piece', board: BOARD, position: pos,
          asset: color + '_' + PIECES.indexOf(upper)});
      }
      const move = destination == null ? targets.get(square) : undefined;
      const source = destination == null && sources.has(square);
      if (square === selected || square === destination) {
        scene.paths.push(frame('selection_' + square, square, '#fff0ad', 5, 10));
      } else if (move && value !== '.') {
        scene.paths.push(frame('target_' + square, square, isCastle(move) ? '#87e1ff' : '#a1edc2', 5, 9));
      } else if (move) {
        scene.pieces.push({id: 'dot_' + square, type: 'hint', board: BOARD, position: pos});
      } else if (source) {
        scene.paths.push(frame('source_' + square, square, '#90d5b3', 2.5, 9));
      }
      if (!move && !source) continue;
      scene.targets.push({
        id: (move ? 'to' : 'from') + '_0_' + square, board: BOARD, position: pos,
        hit_area: {x: 0, y: 0, width: UNIT - 1, height: UNIT - 1}, color: '#00000000',
        aria_label: text(move ? isCastle(move) ? 'castle_target' : 'chess_destination' : 'chess_origin',
          {square: coordinate(square), castle: move ? castle(move) : ''}),
      });
    }
    if (!makeMove && destination != null) {
      options.filter(move => move.to === destination).forEach((move, i) =>
        control('choose_' + i, text('chess_promote', {piece: text('piece_' + move.promo)})));
    }
    if (selected != null && !makeMove) control('reset', text('chess_reset'));
    return {scene, local_state: {count: state.move_count, seat, selected, destination},
      ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return [];
    const paths = [[last.from, last.to]];
    if (last.rook_from != null) paths.push([last.rook_from, last.rook_to]);
    return paths.filter(([from, to]) => from !== to).map(([from, to]) => ({
      piece_id: pieceId(to),
      path: [from, to].map(square => ({board: BOARD, position: position(square)})),
    }));
  },
};
