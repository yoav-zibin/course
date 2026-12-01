const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const players = state.players.map(player => Array.from(player.name).slice(0, 15).join(''));
    const active = state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.turnSeat;
    const key = state.move_count + ':' + view.turnSeat;
    const placements = active ? view.placements : [];
    const rotations = [...new Set(placements.map(move => move.rot))];
    const chosenRotation = /^rotation_([0-3])$/.exec(event);
    const rot = chosenRotation ? Number(chosenRotation[1]) :
      key === previous?.key && rotations.includes(previous.rot) ? previous.rot : rotations[0];
    const available = placements.filter(move => move.rot === rot);
    const selectedColumn = /^col_([0-7])$/.exec(event);
    const col = selectedColumn ? Number(selectedColumn[1]) :
      !chosenRotation && key === previous?.key ? previous.col : null;
    const selected = available.find(move => move.col === col);
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#f8e9d2') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const tile = (id, type, x, y, opacity = 1) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, opacity});
    const control = (id, text, disabled = false) =>
      scene.controls.push({id, kind: 'button', label: text, disabled});
    const x = col => 48 + 40 * col;
    const y = row => 141 + 40 * row;
    const winner = view.winners?.length === 1 ? players[view.winners[0]] : null;
    label('title', t('title'), 22, 15, 33);
    label('status', view.over || state.status === 'over' ?
      winner ? t('board_wins', {name: winner}) : t('board_draw') :
      active ? t('stack_aim') : t('board_wait', {name: players[view.turnSeat]}),
    22, 62, 19, '#b5dbd2');

    view.board.forEach((row, r) => row.forEach((seat, c) =>
      tile('cell_' + r + '_' + c, seat === -1 ? ((r + c) % 2 ? 'light' : 'dark') : 'seat_' + seat,
        x(c), y(r))));
    if (selected) selected.cells.forEach(([r, c], i) =>
      tile('shadow_' + i, 'seat_' + view.turnSeat, x(c + selected.col), y(r + selected.row), 0.56));
    for (const move of available) {
      const col = move.col;
      scene.targets.push({id: 'col_' + col, board: 'table', position: {x: x(col), y: 108},
        label: String(col + 1), aria_label: t('stack_column', {n: col + 1}),
        color: selected?.col === col ? '#ffdf95' : '#a9c7cb',
        hit_area: {x: -19, y: -14, width: 38, height: 28}});
    }
    label('falling', t('stack_current', {piece: view.current}), 376, 109, 18);
    (available[0]?.cells ?? view.currentShape).forEach(([r, c], i) =>
      tile('falling_' + i, 'preview', 391 + c * 32, 164 + r * 32));
    label('upcoming', t('stack_next', {piece: view.next}), 376, 295, 18, '#b5dbd2');
    view.nextShape.forEach(([r, c], i) =>
      tile('upcoming_' + i, 'preview', 391 + c * 32, 342 + r * 32, 0.75));
    label('lines', t('stack_rows', {n: view.lines}), 376, 425, 18, '#b5dbd2');
    const palettes = ['#f3b971', '#8ed5c7', '#c5aeef', '#ef9ca9'];
    view.scores.forEach((score, index) => {
      const x = 376 + index % 2 * 122;
      const y = 470 + Math.floor(index / 2) * 39;
      label('score_' + index, players[index] + ' · ' + score, x, y, 13, palettes[index]);
    });
    for (const rotation of rotations) {
      control('rotation_' + rotation, t('stack_rotate', {n: rotation + 1}), rotation === rot);
    }
    if (active) control('drop', t('stack_drop'), !selected);
    const move = active && event === 'drop' && selected ? {rot, col} : null;
    return {scene, local_state: {key, rot: rot ?? null, col}, ...(move ? {make_move: move} : {})};
  },
};
