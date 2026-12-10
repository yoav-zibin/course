function lastAction(before, after) {
  if (!before?.board || before.board.length !== after.board.length) return null;
  const to = after.board.findIndex((piece, point) => piece && !before.board[point]);
  if (to < 0) return before.chain && !after.chain && before.moves + 1 === after.moves
    ? {key: 'last_stop'} : null;
  const jaguar = after.board[to] === 1;
  const from = before.board.findIndex((piece, point) => piece === after.board[to] && !after.board[point]);
  const over = jaguar ? before.board.findIndex((piece, point) => piece === 2 && !after.board[point]) : -1;
  const key = over >= 0 ? 'last_capture' : jaguar ? 'last_jaguar' : 'last_dog';
  return {key, from, to, over};
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const board = view.board || [];
    const count = state.move_count ?? view.moves ?? 0;
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0] ?? view.to_move;
    const active = state.status === 'ongoing' && !state.replay && (turn === 0 || turn === 1) && seat === turn;
    const moves = active ? view.actions || [] : [];
    const sources = new Set(moves.filter(move => move.from !== undefined).map(move => move.from));
    const canStop = moves.some(move => move.stop);
    const sameBoard = previous?.count === count && previous.view?.board?.length === board.length &&
      view.chain === previous.view.chain && board.every((piece, point) => piece === previous.view.board[point]);
    const earlier = state.presentation_history?.find(item => item.move_count === count - 1)?.view ??
      (previous?.count === count - 1 ? previous.view : null);
    const last = earlier && board.length ? lastAction(earlier, view) : sameBoard ? previous.last : null;
    let source = sameBoard && previous.seat === seat && sources.has(previous.source) ? previous.source : null;
    if (canStop) source = sources.values().next().value ?? null;

    let makeMove;
    if (active && message.event?.type === 'tap') {
      const id = message.event.id;
      const target = /^(source|to)_(\d+)$/.exec(id);
      if (id === 'stop' && canStop) {
        makeMove = moves.find(move => move.stop);
      } else if (target) {
        const point = Number(target[2]);
        if (target[1] === 'source' && !canStop && sources.has(point)) {
          source = point === source ? null : point;
        } else if (target[1] === 'to' && source !== null) {
          makeMove = moves.find(move => move.from === source && move.to === point);
        }
      }
    }

    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const scene = {labels: [], paths: [], pieces: [], targets: [], controls: []};
    const label = (id, key, y, font_size, color, values) =>
      scene.labels.push({id, text: text(key, values), x: 16, y, font_size, color});
    const piece = (id, type, point, options = {}) => scene.pieces.push({
      id, type, board: 'board', position: POINTS[point], actions: [], ...options
    });
    const addTarget = (point, prefix, key) => scene.targets.push({
      id: `${prefix}_${point}`, board: 'board', position: POINTS[point], color: '#00000000',
      hit_area: {x: -38, y: -34, width: 76, height: 68},
      aria_label: text(key, {n: point + 1})
    });
    const destinations = new Map(moves.filter(move => source !== null && move.from === source).map(move => [
      move.to, turn === 1 && !EDGES.some(([a, b]) =>
        (a === source && b === move.to) || (b === source && a === move.to))
    ]));
    const over = state.status === 'over';
    const status = over
      ? view.draw ? 'board_draw' : view.winner === 1 ? 'jaguar_win' : view.winner === 0 ? 'dogs_win' : 'board_finished'
      : turn === 1 ? (active ? 'your_jaguar' : 'turn_jaguar')
      : turn === 0 ? (active ? 'your_dogs' : 'turn_dogs') : 'waiting';
    label('status', status, 11, 27, '#fff4dc');
    let hint;
    if (over) {
      if (view.draw) hint = view.moves >= 300 ? 'draw_limit' : 'draw_dogs';
      else if (view.winner === 1) hint = 'win_captures';
      else if (view.winner === 0) hint = 'win_blocked';
    } else if (state.replay) {
      hint = 'replay';
    } else if (active) {
      hint = canStop ? 'choose_chain' : source === null ? (turn === 1 ? 'choose_jaguar' : 'choose_dog')
        : Array.from(destinations.values()).includes(true) ? 'choose_capture' : 'choose_move';
    } else if (state.my_player_index === 0 || state.my_player_index === 1) {
      hint = state.my_player_index === 1 ? 'you_jaguar' : 'you_dogs';
    }
    if (hint) label('hint', hint, 45, 19, '#f1dfc8');
    label('captured', 'dogs_captured', 565, 20, '#ffdc9e', {count: view.captured ?? 0});
    if (last) label('last_action', last.key, 589, 18, '#e2d4c5');

    for (const [a, b] of EDGES) {
      scene.paths.push({id: `edge_${a}_${b}`, points: [POINTS[a], POINTS[b]], color: '#9c8a73', width: 2.5});
    }
    POINTS.forEach((_, point) => {
      const value = board[point];
      const capture = destinations.get(point);
      if (point === last?.from || point === last?.to || point === last?.over) {
        piece(`last_${point}`, 'last_point', point);
      }
      if (sources.has(point)) {
        piece(`halo_${point}`, point === source ? 'selected' : 'selectable', point);
      }
      if (value === 1 || value === 2) {
        piece(`point_${point}`, value === 1 ? 'jaguar' : 'dog', point, {
          text: value === 1 ? '◆' : '●',
          aria_label: text(value === 1 ? 'piece_jaguar' : 'piece_dog', {n: point + 1})
        });
      } else if (destinations.has(point)) {
        piece(`point_${point}`, capture ? 'capture' : 'destination', point, capture ? {text: '×'} : {});
      } else {
        piece(`point_${point}`, 'socket', point);
      }
      if (destinations.has(point)) addTarget(point, 'to', capture ? 'target_capture' : 'target_move');
      if (sources.has(point) && !canStop) {
        const key = point === source ? 'target_cancel' : turn === 1 ? 'target_jaguar' : 'target_dog';
        addTarget(point, 'source', key);
      }
    });
    if (canStop) scene.controls.push({id: 'stop', kind: 'button', label: text('stop_button')});
    return {scene, local_state: {count, seat, view: {board, chain: view.chain, moves: view.moves}, source, last},
      ...(makeMove ? {make_move: makeMove} : {})};
  }
};
