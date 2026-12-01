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
    const options = new Map((active ? view.options || [] : []).map(move => [move.at ?? move.remove, move]));
    const turn = state.turn_of_player_indices?.[0];
    const name = state.players?.[turn]?.name;
    const winner = state.players?.[view.winner]?.name;
    const boku = BOARD.kind === 'boku';
    const board = view.board || [];
    label('title', text('title'), 24, 16, 31);
    const status = state.status === 'over' ? winner ? text('wins', {name: winner}) : text('draw')
      : active && boku ? text(view.phase === 'remove' ? 'phase_remove' : 'phase_place')
      : active ? text('your_move', {name}) : name ? text('waiting_for', {names: name}) : '';
    if (status) label('status', status, 25, 58, 22);

    if (boku) {
      const supply = [1, 2].map(color => 36 - board.filter(value => color === value).length);
      for (const [i, player] of (state.players || []).entries()) {
        label('supply_' + i, text('player_marbles', {name: player.name, count: supply[i]}),
          25 + 282 * i, 93, 16, i ? '#eaa68b' : '#f9dea2');
      }
    } else {
      label('captures', text('captures_count', {black: view.cap_b || 0, white: view.cap_w || 0}),
        25, 93, 17, '#f2ce89');
      const {cells, columns: n} = BOARD;
      const point = index => ({x: cells[index].x + BOARD.left, y: cells[index].y + BOARD.top});
      for (let i = 0; i < n; i++) {
        const color = i === 0 || i === n - 1 ? '#fbe39d' : '#60493d';
        const width = i === 0 || i === n - 1 ? 3 : 1;
        scene.paths.push({id: 'rank_' + i, points: [point(i * n), point(i * n + n - 1)], color, width},
          {id: 'file_' + i, points: [point(i), point((n - 1) * n + i)], color, width});
      }
    }
    let makeMove;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    for (const [index, position] of BOARD.cells.entries()) {
      const value = Number(board[index] || 0);
      const move = options.get(index);
      if (boku) piece('tile_' + index, index === view.blocked ? 'blocked' : 'tile', position);
      if (value) piece('stone_' + index, value === 1 ? 'first' : 'second', position);
      if (index === view.last && value) piece('last_' + index, 'last', position);
      if (move) {
        if (move.remove !== undefined) piece('take_hint_' + index, 'remove', position);
        const id = `at_${index}`;
        const aria = boku ? text(move.remove === undefined ? 'place_on_hole' : 'remove_marble', {hole: index + 1})
          : text('place_on_point', {point: String.fromCharCode(65 + index % BOARD.columns) +
            (BOARD.columns - Math.floor(index / BOARD.columns))});
        scene.targets.push({id, board: 'play', position, color: '#00000000', aria_label: aria,
          hit_area: {x: 0, y: 0, width: BOARD.unit - 2, height: BOARD.unit - 2}});
        if (event === id) makeMove = move;
      }
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
