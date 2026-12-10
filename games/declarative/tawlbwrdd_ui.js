const SIZE = 11;
const UNIT = 51;
const LEFT = 24;
const TOP = 101;
const PIECES = [null, 'attack', 'guard', 'king'];
const SYMBOLS = ['', '●', '◆', '♛'];

function position(point) {
  return {x: (point % SIZE + 0.5) * UNIT, y: (Math.floor(point / SIZE) + 0.5) * UNIT};
}

function edge(point) {
  const col = point % SIZE, row = Math.floor(point / SIZE);
  return col === 0 || col === SIZE - 1 || row === 0 || row === SIZE - 1;
}

function square(point) {
  return String.fromCharCode(65 + point % SIZE) + (SIZE - Math.floor(point / SIZE));
}

function lastSlide(before, board, actor) {
  if (before?.length !== SIZE * SIZE || board?.length !== before.length) return null;
  const removed = [], added = [];
  for (let point = 0; point < board.length; point++) {
    if (before[point] && !board[point]) removed.push(point);
    if (!before[point] && board[point]) added.push(point);
  }
  if (added.length !== 1) return null;
  const [to] = added;
  const sources = removed.filter(point => before[point] === board[to]);
  if (sources.length !== 1 || (actor != null && actor !== (board[to] === 1 ? 0 : 1))) return null;
  const [from] = sources;
  return {from, to, captures: removed.filter(point => point !== from)};
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === turn;
    const moves = active ? (view.actions || []) : [];
    const origins = new Set(moves.map(move => move.from));
    const sameFrame = previous?.count === state.move_count && previous?.replay === !!state.replay;
    const prior = state.presentation_history?.find(entry => entry.move_count === state.move_count - 1);
    const before = prior?.view?.board ??
      (previous?.count === state.move_count - 1 && previous.replay === !!state.replay ? previous.board : null);
    const last = lastSlide(before, board, state.last_move_player_index) ??
      (sameFrame ? previous.last : null);
    const local = {count: state.move_count, replay: !!state.replay, seat, board, last, source: null};
    if (sameFrame && previous.seat === seat && origins.has(previous.source)) local.source = previous.source;

    const event = active && message.event;
    let makeMove;
    if (event?.type === 'tap') {
      const source = /^piece_(\d+)$/.exec(event.id);
      const destination = /^to_(\d+)$/.exec(event.id);
      if (source && origins.has(Number(source[1]))) {
        const point = Number(source[1]);
        local.source = point === local.source ? null : point;
      } else if (destination) {
        makeMove = moves.find(move => move.from === local.source && move.to === Number(destination[1]));
      }
    } else if (event?.type === 'drop' && event.piece_id === `piece_${local.source}`) {
      makeMove = moves.find(move => move.from === local.source && event.target_id === `to_${move.to}`);
    }
    if (makeMove) local.source = null;

    const text = (key, values = {}) => (state.strings?.[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const role = index => text(index === 0 ? 'attackers' : 'defenders');
    const scene = {pieces: [], labels: [], targets: []};
    const label = (id, content, y, fontSize, x = LEFT, color = '#fff3db') => {
      const font_size = Math.min(fontSize, 1040 / Math.max(1, Array.from(content).length));
      scene.labels.push({id, text: content, x, y, font_size, color});
    };
    const makePiece = (id, type, point, props = {}) =>
      scene.pieces.push({id, type, board: 'board', position: position(point), actions: [], ...props});

    const chosen = local.source;
    let status;
    let detail;
    if (state.status === 'over') {
      if (view.draw) {
        status = text('board_draw');
        detail = text('limit');
      } else if (view.winner === 0 || view.winner === 1) {
        status = text('side_wins', {side: role(view.winner)});
        const king = board.indexOf(3);
        detail = text(king < 0 ? 'king_captured' : edge(king) ? 'king_escaped' : 'blockaded');
      } else {
        status = text('board_finished');
        detail = state.end_reason === 'timed_out' ? text('timed_out') :
          state.end_reason === 'player_left' ? text('player_left') : null;
      }
    } else if (turn === 0 || turn === 1) {
      status = text(active ? 'your_turn' : 'side_turn', {side: role(turn)});
      if (active) detail = chosen == null ? text('pick_piece') : text('pick_square', {square: square(chosen)});
    }
    if (status) label('status', status, 32, 28);
    if (detail) label('instruction', detail, 62, 25);
    else label('objective', text('goals'), 62, 25);

    for (let index = 0; index < SIZE; index++) {
      label(`file_${index}`, String.fromCharCode(65 + index), 91, 17, LEFT + (index + 0.5) * UNIT - 6);
      const rank = String(SIZE - index);
      label(`rank_${index}`, rank, TOP + (index + 0.5) * UNIT, 16, rank.length === 2 ? 1 : 7);
    }

    const destinations = new Set(moves.filter(move => move.from === chosen).map(move => move.to));
    for (const [point, value] of board.entries()) {
      if (edge(point)) makePiece(`edge_${point}`, 'escape', point);
      if (last?.from === point || last?.to === point) makePiece(`last_${point}`, 'last', point);
      if (last?.captures.includes(point)) makePiece(`capture_${point}`, 'capture', point, {text: '×'});
      if (origins.has(point)) makePiece(`allowed_${point}`, point === chosen ? 'focus' : 'allowed', point);
      if (value) {
        const moveTargets = point === chosen ? [...destinations].map(to => `to_${to}`) : [];
        const kind = PIECES[value];
        makePiece(`piece_${point}`, kind, point, {
          text: SYMBOLS[value], aria_label: text(kind + '_at', {square: square(point)}),
          actions: moveTargets.length ? ['tap', 'move'] : origins.has(point) ? ['tap'] : [],
          ...(moveTargets.length ? {move_targets: moveTargets, selected: true} : {})
        });
      }
      if (destinations.has(point)) {
        scene.targets.push({id: `to_${point}`, board: 'board', position: position(point),
          hit_area: {x: 0, y: 0, width: UNIT - 2, height: UNIT - 2},
          color: value === 0 && chosen != null && board[chosen] === 3 && edge(point) ? '#f7ce73' : '#aedfc4',
          aria_label: text('tafl_to', {square: square(point)})});
      }
    }
    if (last) {
      label('last_move', text(last.captures.length ? 'last_capture' : 'last_move', {
        from: square(last.from), to: square(last.to), count: last.captures.length
      }), 688, 24);
    } else {
      label('legend', text('edge_goal'), 688, 24);
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
