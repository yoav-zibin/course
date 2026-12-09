// Build each turn from the complete paths offered by the server.
const SIZE = 8;
const CELL = 69;
const BOARD = 'board_0';
const LEFT = 24;
const TOP = 99;

const row = square => Math.floor(square / SIZE);
const column = square => square % SIZE;
const number = square => Math.floor(square / 2) + 1;
const position = square => ({x: (column(square) + 0.5) * CELL, y: (row(square) + 0.5) * CELL});
const boardPoint = square => {
  const {x, y} = position(square);
  return {x: LEFT + x, y: TOP + y};
};
const pieceId = square => 'checker_' + square;
const isJump = (from, to) => Math.abs(row(from) - row(to)) === 2;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const ended = state.status === 'over' || view.over;
    const active = !ended && state.status === 'ongoing' && !state.replay &&
      Number.isInteger(seat) && state.turn_of_player_indices?.includes(seat);
    const options = active ? (view.options || []) : [];
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const side = index => text(index === 0 ? 'light' : 'dark');

    const sources = new Set(options.map(move => move.path[0]));
    const matching = path => options.filter(move => path.every((square, i) => square === move.path[i]));
    let path = previous?.count === state.move_count && previous?.seat === seat &&
      previous.path?.length && matching(previous.path).length ? previous.path : [];
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const hit = /^(from|to)_0_(\d+)$/.exec(event);
    let makeMove;
    if (hit) {
      const square = Number(hit[2]);
      if (hit[1] === 'from' && path.length < 2 && sources.has(square)) {
        path = path[0] === square ? [] : [square];
      } else if (hit[1] === 'to' && path.length) {
        const extended = [...path, square];
        const [route] = matching(extended);
        if (route) {
          if (route.path.length === extended.length) {
            makeMove = route;
            path = [];
          } else {
            path = extended;
          }
        }
      }
    } else if (event === 'reset') {
      path = [];
    }

    const origin = path[0], landing = path[path.length - 1];
    const destinations = new Set(path.length ? matching(path).map(move => move.path[path.length]) : []);
    const jumped = new Set(path.slice(1).map((square, i) => (square + path[i]) / 2));
    const capture = options.length > 0 && isJump(...options[0].path);
    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const label = (id, value, x, y, font_size, color = '#fff4df') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const tile = (id, type, square, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: position(square), actions: [], ...extra});
    const trail = (id, color, squares) => {
      scene.paths.push({id, color, width: 4, points: squares.map(boardPoint)});
    };
    const last = view.last_move;

    const indicator = ended ? view.winner : turn;
    let status = Number.isInteger(indicator) ? text('turn', {side: side(indicator)}) : text('title');
    let prompt;
    if (ended) {
      if (Number.isInteger(view.winner)) {
        status = text('board_wins', {name: side(view.winner)});
        const opponentHasPieces = board.some(piece => piece && (piece <= 2 ? 0 : 1) !== view.winner);
        prompt = text(opponentHasPieces ? 'won_blocked' : 'won_capture');
      } else {
        status = text(view.draw ? 'board_draw' : 'board_finished');
        if (view.draw) prompt = text('draw_limit');
      }
    } else if (active) {
      const promptKey = path.length > 1 ? 'chess_continue' :
        path.length ? (capture ? 'pick_jump' : 'pick_landing') : (capture ? 'pick_capture' : 'pick_piece');
      prompt = text(promptKey);
    }
    if (Number.isInteger(indicator)) {
      scene.pieces.push({id: 'turn_piece', type: indicator === 0 ? 'light_man' : 'dark_man',
        board: 'background', position: {x: 49, y: 37}, actions: []});
    }
    label('status', status, Number.isInteger(indicator) ? 86 : LEFT, 18, 32);
    if (prompt) label('prompt', prompt, LEFT, 61, 24);

    for (const [square, original] of board.entries()) {
      if ((row(square) + column(square)) % 2) continue;
      const source = path.length < 2 && sources.has(square);
      const selected = square === landing;
      const target = destinations.has(square);
      const value = selected ? board[origin] : square === origin ? 0 : original;
      label('square_' + square, String(number(square)), LEFT + column(square) * CELL + 4,
        TOP + row(square) * CELL + 3, 15, '#f9e3c7');

      if (last?.path.includes(square)) tile('last_' + square, 'trail', square);
      if (selected) tile('selected_' + square, 'selected', square);
      else if (source) tile('source_' + square, 'source', square);
      if (value) {
        tile(pieceId(square), value <= 2 ? 'light_man' : 'dark_man', square,
          value % 2 === 0 ? {text: '◆'} : {});
      }
      if (jumped.has(square)) tile('victim_' + square, 'jump', square, {text: '×'});
      if (target) tile('target_' + square, capture ? 'jump' : 'hint', square, capture ? {text: '×'} : {});
      if (source || target) {
        scene.targets.push({id: (target ? 'to_0_' : 'from_0_') + square,
          board: BOARD, position: position(square),
          hit_area: {x: -34, y: -34, width: 68, height: 68},
          color: '#00000000',
          aria_label: text(target ? (capture ? 'jump_at' : 'chess_destination') : 'chess_origin',
            {square: number(square)})});
      }
    }

    if (path.length > 1) trail('route', '#ffe2a1', path);
    if (path.length) scene.controls.push({id: 'reset', kind: 'button', label: text('chess_reset')});
    if (last) {
      label('last', text(last.captured.length ? 'last_capture' : 'last_move', {
        from: number(last.path[0]), to: number(last.path[last.path.length - 1]),
        count: last.captured.length,
      }), LEFT, 664, 23);
      if (last.promoted) label('crowned', text('crowned'), LEFT, 696, 22);
    } else if (board.length) {
      label('king_key', text('king_key'), LEFT, 664, 23);
    }
    return {scene, local_state: {count: state.move_count, seat, path}, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view, scene) {
    const path = view.last_move?.path;
    if (!path) return null;
    const piece = pieceId(path[path.length - 1]);
    if (!scene.pieces.some(item => item.id === piece)) return [];
    return [{piece_id: piece, path: path.map(square => ({board: BOARD, position: position(square)})),
      duration_ms: Math.min(1800, 230 * (path.length - 1))}];
  },
};
