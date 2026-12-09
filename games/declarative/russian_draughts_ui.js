// Build each turn from prefixes of complete, server-approved paths.
const SIZE = 8;
const CELL = 69;
const BOARD = 'board_0';
const LEFT = 25;
const TOP = 107;

const row = square => Math.floor(square / SIZE);
const column = square => square % SIZE;
const coordinate = square => String.fromCharCode(97 + column(square)) + (SIZE - row(square));
const position = square => ({x: (column(square) + 0.5) * CELL, y: (row(square) + 0.5) * CELL});
const boardPoint = square => {
  const {x, y} = position(square);
  return {x: LEFT + x, y: TOP + y};
};
const checkerId = (view, square) => 'checker_' + (view.piece_ids?.[square] ?? square);
const targetId = square => 'to_0_' + square;
const landingSquare = id => {
  const hit = /^to_0_(\d+)$/.exec(id);
  return hit ? Number(hit[1]) : undefined;
};

function jumpedPiece(board, from, to, origin) {
  const stride = Math.sign(row(to) - row(from)) * SIZE + Math.sign(column(to) - column(from));
  for (let square = from + stride; square !== to; square += stride) {
    if (square !== origin && board[square]) return square;
  }
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const active = state.status === 'ongoing' && !view.over && !state.replay &&
      Number.isInteger(seat) && state.turn_of_player_indices?.includes(seat);
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const sideName = index => text(index === 0 ? 'light' : 'dark');
    const playerName = index => state.players?.[index]?.name || sideName(index);
    const moves = active ? (view.options || []) : [];
    const matching = path => moves.filter(move => path.every((square, index) => square === move.path[index]));
    const sources = new Map(moves.map(move => [checkerId(view, move.path[0]), move.path[0]]));
    let path = previous?.count === state.move_count && previous?.seat === seat &&
      previous.path?.length && matching(previous.path).length ? previous.path : [];

    const event = active ? message.event : null;
    let makeMove;
    const chooseLanding = (prefix, square) => {
      if (square === undefined) return;
      const next = [...prefix, square];
      const routes = matching(next);
      if (!routes.length) return;
      makeMove = routes.find(move => move.path.length === next.length);
      path = makeMove ? [] : next;
    };
    if (event?.type === 'tap') {
      if (event.id === 'reset') {
        path = [];
      } else if (path.length < 2 && sources.has(event.id)) {
        const source = sources.get(event.id);
        path = path[0] === source ? [] : [source];
      } else if (path.length) {
        chooseLanding(path, landingSquare(event.id));
      }
    } else if (event?.type === 'drop') {
      const source = sources.get(event.piece_id);
      if (source !== undefined && (path.length < 2 || path[0] === source)) {
        chooseLanding(path[0] === source ? path : [source], landingSquare(event.target_id));
      }
    }

    const origin = path[0];
    const current = path[path.length - 1];
    const nextSquares = prefix => [...new Set(matching(prefix).map(move => move.path[prefix.length]))];
    const selectedDestinations = path.length ? nextSquares(path) : [];
    const previews = new Set(path.slice(1).map((to, i) => jumpedPiece(board, path[i], to, origin)));
    const first = moves[0]?.path;
    const capture = first && jumpedPiece(board, first[0], first[1], first[0]) !== undefined;
    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const label = (id, value, x, y, font_size, color = '#fff4df') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const tile = (id, type, square, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: position(square), actions: [], ...extra});

    const last = view.last_move;
    let side = turn;
    let status = Number.isInteger(turn) ? text('turn_named', {name: playerName(turn)}) : text('title');
    let prompt = '';
    if (state.status === 'over' || view.over) {
      side = view.winner;
      status = Number.isInteger(side) ? text('board_wins', {name: view.winner_name || playerName(side)}) :
        text(view.draw ? 'board_draw' : 'board_finished');
      if (view.draw) prompt = text('draw_limit');
      if (Number.isInteger(side)) {
        const opponentHasPieces = board.some(value => value && (value <= 2 ? 0 : 1) !== side);
        prompt = text(opponentHasPieces ? 'won_blocked' : 'won_capture');
      }
    } else if (state.replay) {
      prompt = text('history');
    } else if (active) {
      prompt = path.length > 1 ? text('chess_continue') :
        path.length ? text(capture ? 'pick_jump' : 'pick_landing') :
        text(capture ? 'pick_capture' : 'pick_piece');
    }
    if (Number.isInteger(side)) {
      scene.pieces.push({id: 'turn_checker', type: side === 0 ? 'light_chip' : 'dark_chip',
        board: 'background', position: {x: 43, y: 29}, actions: [], aria_label: sideName(side)});
    }
    const statusSize = Math.min(30, Math.max(16, Math.floor(800 / Array.from(status).length)));
    label('status', status, Number.isInteger(side) ? 66 : LEFT, 14, statusSize);
    if (prompt) label('prompt', prompt, LEFT, 47, 23);
    if (last) {
      label('recent', text(last.captured.length ? 'last_capture' : 'last_move', {
        from: coordinate(last.path[0]), to: coordinate(last.path[last.path.length - 1]),
        count: last.captured.length,
      }), LEFT, 76, 21, '#dce8e4');
    }

    for (let i = 0; i < SIZE; i++) {
      label('file_' + i, String.fromCharCode(97 + i), LEFT + (i + 0.5) * CELL - 5, 662, 17);
      label('rank_' + i, String(SIZE - i), 8, TOP + (i + 0.5) * CELL - 10, 17);
    }
    if (last) {
      for (const square of new Set(last.path)) tile('last_' + square, 'trail', square);
    }
    const targets = new Set();
    for (const [square, value] of board.entries()) {
      if (!value) continue;
      const id = checkerId(view, square);
      const selected = square === origin;
      const source = sources.has(id) && (path.length < 2 || selected);
      const at = selected ? current : square;
      const moveTargets = source ? (selected ? selectedDestinations : nextSquares([square])) : [];
      const side = value <= 2 ? 0 : 1;
      const king = value % 2 === 0 || (selected && path.some(landing =>
        row(landing) === (side === 0 ? 0 : SIZE - 1)));
      if (selected || source) tile('select_' + square, selected ? 'selected' : 'source', at);
      tile(id, side === 0 ? 'light_man' : 'dark_man', at, {
        text: king ? '◆' : '',
        aria_label: text(king ? 'king_at' : 'checker_at', {side: sideName(side), square: coordinate(at)}),
        actions: source ? (path.length < 2 ? ['tap', 'move'] : ['move']) : [],
        ...(source ? {move_targets: moveTargets.map(targetId), selected} : {}),
        ...(previews.has(square) ? {opacity: 0.45} : {}),
      });
      for (const point of moveTargets) targets.add(point);
    }
    for (const square of selectedDestinations) {
      tile('hint_' + square, capture ? 'jump' : 'hint', square, capture ? {text: '×'} : {});
    }
    for (const square of targets) {
      scene.targets.push({id: targetId(square), board: BOARD, position: position(square),
        hit_area: {x: -34, y: -34, width: 68, height: 68}, color: '#00000000',
        aria_label: text(capture ? 'jump_at' : 'chess_destination', {square: coordinate(square)})});
    }

    if (path.length > 1) {
      scene.paths.push({id: 'route', color: '#ffdb75', width: 4, points: path.map(boardPoint)});
    }
    if (path.length) scene.controls.push({id: 'reset', kind: 'button', label: text('chess_reset')});
    const crownedInPreview = path.length > 1 && board[origin] % 2 !== 0 &&
      path.some(landing => row(landing) === (turn === 0 ? 0 : SIZE - 1));
    label('legend', text(crownedInPreview || last?.promoted ? 'crowned' : 'king_key'), LEFT, 684, 20);
    return {scene, local_state: {count: state.move_count, seat, path}, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view, scene) {
    const path = view.last_move?.path;
    if (!path) return null;
    const piece_id = checkerId(view, path[path.length - 1]);
    if (!scene.pieces.some(piece => piece.id === piece_id)) return [];
    return [{piece_id, path: path.map(square => ({board: BOARD, position: position(square)})),
      duration_ms: Math.min(1440, 300 * (path.length - 1))}];
  }
};
