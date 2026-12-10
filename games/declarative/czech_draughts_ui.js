// Build the turn from prefixes of complete, server-approved paths.
const N = 8;
const CELL = 69;
const BOARD = 'board_0';
const ORIGIN = {x: 25, y: 95};

const row = square => Math.floor(square / N);
const column = square => square % N;
const coordinate = square => String.fromCharCode(97 + column(square)) + (N - row(square));
const position = square => ({x: (column(square) + 0.5) * CELL, y: (row(square) + 0.5) * CELL});
const pointOnBoard = square => {
  const point = position(square);
  return {x: ORIGIN.x + point.x, y: ORIGIN.y + point.y};
};
const pieceId = square => 'man_' + square;

function jumpedPiece(board, from, to, origin) {
  const dy = Math.sign(row(to) - row(from));
  const dx = Math.sign(column(to) - column(from));
  const stride = dy * N + dx;
  for (let square = from + stride; square !== to; square += stride) {
    if (square !== origin && board[square]) return square;
  }
  return undefined;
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
    const options = active ? (view.options || []) : [];
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const sideName = index => text(index === 0 ? 'light' : 'dark');
    const sources = new Set(options.map(move => move.path[0]));
    const matching = path => options.filter(move => path.every((square, index) => square === move.path[index]));
    let path = previous?.count === state.move_count && previous?.seat === seat &&
      previous.path?.length && matching(previous.path).length ? previous.path : [];

    const event = message.event;
    const dragging = active && event?.type === 'drop' && path.length &&
      event.piece_id === pieceId(path[path.length - 1]);
    const target = !active ? '' : event?.type === 'tap' ? event.id : dragging ? event.target_id : '';
    const hit = /^(from|to)_0_(\d+)$/.exec(target);
    let makeMove;
    if (hit) {
      const square = Number(hit[2]);
      if (hit[1] === 'from' && path.length < 2 && sources.has(square)) {
        path = path[0] === square ? [] : [square];
      } else if (hit[1] === 'to' && path.length) {
        const extended = [...path, square];
        const routes = matching(extended);
        if (routes.length) {
          if (routes[0].path.length === extended.length) {
            makeMove = routes[0];
            path = [];
          } else {
            path = extended;
          }
        }
      }
    } else if (target === 'reset' || (path.length === 1 && target === pieceId(path[0]))) {
      path = [];
    }

    const origin = path[0];
    const landing = path[path.length - 1];
    const routes = path.length ? matching(path) : [];
    const destinations = new Set(routes.map(move => move.path[path.length]));
    const previewCaptures = new Set(path.slice(1).map((to, index) => jumpedPiece(board, path[index], to, origin)));
    const firstRoute = options[0]?.path;
    const captureRequired = firstRoute && jumpedPiece(board, firstRoute[0], firstRoute[1], firstRoute[0]) !== undefined;
    const kingRequired = captureRequired && board[firstRoute[0]] % 2 === 0;
    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const label = (id, value, x, y, font_size, color = '#fff4df') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const tile = (id, type, square, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: position(square), actions: [], ...extra});
    const last = view.last_move;
    let side = turn;
    let status = Number.isInteger(turn) ? text('turn', {side: sideName(turn)}) : text('title');
    let prompt = '';
    if (state.status === 'over' || view.over) {
      side = view.winner;
      status = Number.isInteger(side) ? text('board_wins', {name: sideName(side)})
        : text(view.draw ? 'board_draw' : 'board_finished');
      if (view.draw) prompt = text('draw_limit');
      if (Number.isInteger(side)) {
        const opponentHasPieces = board.some(value => value && (value <= 2 ? 0 : 1) !== side);
        prompt = text(opponentHasPieces ? 'won_blocked' : 'won_capture');
      }
    } else if (active && !makeMove) {
      prompt = path.length > 1 ? text('chess_continue') :
        path.length ? text(captureRequired ? 'pick_jump' : 'pick_landing') :
        text(kingRequired ? 'pick_king' : captureRequired ? 'pick_capture' : 'pick_piece');
    }
    if (Number.isInteger(side)) {
      scene.pieces.push({id: 'turn_piece', type: side === 0 ? 'light_man' : 'dark_man',
        board: 'background', position: {x: 43, y: 31}, actions: []});
    }
    label('status', status, Number.isInteger(side) ? 70 : 25, 12, 31);
    if (prompt) label('prompt', prompt, 25, 55, 26);

    for (let index = 0; index < N; index++) {
      label('file_' + index, String.fromCharCode(97 + index), ORIGIN.x + (index + 0.5) * CELL - 4, 649, 17);
      label('rank_' + index, String(N - index), 3, ORIGIN.y + (index + 0.5) * CELL - 9, 17);
    }
    for (const [square, original] of board.entries()) {
      const source = !makeMove && path.length < 2 && sources.has(square);
      const target = !makeMove && destinations.has(square);
      const selected = square === landing;
      const value = selected ? board[origin] : square === origin ? 0 : original;
      if (last?.path.includes(square)) tile('last_' + square, 'trail', square);
      if (selected) tile('selected_' + square, 'selected', square);
      else if (source) tile('source_' + square, 'source', square);

      if (value) {
        tile(pieceId(square), value <= 2 ? 'light_man' : 'dark_man', square,
          {
            text: value % 2 === 0 ? '◆' : '',
            ...(selected ? {
              selected: true,
              actions: path.length === 1 ? ['tap', 'move'] : ['move'],
              move_targets: [...destinations].map(to => 'to_0_' + to),
              aria_label: text('chess_reset'),
            } : {}),
          });
      }
      if (previewCaptures.has(square)) tile('victim_' + square, 'jump', square, {text: '×'});
      if (target) tile('hint_' + square, captureRequired ? 'jump' : 'hint', square,
        captureRequired ? {text: '×'} : {});
      if (target || (source && !selected)) {
        scene.targets.push({id: (target ? 'to_0_' : 'from_0_') + square,
          board: BOARD, position: position(square),
          hit_area: {x: -(CELL - 1) / 2, y: -(CELL - 1) / 2, width: CELL - 1, height: CELL - 1},
          color: '#00000000',
          aria_label: text(target ? (captureRequired ? 'jump_at' : 'chess_destination') : 'chess_origin',
            {square: coordinate(square)})});
      }
    }

    if (path.length > 1) {
      scene.paths.push({id: 'route', color: '#f7ca67', width: 4, points: path.map(pointOnBoard)});
    }
    if (path.length) scene.controls.push({id: 'reset', kind: 'button', label: text('chess_reset')});
    if (last) {
      label('last', text(last.captured.length ? 'last_capture' : 'last_move', {
        from: coordinate(last.path[0]), to: coordinate(last.path[last.path.length - 1]),
        count: last.captured.length,
      }), 25, 676, 22);
      if (last.promoted) label('crowned', text('crowned'), 25, 704, 21);
    } else {
      label('king_key', text('king_key'), 25, 676, 22);
    }
    return {scene, local_state: {count: state.move_count, seat, path}, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view, scene) {
    const path = view.last_move?.path;
    if (!path) return null;
    const piece = pieceId(path[path.length - 1]);
    if (!scene.pieces.some(item => item.id === piece)) return [];
    return [{piece_id: piece, path: path.map(square => ({board: BOARD, position: position(square)})),
      duration_ms: Math.min(1800, 220 * (path.length - 1))}];
  }
};
