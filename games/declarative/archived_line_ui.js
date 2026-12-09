const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g,
      (_, arg) => String(values[arg] ?? ''));
    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const moves = new Map();
    const over = state.status === 'over' || view.winner != null || view.draw;
    const active = !over && state.status === 'ongoing' && !state.replay && state.acting_for_player_index != null;
    const turn = state.turn_of_player_indices?.[0];
    const names = state.players.map(player => Array.from(player.name).slice(0, 21).join(''));
    const id = state.move_count ?? 0;
    let letter = previous?.id === id ? previous.letter : 'S';
    let pin = previous?.id === id ? previous.pin : null;
    const label = (id, text, x, y, font_size, color = '#fff0d7') =>
      scene.labels.push({id, text, x, y, font_size, color});
    label('title', t('title'), 20, 15, 26);
    label('status', over ? view.winner >= 0 && view.winner != null ? t('board_wins', {name: names[view.winner]}) :
      t(view.draw || view.winner === -1 || view.winner === 'draw' ? 'board_draw' : 'board_finished') :
      active ? t('board_turn') : t('board_wait', {name: names[turn]}), 20, 53, 19, '#b6ded2');
    if (view.scores) view.scores.forEach((score, seat) =>
      label('score_' + seat, names[seat] + ' · ' + score, 20 + seat * 270, 82, 17));
    if (active && BOARD.mode === 'sos' && event?.type === 'tap' && ['letter_s', 'letter_o'].includes(event.id)) {
      letter = event.id === 'letter_s' ? 'S' : 'O';
    }
    if (active && BOARD.mode === 'kayles' && event?.type === 'tap' && /^pin_\d+$/.test(event.id)) {
      const at = Number(event.id.slice(4));
      if (view.actions.some(action => action.b === at)) pin = pin === at ? null : at;
    }
    const control = (id, label) => scene.controls.push({id, label, kind: 'button'});
    const boardCells = BOARD.columns * (BOARD.rows ?? 1);
    const localCell = point => BOARD.layers ? point % boardCells : point;
    const layer = point => BOARD.layers ? Math.floor(point / boardCells) : 0;
    const boardId = point => BOARD.layers ? 'level_' + layer(point) : 'play';
    const locate = point => ({x: (localCell(point) % BOARD.columns + 0.5) * BOARD.cell,
      y: (Math.floor(localCell(point) / BOARD.columns) + 0.5) * BOARD.cell});
    const piece = (id, point, type, text) =>
      scene.pieces.push({id, type, board: boardId(point), position: locate(point), text, actions: []});
    const target = (id, point, name) => {
      scene.targets.push({id, board: boardId(point), position: locate(point), aria_label: name,
        color: '#f1cc81', hit_area: {x: 0, y: 0, width: BOARD.cell - 2, height: BOARD.cell - 2}});
    };
    if (BOARD.mode === 'kayles') {
      view.board.forEach((standing, point) => {
        if (!standing) return;
        piece('peg_' + point, point, point === pin ? 'selected' : 'pin');
        if (active) target('pin_' + point, point, t('board_select', {n: point + 1}));
      });
      if (active && pin != null) {
        for (const action of view.actions.filter(move => move.b === pin)) {
          const id = 'remove_' + action.c;
          control(id, t(action.c === 1 ? 'line_remove_one' : 'line_remove_pair'));
          moves.set(id, action);
        }
      }
    } else if (BOARD.layers) {
      BOARD.layers.forEach((level, i) => label('level_' + i, t('line_level', {n: i + 1}),
        level.x, level.y - 25, 17, '#efd298'));
      const winning = new Set(over && view.winner >= 0 && view.winner != null ?
        BOARD.lines.filter(line => line.every(point => view.board[point] === view.winner + 1)).flat() : []);
      view.board.forEach((value, point) => {
        if (winning.has(point)) piece('winning_' + point, point, 'winner');
        if (value) piece('stone_' + point, point, value === 1 ? 'first' : 'second');
      });
      if (active) view.actions.forEach(move => {
        const id = 'cell_' + move.b;
        target(id, move.b, t('line_level_position', {level: layer(move.b) + 1, n: localCell(move.b) + 1}));
        moves.set(id, move);
      });
    } else {
      view.board.forEach((value, point) => {
        const marks = BOARD.mode === 'tictactoe';
        const empty = marks ? value === null : !value;
        if (active && empty) {
          const id = 'cell_' + point;
          target(id, point, t('board_position', {n: point + 1}));
          moves.set(id, BOARD.mode === 'sos' ? {idx: point, letter} : {cell: point});
        }
        if (empty) return;
        const first = marks ? value === 0 : value === 1 || value === 'S';
        const text = marks ? first ? '×' : '○' : typeof value === 'string' ? value : '';
        piece('tile_' + point, point, first ? 'first' : 'second', text);
      });
      if (active && BOARD.mode === 'sos') {
        control('letter_s', letter === 'S' ? '✓ S' : 'S');
        control('letter_o', letter === 'O' ? '✓ O' : 'O');
      }
      const winning = view.winLine ?? view.winningLine;
      const lines = view.lines || (winning?.length ? [winning] : []);
      for (const [i, line] of lines.entries()) {
        const points = line.map(point => {
          const at = locate(point);
          return {x: BOARD.offset + at.x, y: BOARD.top + at.y};
        });
        scene.paths.push({id: 'line_' + i, points, color: '#ffca7b', width: 6});
      }
    }
    const selected = active && event?.type === 'tap' ? moves.get(event.id) : null;
    return {scene, local_state: {id, letter, pin}, ...(selected ? {make_move: selected} : {})};
  },
};
