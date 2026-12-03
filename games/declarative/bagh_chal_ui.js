const layout = BOARD.positions.map(([x, y]) => ({
  x: BOARD.left + BOARD.unit * x, y: BOARD.top + BOARD.unit * y
}));

function isJump({from, to}) {
  return from != null && (
    Math.abs(from % 5 - to % 5) === 2 ||
    Math.abs(Math.floor(from / 5) - Math.floor(to / 5)) === 2
  );
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === turn;
    const moves = active ? view.actions || [] : [];
    const sources = new Set(moves.flatMap(move => move.from == null ? [] : [move.from]));
    const local = {turn: state.move_count, seat, source: null};
    if (previous && previous.turn === local.turn && previous.seat === seat && sources.has(previous.source)) {
      local.source = previous.source;
    }

    const event = message.event?.type === 'tap' ? /^(source|to)_(\d+)$/.exec(message.event.id) : null;
    let makeMove;
    if (active && event) {
      const point = Number(event[2]);
      if (event[1] === 'source' && sources.has(point)) {
        local.source = local.source === point ? null : point;
      } else if (event[1] === 'to') {
        makeMove = moves.find(move => (move.from ?? null) === local.source && move.to === point);
      }
    }
    const destinations = new Map(moves.filter(move => (move.from ?? null) === local.source)
      .map(move => [move.to, move]));

    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {labels: [], paths: [], pieces: [], targets: []};
    const label = (id, value, x, y, size, color = '#faf1e6', width = 424) => {
      const font_size = Math.min(size, width / Math.max(1, Array.from(value).length * 0.64));
      scene.labels.push({id, text: value, x, y, font_size, color});
    };
    const piece = (id, type, position, mark) =>
      scene.pieces.push({id, type, board: 'board', position, actions: [], ...(mark ? {text: mark} : {})});
    const path = (id, points, color, width) => scene.paths.push({id, points, color, width});
    const goat = turn === 0;
    const role = text(goat ? 'goats' : 'tigers');
    const turnName = state.players?.[turn]?.name;
    const name = index => state.players?.[index]?.name || text(index === 0 ? 'goats' : 'tigers');
    const ended = state.status === 'over';
    const winner = view.winner;
    let status = text('board_finished');
    let hint = '';
    if (ended) {
      if (winner != null) {
        status = text('board_wins', {name: name(winner)});
        hint = text(winner === 0 ? 'tigers_trapped' : 'five_captures');
      } else if (view.draw) status = text('board_draw');
    } else if (turn != null) {
      status = text(active ? 'your_turn' : turnName ? 'side_player' : 'side_turn', {role, name: turnName});
      if (active) {
        if (goat && view.goats_to_place > 0) hint = text('place_goat');
        else if (local.source === null) hint = text(goat ? 'pick_goat' : 'pick_tiger');
        else hint = text([...destinations.values()].some(isJump) ? 'choose_jump' : 'choose_step');
      }
    } else status = text('title');
    if (state.replay) hint = text('replay_position', state.replay);

    const goatColor = '#d4e4f4', tigerColor = '#ffd395';
    label('status', status, 20, 14, 28, ended ? undefined : goat ? goatColor : tigerColor);
    if (view.goats_to_place != null) {
      label('reserve', text('goats_left', {count: view.goats_to_place}), 20, 52, 21, goatColor, 211);
      label('captures', text('goats_caught', {count: view.captured}), 245, 52, 21, tigerColor, 201);
    }
    if (hint) label('hint', hint, 20, 85, 22);

    for (const [a, b] of BOARD.edges) {
      path(`edge_${a}_${b}`, [layout[a], layout[b]], '#a49ab5', 3);
    }

    const last = view.last_move;
    if (last) {
      if (last.from != null) path('last_route', [layout[last.from], layout[last.to]], '#d9b9ff', 7);
      if (last.over != null) piece('last_capture', 'taken', layout[last.over], '×');
      const key = last.over != null ? 'last_jump' : last.from == null ? 'last_place'
        : view.board[last.to] === 1 ? 'last_tiger_step' : 'last_goat_step';
      label('last_move', text(key), 20, 549, 21, '#e6d5fa');
    }

    const half = BOARD.unit / 2 - 1;
    for (const [point, position] of layout.entries()) {
      const value = view.board?.[point] || 0;
      const destination = destinations.get(point);
      const source = sources.has(point);
      if (point === last?.to) piece(`recent_${point}`, 'recent', position);
      if (source) piece(`source_ring_${point}`, local.source === point ? 'selected' : 'source', position);
      if (value) piece(`point_${point}`, value === 1 ? 'tiger' : 'goat', position, value === 1 ? '▲' : '●');
      else if (destination) piece(`point_${point}`, isJump(destination) ? 'jump' : 'step', position, isJump(destination) ? '×' : '');
      else if (point !== last?.over) piece(`point_${point}`, 'socket', position);
      if (source || destination) {
        const key = source ? value === 1 ? 'select_tiger' : 'select_goat'
          : isJump(destination) ? 'jump_to' : destination.from == null ? 'place_at' : 'step_to';
        scene.targets.push({
          id: `${source ? 'source' : 'to'}_${point}`, board: 'board', position, color: '#00000000',
          hit_area: {x: -half, y: -half, width: half * 2, height: half * 2},
          aria_label: text(key, {n: point + 1})
        });
      }
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const move = view.last_move;
    if (!move || move.from == null) return [];
    const points = move.over == null ? [move.from, move.to] : [move.from, move.over, move.to];
    return [{
      piece_id: `point_${move.to}`,
      path: points.map(point => ({board: 'board', position: layout[point]}))
    }];
  }
};
