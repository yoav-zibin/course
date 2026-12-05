function at(point) {
  const [x, y] = BOARD.points[point];
  return {x: BOARD.margin + x * BOARD.unit, y: BOARD.margin + y * BOARD.unit};
}

function square(point) {
  const [x, y] = BOARD.points[point];
  return String.fromCharCode(65 + x) + (7 - y);
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    if (!view) return {scene: {pieces: [], labels: []}};
    const words = {...WORDS, ...state.strings};
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, arg) => String(args[arg] ?? ''));
    const over = state.status === 'over' || view.winner != null || view.draw;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.to_move;
    const options = active ? view.options : [];
    const sources = new Set(options.filter(move => move.from !== undefined).map(move => move.from));
    const key = (state.move_count ?? view.moves) + ':' + view.to_move;
    let origin = previous?.key === key && sources.has(previous.origin) ? previous.origin : null;
    const tap = event?.type === 'tap' ? event.id : null;
    const sourceMatch = tap && /^from_0_(\d+)$/.exec(tap);
    if (sourceMatch && sources.has(Number(sourceMatch[1]))) {
      const point = Number(sourceMatch[1]);
      origin = origin === point ? null : point;
    }
    if (tap === 'release') origin = null;

    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#f7f4e9') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, board, position, aria_label) =>
      scene.pieces.push({id, type, board, position, actions: [], ...(aria_label ? {aria_label} : {})});
    const addTarget = (id, point, prompt, asset) =>
      scene.targets.push({id, board: 'board', position: at(point), asset,
        aria_label: t(prompt, {square: square(point)}),
        hit_area: {x: -37, y: -37, width: 74, height: 74}});
    const path = (id, points, color, width) => scene.paths.push({id, points: points.map(point => {
      const {x, y} = at(point);
      return {x: BOARD.x + x, y: BOARD.y + y};
    }), color, width});
    const name = seat => {
      const chars = Array.from(state.players[seat]?.name ?? '');
      return chars.length > 15 ? chars.slice(0, 14).join('') + '…' : chars.join('');
    };
    const onBoard = [0, 0];
    view.board.forEach(value => { if (value) onBoard[value - 1]++; });
    const turn = view.to_move;
    let status = t(active ? 'your_move' : 'morris_turn', {name: name(turn)});
    const flying = view.reserve[turn] === 0 && onBoard[turn] === 3;
    let detail = view.capture_pending ? t('morris_capture_phase') : '';
    if (active) {
      if (view.capture_pending) detail = t('morris_capture_now');
      else if (origin !== null) detail = t(flying ? 'morris_fly_to' : 'morris_move_prompt');
      else if (view.reserve[turn] === 0) detail = t(flying ? 'morris_fly_now' : 'morris_slide_now');
      else detail = t(sources.size ? 'morris_place_or_move' : 'morris_place_now');
    }
    if (state.replay && !over) {
      status = t('replay', {index: state.replay.index, total: state.replay.total});
    }
    if (over) {
      status = view.draw ? t('board_draw') : view.winner === null ? t('board_finished') :
        t('board_wins', {name: name(view.winner)});
      const loser = 1 - view.winner;
      detail = view.draw ? t('morris_limit') : view.winner === null ? '' :
        t(view.reserve[loser] === 0 && onBoard[loser] <= 2 ? 'morris_reduced' : 'morris_blocked');
    }
    label('status', status, 16, 11, 29);
    if (detail) label('detail', detail, 16, 48, 22, '#ecdebd');

    for (let seat = 0; seat < 2; seat++) {
      const x = 16 + seat * 270;
      piece('seat_' + seat, seat ? 'swatch_black' : 'swatch_white', 'frame', {x: x + 13, y: 94});
      label('seat_name_' + seat, name(seat), x + 35, 82, 22,
        !over && seat === turn ? '#ffdb83' : '#f7f4e9');
      label('seat_count_' + seat, t('morris_counts', {reserve: view.reserve[seat], board: onBoard[seat]}),
        x, 114, 21, '#d4e2d9');
    }

    BOARD.links.forEach((points, i) => path('line_' + i, points, '#9bb4a2', 4));
    const last = view.last_move;
    if (view.capture_pending && last?.to !== undefined) {
      BOARD.mills.forEach((line, i) => {
        if (line.includes(last.to) && line.every(point => view.board[point] === turn + 1)) {
          path('mill_' + i, line, '#ffdb83', 10);
        }
      });
    }

    view.board.forEach((value, point) => {
      if (!value) piece('mark_' + point, 'mark', 'board', at(point));
      if (value) piece('man_' + point, value === 1 ? 'first' : 'second', 'board', at(point),
        t(value === 1 ? 'ivory_on_point' : 'ebony_on_point', {point: square(point)}));
      if (point === last?.to || point === last?.from || point === last?.take) {
        piece('last_' + point, last.take === point ? 'removed' : 'recent', 'board', at(point));
      }
      if (point === origin) piece('focus_' + point, 'selected', 'board', at(point));
      if (sources.has(point)) addTarget('from_0_' + point, point, 'morris_from', 'movable');
    });

    let action;
    for (const move of options) {
      let id;
      if (move.take !== undefined) {
        id = 'take_' + move.take;
        addTarget(id, move.take, 'morris_take', 'capture');
      } else if (origin === null && move.from === undefined) {
        id = 'place_' + move.to;
        addTarget(id, move.to, 'morris_place', 'destination');
      } else if (move.from === origin) {
        id = 'to_0_' + move.to;
        addTarget(id, move.to, 'morris_to', 'destination');
      }
      if (id && tap === id) action = move;
    }
    if (origin !== null) scene.controls.push({id: 'release', kind: 'button', label: t('morris_clear')});
    if (last) {
      const recent = last.take !== undefined ? t('morris_removed', {point: square(last.take)}) :
        last.from === undefined ? t('morris_placed', {point: square(last.to)}) :
          t('morris_moved', {from: square(last.from), to: square(last.to)});
      label('recent', recent, 16, 704, 22, '#d4e2d9');
    }
    return {scene, local_state: {key, origin: action ? null : origin}, ...(action ? {make_move: action} : {})};
  },

  getLastMoveAnimations(view) {
    const move = view?.last_move;
    if (move?.from === undefined) return [];
    return [{piece_id: 'man_' + move.to, duration_ms: 320,
      path: [move.from, move.to].map(point => ({board: 'board', position: at(point)}))}];
  },
};
