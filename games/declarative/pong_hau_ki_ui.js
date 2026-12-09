const MARKS = ['●', '◆'];
const STONE_COLORS = ['#f7d9a1', '#b3e5d1'];
const TARGET_RADIUS = 45;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over' || Number.isInteger(view.winner) || view.draw;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      Number.isInteger(turn) && turn === state.acting_for_player_index;
    const moves = active ? view.actions || [] : [];
    const fromStone = new Map(moves.map(move => [`stone_${view.stone_ids[move.a]}`, move]));
    const targetId = point => `to_${point}`;
    let selected = active && previous?.move_count === state.move_count &&
      previous?.seat === turn && fromStone.has(previous.selected) ? previous.selected : null;
    const event = message.event;
    let move;
    if (active && event?.type === 'tap') {
      if (fromStone.has(event.id)) {
        selected = selected === event.id ? null : event.id;
      } else {
        const option = fromStone.get(selected);
        if (option && event.id === targetId(option.b)) move = option;
      }
    } else if (active && event?.type === 'drop') {
      const option = fromStone.get(event.piece_id || event.id);
      if (option && event.target_id === targetId(option.b)) move = option;
    }
    if (move) selected = null;

    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const playerName = seat => state.players?.[seat]?.name || text('player', {n: seat + 1});
    const shortName = seat => {
      const letters = Array.from(playerName(seat));
      return letters.length > 14 ? letters.slice(0, 13).join('') + '…' : letters.join('');
    };
    const scene = {labels: [], paths: [], pieces: [], targets: []};
    const label = (id, content, x, y, font_size, color = '#f7f1e2') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, board: 'board', position, actions: [], ...extra});
    const path = (id, a, b, color, width) =>
      scene.paths.push({id, points: [POINTS[a], POINTS[b]], color, width});

    if (over) {
      const winner = view.winner;
      const named = Number.isInteger(winner);
      label('status', named ? text('board_wins', {name: shortName(winner)}) :
        text(view.draw ? 'board_draw' : 'board_finished'), 20, 12, 31);
      if (named || view.draw) label('hint', text(named ? 'blocked' : 'repeated'), 20, 50, 22);
    } else if (Number.isInteger(turn)) {
      label('status', text('turn', {mark: MARKS[turn], name: shortName(turn)}), 20, 12, 31, STONE_COLORS[turn]);
      if (moves.length) label('hint', text(selected ? 'slide' : 'choose'), 20, 50, 22);
    }

    EDGES.forEach(([a, b]) => path(`edge_${a}_${b}`, a, b, '#829d8b', 4));
    const last = view.last_move;
    if (last) {
      path('last_path', last.a, last.b, '#dbad7b', 7);
      label('last_slide', text('last_slide'), 20, 337, 20, '#f3c898');
    }
    const choice = fromStone.get(selected);
    if (choice) path('selected_path', choice.a, choice.b, '#f8eea4', 8);
    for (const [point, value] of (view.board || []).entries()) {
      const position = POINTS[point];
      if (last?.a === point || last?.b === point) piece(`last_${point}`, 'last', position);
      if (value) {
        const seat = value - 1;
        const id = `stone_${view.stone_ids[point]}`;
        const option = fromStone.get(id);
        if (option && (!selected || selected === id)) {
          piece(`ring_${point}`, selected === id ? 'selected' : 'legal', position);
        }
        piece(id, `stone_${seat}`, position, {
          text: MARKS[seat],
          aria_label: text('stone', {name: playerName(seat), n: point + 1}),
          ...(option ? {actions: ['tap', 'move'], move_targets: [targetId(option.b)],
            selected: selected === id} : {})
        });
      } else {
        if (choice?.b === point) piece('landing', 'selected', position);
        piece('empty', 'socket', position);
        if (moves.some(option => option.b === point)) {
          scene.targets.push({id: targetId(point), board: 'board', position,
            hit_area: {x: -TARGET_RADIUS, y: -TARGET_RADIUS, width: 2 * TARGET_RADIUS, height: 2 * TARGET_RADIUS},
            color: '#00000000', aria_label: text('board_position', {n: point + 1})});
        }
      }
    }
    for (const seat of [0, 1]) {
      label(`side_${seat}`, `${MARKS[seat]} ${shortName(seat)}`, 20 + seat * 210, 374, 20, STONE_COLORS[seat]);
    }
    return {scene, local_state: {move_count: state.move_count, seat: turn ?? null, selected},
      ...(move ? {make_move: move} : {})};
  },
  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return [];
    return [{piece_id: `stone_${view.stone_ids[last.b]}`,
      path: [last.a, last.b].map(point => ({board: 'board', position: POINTS[point]}))}];
  }
};
