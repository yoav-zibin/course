const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {columns, rowsPerSeat, unit, width, height} = BOARD;
    const actor = state.acting_for_player_index;
    const active = !state.replay && state.status === 'ongoing' &&
      state.turn_of_player_indices?.includes(actor);
    const legal = new Map(active ? (view.options || view.actions || []).map(move => [move.pit, move]) : []);
    const pits = view.pits?.flat() || [];
    const captured = view.stores || view.captured || [0, 0];
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const playerName = seat => state.players?.[seat]?.name || text('pit_player', {n: seat + 1});
    const scene = {labels: [], pieces: [], targets: []};
    const label = (id, content, x, y, size = 22, color = '#f6ebd5') =>
      scene.labels.push({id, text: content, x, y, font_size: size, color});
    const piece = (id, type, position, text) =>
      scene.pieces.push({id, type, board: 'board', position, ...(text === undefined ? {} : {text})});
    label('title', text('title'), 22, 15, 30);
    const turn = state.turn_of_player_indices?.[0];
    if (state.status === 'over') {
      const winner = view.winner;
      const outcome = winner === 0 || winner === 1
        ? text('board_wins', {name: playerName(winner)})
        : text(view.draw || winner === -1 ? 'board_draw' : 'board_finished');
      label('status', outcome, 23, 52);
    } else if (active || Number.isInteger(turn)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: playerName(turn)}), 23, 52);
    }
    for (const seat of [1, 0]) {
      label(`score_${seat}`, text('pit_score', {name: playerName(seat), count: captured[seat]}),
        23, seat === 1 ? 88 : height - 33, 19, seat === 1 ? '#f0bda0' : '#b8e5d3');
    }

    const left = (width - (columns - 1) * unit) / 2;
    for (const [pit, count] of pits.entries()) {
      const seat = Math.floor(pit / (columns * rowsPerSeat));
      const row = Math.floor(pit / columns) % rowsPerSeat;
      const col = pit % columns;
      const visualRow = seat === 1 ? row : (rowsPerSeat * 2 - 1 - row);
      const visualCol = seat === 1 && rowsPerSeat === 1 ? columns - 1 - col : col;
      const position = {x: left + visualCol * unit,
        y: 129 + visualRow * unit + (seat === 0 ? 18 : 0)};
      piece(`rim_${pit}`, legal.has(pit) ? 'available' : `rim_${seat}`, position);
      piece(`pit_${pit}`, count ? 'pit' : 'empty', position, String(count));
      if (legal.has(pit)) {
        scene.targets.push({id: `sow_${pit}`, board: 'board', position,
          hit_area: {x: 0, y: 0, width: unit - 2, height: unit - 2}, color: '#00000000',
          aria_label: text('pit_sow', {n: pit + 1, count})});
      }
    }
    const event = active && message.event?.type === 'tap' && /^sow_(\d+)$/.exec(message.event.id);
    const move = event ? legal.get(Number(event[1])) : undefined;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
