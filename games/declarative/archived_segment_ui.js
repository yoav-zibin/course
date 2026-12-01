const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const join = BOARD.kind === 'join_five';
    const key = state.move_count + ':' + seat;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const local = {key, from: active && previous?.key === key ? previous.from : null};
    if (event === 'clear') local.from = null;
    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f8ecd4') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const colors = ['#f5ad91', '#a3d6df'];
    const dot = (id, type, position) => scene.pieces.push({id, type, position, board: 'field'});
    const point = (x, y) => ({x: BOARD.margin + x * BOARD.unit, y: BOARD.margin + y * BOARD.unit});
    const path = (id, a, b, color, width) => scene.paths.push({id, points: [a, b].map(({x, y}) => ({
      x: BOARD.left + x, y: BOARD.top + y,
    })), color, width});
    const target = (id, position, aria_label, width = BOARD.unit - 1) =>
      scene.targets.push({id, position, board: 'field', color: '#00000000', aria_label,
        hit_area: {x: 0, y: 0, width, height: width}});
    const player = i => state.players?.[i]?.name;
    const turn = player(state.turn_of_player_indices?.[0]);
    const winner = player(view.winner);
    label('title', text('title'), 23, 15, 31);
    label('status', state.status === 'over' ? winner ? text('wins', {name: winner}) : text('draw') :
      active ? text('your_move', {name: turn}) : turn ? text('waiting_for', {names: turn}) : '', 24, 56, 22);
    let makeMove;
    if (join) {
      const size = 24;
      const at = index => point(index % size, Math.floor(index / size));
      const legal = active ? view.legal || [] : [];
      const source = /^segment_from_(\d+)$/.exec(event);
      const destination = /^segment_to_(\d+)$/.exec(event);
      if (source && legal.some(([, a, b]) => a === Number(source[1]) || b === Number(source[1]))) {
        local.from = Number(source[1]);
      }
      if (destination && local.from !== null) {
        const end = Number(destination[1]);
        const move = legal.find(([, a, b]) => (a === end && b === local.from) || (b === end && a === local.from));
        if (move) makeMove = {segment: move[0]};
      }
      for (let row = 0; row < size; row++) {
        path('rank_' + row, point(0, row), point(size-1, row), '#775f5c', 1);
        path('file_' + row, point(row, 0), point(row, size-1), '#775f5c', 1);
      }
      for (const [i, [a, b, by]] of (view.drawn || []).entries()) path('line_' + i, at(a), at(b), colors[by], 3);
      for (const [index, value] of (view.dots || '').split('').entries()) {
        if (value === '1') dot('dot_' + index, index === view.last?.add ? 'new_dot' : 'dot', at(index));
      }
      const ends = new Set();
      for (const [id, a, b, add] of legal) {
        if (local.from === null) {
          ends.add(a);
          ends.add(b);
        } else if (a === local.from || b === local.from) {
          ends.add(a === local.from ? b : a);
          path('preview_' + id, at(a), at(b), '#8fd6a8', 2);
          dot('preview_dot_' + id, 'preview', at(add));
        }
      }
      if (local.from !== null) {
        dot('selected', 'selected', at(local.from));
        scene.controls.push({id: 'clear', label: text('clear_line'), kind: 'button'});
      }
      for (const end of ends) {
        const kind = local.from === null ? 'from' : 'to';
        const coordinate = String.fromCharCode(65 + end % size) + (1 + Math.floor(end / size));
        dot('end_' + end, 'preview', at(end));
        target('segment_' + kind + '_' + end, at(end), text('point_end', {point: coordinate}));
      }
      if (active) label('hint', text(local.from === null ? 'pick_end_hint' : 'pick_other_hint'), 24, 91, 17, '#f1cd95');
      for (const [i, score] of (view.scores || []).entries()) {
        label('score_' + i, text('player_lines', {name: player(i), count: score}), 24 + 270 * i, 664, 17, colors[i]);
      }
    } else {
      const legal = active ? view.options || [] : [];
      for (let i = 0; i < 30; i++) {
        dot('red_' + i, 'red', point(i % 6, Math.floor(i / 6) + .5));
        dot('blue_' + i, 'blue', point(i % 5 + .5, Math.floor(i / 5)));
      }
      path('west', point(0, .3), point(0, 4.7), colors[0], 5);
      path('east', point(5, .3), point(5, 4.7), colors[0], 5);
      path('north', point(.3, 0), point(4.7, 0), colors[1], 5);
      path('south', point(.3, 5), point(4.7, 5), colors[1], 5);
      BOARD.edges.forEach(([ax, ay, bx, by], edge) => {
        const owner = edge < 49 ? 0 : 1;
        const placed = (owner ? view.blue : view.red)?.[edge % 49] === '1';
        if (placed || legal.includes(edge)) path('edge_' + edge, point(ax, ay), point(bx, by),
          placed ? colors[owner] : owner ? '#506b7c' : '#795953', placed ? 8 : 3);
        if (legal.includes(edge)) {
          const id = 'edge_' + edge;
          target(id, point((ax + bx) / 2, (ay + by) / 2), text('place_on_slot', {edge: edge + 1}), BOARD.unit * .46);
          if (event === id) makeMove = {edge};
        }
      });
      if (active) label('hint', text('place_hint'), 24, 91, 17, '#f1cd95');
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
