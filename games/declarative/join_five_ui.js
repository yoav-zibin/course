const SIZE = 24;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat != null && turn === seat;
    const legal = active ? view.legal || [] : [];
    const key = state.move_count + ':' + seat;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const player = i => state.players?.[i]?.name;
    const coordinate = index => String.fromCharCode(65 + index % SIZE) + (1 + Math.floor(index / SIZE));

    const isEnd = (point, [, a, b]) => a === point || b === point;
    let from = previous?.key === key && legal.some(line => isEnd(previous.from, line)) ? previous.from : null;
    const source = /^segment_from_(\d+)$/.exec(event);
    const destination = /^segment_to_(\d+)$/.exec(event);
    if (event === 'clear' || (from !== null && source && Number(source[1]) === from)) {
      from = null;
    } else if (from === null && source && legal.some(line => isEnd(Number(source[1]), line))) {
      from = Number(source[1]);
    }
    const chosen = from !== null && destination && legal.find(line =>
      isEnd(from, line) && Number(destination[1]) !== from && isEnd(Number(destination[1]), line));
    if (chosen) from = null;

    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const colors = ['#f5ad91', '#a3d6df'];
    const at = index => ({
      x: BOARD.margin + index % SIZE * BOARD.unit,
      y: BOARD.margin + Math.floor(index / SIZE) * BOARD.unit,
    });
    const piece = (id, type, index, extra = {}) =>
      scene.pieces.push({id, type, position: at(index), board: 'field', ...extra});
    const path = (id, a, b, color, width) => scene.paths.push({
      id, color, width,
      points: [at(a), at(b)].map(({x, y}) => ({x: BOARD.left + x, y: BOARD.top + y})),
    });
    const label = (id, value, x, y, font_size, color = '#f8ecd4') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const endpoint = (kind, index, aria_label) => scene.targets.push({
      id: 'segment_' + kind + '_' + index, position: at(index), board: 'field',
      color: '#00000000', aria_label,
      hit_area: {x: 0, y: 0, width: BOARD.unit, height: BOARD.unit},
    });

    const winner = player(view.winner);
    const last = view.drawn?.[view.drawn.length - 1];
    const finished = state.status === 'over' || view.draw || view.winner != null;
    const status = finished ? (winner ? text('wins', {name: winner}) : view.draw ? text('draw') : text('over')) :
      active ? text('your_move', {name: player(turn)}) :
      player(turn) ? text('waiting_for', {names: player(turn)}) : text('waiting_platform');
    label('status', status, 37, 14, 27, colors[finished ? view.winner : turn]);
    if (state.replay) label('replay', text('read_only'), 37, 48, 21);
    else if (state.status === 'ongoing' && state.my_player_index == null && seat == null) label('spectating', text('spectating'), 37, 48, 21);
    if (finished && (view.draw || winner)) {
      label('prompt', text(view.draw ? 'move_limit' : 'no_lines'), 37, 78, 22);
    } else if (active) {
      label('prompt', text(from === null ? 'pick_end_hint' : 'pick_other_hint'), 37, 48, 22);
      const count = from === null ? legal.length : legal.filter(line => isEnd(from, line)).length;
      label('available', text('lines_available', {count}), 37, 78, 20, '#bff0d0');
    }

    if (last) {
      const [a, b, by] = last;
      path('last_outline', a, b, '#f8ecd4', 9);
      label('last_move', text('last_line', {
        name: player(by), from: coordinate(a), to: coordinate(b),
      }), 37, 665, 21, colors[by]);
    }
    for (const [i, [a, b, by]] of (view.drawn || []).entries()) {
      path('line_' + i, a, b, colors[by], i === view.drawn.length - 1 ? 6 : 3);
    }
    for (const [index, value] of (view.dots || '').split('').entries()) {
      if (value === '1') {
        const newest = index === view.last?.add;
        piece('dot_' + index, newest ? 'new_dot' : 'dot', index, newest ? {
          animation: {kind: 'pulse', key: 'line_' + view.moves, duration_ms: 720},
        } : {});
      }
    }

    const ends = new Set();
    const additions = new Set();
    for (const [id, a, b, add] of legal) {
      if (from === null) {
        ends.add(a);
        ends.add(b);
      } else if (a === from || b === from) {
        ends.add(a === from ? b : a);
        additions.add(add);
        path('preview_' + id, a, b, '#bff0d0', 4);
      }
    }
    if (from !== null) {
      piece('selected', 'selected', from, {z: 2});
      endpoint('from', from, text('clear_line'));
      scene.controls.push({id: 'clear', label: text('clear_line'), kind: 'button'});
    }
    for (const end of ends) {
      piece('end_' + end, 'endpoint', end, {z: 2});
      endpoint(from === null ? 'from' : 'to', end, text(from === null ? 'point_end' : 'draw_to', {point: coordinate(end)}));
    }
    for (const add of additions) piece('preview_dot_' + add, 'preview', add, {rotation: 45, z: 3});

    for (const [i, score] of (view.scores || []).entries()) {
      label('score_' + i, text('player_lines', {name: player(i), count: score}), 37 + 270 * i, 698, 20, colors[i]);
    }
    return {scene, local_state: {key, from}, ...(chosen ? {make_move: {segment: chosen[0]}} : {})};
  },
};
