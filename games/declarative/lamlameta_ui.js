const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {columns, unit, width} = BOARD;
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over' || view.over;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      Number.isInteger(turn) && state.acting_for_player_index === turn;
    const legal = new Map(active ? (view.actions || []).map(move => [move.pit, move]) : []);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const playerName = seat => state.players?.[seat]?.name || text('pit_player', {n: seat + 1});
    const shortName = seat => {
      const name = Array.from(playerName(seat));
      return name.length > 19 ? name.slice(0, 18).join('') + '…' : name.join('');
    };
    const scene = {labels: [], pieces: [], targets: [], paths: []};
    const label = (id, content, x, y, font_size, color = '#fff0cf') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, board: 'board', position, actions: [], ...extra});

    if (over) {
      const winner = view.winner;
      const status = winner === 0 || winner === 1
        ? text('board_wins', {name: shortName(winner)})
        : text(winner === -1 ? 'board_draw' : 'board_finished');
      label('status', status, 20, 15, 33);
    } else if (Number.isInteger(turn)) {
      label('status', text('pit_turn', {name: shortName(turn)}), 20, 15, 33, '#ffdb8c');
    }
    if (active) label('hint', text('pit_choose'), 20, 55, 25);

    const captured = view.captured || [0, 0];
    const last = view.last_move;
    const left = (width - (columns - 1) * unit) / 2;
    for (const seat of [1, 0]) {
      const upper = seat === 1;
      const rowY = upper ? 146 : 223;
      const scoreY = upper ? 91 : 254;
      const rowColor = upper ? '#f0bda0' : '#b8e5d3';
      const gain = last?.scored?.[seat] || 0;
      label(`score_${seat}`, text(gain ? 'pit_score_gain' : 'pit_score', {
        name: shortName(seat), count: captured[seat], gain
      }), 20, scoreY, 23, rowColor);

      // Each arrow sits at the end of its row in the fixed viewing orientation.
      const direction = upper ? -1 : 1;
      const x = width - 36;
      const y = scoreY + 13;
      scene.paths.push({id: `direction_${seat}`, color: rowColor, width: 3, points: [
        {x: x - 13 * direction, y}, {x: x + 13 * direction, y},
        {x: x + 5 * direction, y: y - 7}, {x: x + 13 * direction, y},
        {x: x + 5 * direction, y: y + 7}
      ]});

      for (const [col, count] of (view.pits?.[seat] || []).entries()) {
        const pit = seat * columns + col;
        const position = {x: left + (upper ? columns - 1 - col : col) * unit, y: rowY};
        const available = legal.has(pit);
        piece(`rim_${pit}`, available ? 'available' : `rim_${seat}`, position);
        piece(`pit_${pit}`, count ? 'pit' : 'empty', position, {
          text: String(count),
          aria_label: text('pit_read', {name: playerName(seat), n: col + 1, count})
        });
        if (last?.from === pit) {
          piece('last_from', 'start', {x: position.x - 8, y: rowY + (upper ? 28 : -28)});
        }
        if (last?.to === pit) {
          piece('last_to', 'landing', {x: position.x + 8, y: rowY + (upper ? 28 : -28)});
        }
        if (available) {
          scene.targets.push({id: `sow_${pit}`, board: 'board', position,
            hit_area: {x: -unit / 2, y: -29, width: unit, height: 58}, color: '#00000000',
            aria_label: text('pit_sow', {n: col + 1, count})});
        }
      }
    }
    if (last) label('last_move', text('pit_last'), 20, 290, 22);

    const event = active && message.event?.type === 'tap' && /^sow_(\d+)$/.exec(message.event.id);
    const move = event ? legal.get(Number(event[1])) : undefined;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
