const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const players = state.players.map(({name}) => {
      const letters = Array.from(name);
      return letters.length > 14 ? letters.slice(0, 13).join('') + '…' : name;
    });
    const over = view.over || state.status === 'over';
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.turnSeat;
    const key = state.move_count + ':' + view.turnSeat;
    const placements = active ? view.placements : [];
    const rotations = [...new Set(placements.map(move => move.rot))];
    const sameTurn = active && key === previous?.key;
    const previousRotation = sameTurn ? rotations.indexOf(previous.rot) : -1;
    const rot = event === 'rotate' && previousRotation !== -1
      ? rotations[(previousRotation + 1) % rotations.length]
      : rotations[Math.max(0, previousRotation)];
    const available = placements.filter(move => move.rot === rot);
    const column = /^col_([0-7])$/.exec(event);
    const requestedColumn = column ? Number(column[1]) : sameTurn ? previous.col : null;
    const selected = available.find(move => move.col === requestedColumn);

    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#f8e9d2') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const tile = (id, type, x, y, opacity = 1, scale = 1) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, opacity, scale, actions: []});
    const control = (id, label, disabled = false) =>
      scene.controls.push({id, kind: 'button', label, disabled});
    const x = col => 42 + 45 * col;
    const y = row => 198 + 41 * row;
    const palettes = ['#f3b971', '#8ed5c7', '#c5aeef', '#ef9ca9'];

    let status = t('stack_turn', {name: players[view.turnSeat]});
    if (over) {
      status = view.winners?.length === 1
        ? t('board_wins', {name: players[view.winners[0]]})
        : t(view.winners?.length > 1 ? 'board_draw' : 'board_finished');
    }
    label('status', status, 18, 10, 22, over ? '#f8e9d2' : palettes[view.turnSeat]);

    if (view.last_move) {
      const {seat, piece, cleared} = view.last_move;
      label('last_move', t(cleared ? 'stack_cleared' : 'stack_placed',
        {name: players[seat], piece, n: cleared}), 18, 38, 16, '#b5dbd2');
    }
    if (active) label('aim', t(selected ? 'stack_landing' : 'stack_choose',
      {n: selected ? selected.col + 1 : undefined}), 18, 61, 16);

    label('falling', t('stack_current', {piece: view.current}), 18, 88, 17);
    (available[0]?.cells ?? view.currentShape).forEach(([r, c], i) =>
      tile('falling_' + i, 'preview', 148 + c * 15, 90 + r * 15));
    label('upcoming', t('stack_next', {piece: view.next}), 224, 88, 17, '#b5dbd2');
    view.nextShape.forEach(([r, c], i) =>
      tile('upcoming_' + i, 'preview', 337 + c * 15, 90 + r * 15, 0.78));

    view.board.forEach((row, r) => row.forEach((seat, c) =>
      tile('cell_' + r + '_' + c, seat === -1 ? ((r + c) % 2 ? 'light' : 'dark') : 'seat_' + seat,
        x(c), y(r))));
    if (selected) selected.cells.forEach(([r, c], i) => {
      tile('shadow_' + i, 'seat_' + view.turnSeat, x(c + selected.col), y(r + selected.row), 0.86, 0.76);
    });
    for (let col = 0; col < view.board[0].length; col++) {
      if (available.some(move => move.col === col)) {
        scene.targets.push({id: 'col_' + col, board: 'table', position: {x: x(col), y: 155},
          label: String(col + 1), aria_label: t('stack_column', {n: col + 1}),
          color: selected?.col === col ? '#ffdf95' : '#b5dbd2',
          hit_area: {x: -20, y: -20, width: 40, height: 40}});
      } else {
        label('blocked_' + col, String(col + 1), x(col) - 4, 147, 15, '#9ab2b8');
      }
    }

    view.scores.forEach((score, index) => {
      const scoreX = 18 + index % 2 * 190;
      const scoreY = 592 + Math.floor(index / 2) * 24;
      const caption = players[index] + ' · ' + score;
      const size = Math.min(16, Math.floor(180 / Array.from(caption).length));
      label('score_' + index, caption, scoreX, scoreY, size, palettes[index]);
    });
    if (active) {
      control('rotate', t('stack_rotate_piece'), rotations.length < 2);
      control('drop', t('stack_drop'), !selected);
    }
    const move = active && event === 'drop' && selected ? {rot, col: selected.col} : null;
    return {scene, local_state: {key, rot: rot ?? null, col: selected?.col ?? null},
      ...(move ? {make_move: move} : {})};
  },
};
