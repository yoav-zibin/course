const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], targets: [], labels: [], paths: []};
    const label = (id, value, x, y, font_size, color = '#fbebd0') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position) => scene.pieces.push({id, type, board: 'play', position});
    const options = new Map((active ? view.options || [] : []).map(move => [move.at ?? move.remove ?? move.cell, move]));
    const turn = state.turn_of_player_indices?.[0];
    const name = state.players?.[turn]?.name;
    const winner = state.players?.[view.winner]?.name;
    const boku = BOARD.kind === 'boku';
    const board = view.board || view.cells || [];
    const gonnect = BOARD.kind === 'gonnect';
    const twixt = BOARD.kind === 'twixt';
    const triangular = BOARD.kind === 'y';
    const point = index => ({x: BOARD.cells[index].x + BOARD.left, y: BOARD.cells[index].y + BOARD.top});
    const path = (id, from, to, color, width) =>
      scene.paths.push({id, points: [point(from), point(to)], color, width});
    label('title', text('title'), 24, 16, 31);
    const status = state.status === 'over' ? winner ? text('wins', {name: winner}) : text('draw')
      : active && boku ? text(view.phase === 'remove' ? 'phase_remove' : 'phase_place')
      : active ? text('your_move', {name}) : name ? text('waiting_for', {names: name, name}) : '';
    if (status) label('status', status, 25, 58, 22);

    if (boku) {
      const supply = [1, 2].map(color => 36 - board.filter(value => color === value).length);
      for (const [i, player] of (state.players || []).entries()) {
        label('supply_' + i, text('player_marbles', {name: player.name, count: supply[i]}),
          25 + 282 * i, 93, 16, i ? '#eaa68b' : '#f9dea2');
      }
    } else if (gonnect) {
      label('captures', text('captures_count', {black: view.cap_b || 0, white: view.cap_w || 0}),
        25, 93, 17, '#f2ce89');
      const n = BOARD.columns;
      for (let i = 0; i < n; i++) {
        const color = i === 0 || i === n - 1 ? '#fbe39d' : '#60493d';
        const width = i === 0 || i === n - 1 ? 3 : 1;
        path('rank_' + i, i * n, i * n + n - 1, color, width);
        path('file_' + i, i, (n - 1) * n + i, color, width);
      }
    }
    if (twixt) {
      const n = BOARD.columns;
      path('north', 1, n - 2, '#e7ae99', 4);
      path('south', n * (n - 1) + 1, n * n - 2, '#e7ae99', 4);
      path('west', n, n * (n - 2), '#e9d291', 4);
      path('east', 2 * n - 1, n * (n - 1) - 1, '#e9d291', 4);
      for (const [from, to] of view.links || []) path(`link_${from}_${to}`, from, to,
        board[from] === 1 ? '#e9d291' : '#e7ae99', 5);
    }
    if (triangular) {
      path('left', 0, 15, '#e9d291', 5);
      path('right', 0, 20, '#e9d291', 5);
      path('base', 15, 20, '#e9d291', 5);
    }
    let makeMove;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    for (const [index, position] of BOARD.cells.entries()) {
      const value = Number(board[index] || 0);
      const move = options.get(index);
      if (triangular || boku) piece('tile_' + index, index === view.blocked ? 'blocked' : 'tile', position);
      if (twixt && !value) {
        const n = BOARD.columns;
        const row = Math.floor(index / n), col = index % n;
        const corner = (row === 0 || row === n - 1) && (col === 0 || col === n - 1);
        if (!corner) piece('peg_hole_' + index, 'hole', position);
      }
      if (value) piece('stone_' + index, value === 1 ? 'first' : 'second', position);
      if (index === view.last && value) piece('last_' + index, 'last', position);
      if (move) {
        if (move.remove !== undefined) piece('take_hint_' + index, 'remove', position);
        const id = `at_${index}`;
        const aria = boku ? text(move.remove === undefined ? 'place_on_hole' : 'remove_marble', {hole: index + 1})
          : gonnect ? text('place_on_point', {point: String.fromCharCode(65 + index % BOARD.columns) +
            (BOARD.columns - Math.floor(index / BOARD.columns))}) : text('cell_label', {n: index + 1});
        scene.targets.push({id, board: 'play', position, color: '#00000000', aria_label: aria,
          hit_area: {x: 0, y: 0, width: BOARD.unit - 2, height: BOARD.unit - 2}});
        if (event === id) makeMove = move;
      }
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
