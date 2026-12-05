const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {columns, unit, width} = BOARD;
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over' || view.over;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      Number.isInteger(turn) && state.acting_for_player_index === turn;
    const legal = new Map(active ? (view.options || []).map(move => [move.pit, move]) : []);
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const playerName = seat => state.players?.[seat]?.name || text('pit_player', {n: seat + 1});
    const shortName = seat => {
      const name = Array.from(playerName(seat));
      return name.length > 16 ? name.slice(0, 15).join('') + '…' : name.join('');
    };
    const scene = {labels: [], pieces: [], targets: []};
    const label = (id, content, y, font_size, color = '#fff0cf') =>
      scene.labels.push({id, text: content, x: 18, y, font_size, color});
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, board: 'board', position, actions: [], ...extra});

    if (over) {
      const winner = view.winner;
      const result = winner === 0 || winner === 1
        ? text('board_wins', {name: shortName(winner)})
        : text(view.draw ? 'board_draw' : 'board_finished');
      label('status', result, 10, 29, '#ffdb8c');
      if (view.over) label('hint', text('pit_final'), 46, 20);
    } else if (Number.isInteger(turn)) {
      label('status', text('pit_turn', {name: shortName(turn)}), 10, 29, '#ffdb8c');
      if (legal.size) label('hint', text('pit_choose'), 46, 20);
    }

    const last = view.last_move;
    const stores = view.stores || [0, 0];
    for (const seat of [1, 0]) {
      label(`score_${seat}`, text(view.over ? 'pit_final_score' : 'pit_score',
        {name: shortName(seat), count: stores[seat]}), seat === 1 ? 79 : 365, 21,
      seat === 1 ? '#f4c5a9' : '#b8e5d3');
    }

    const left = (width - (columns - 1) * unit) / 2;
    const rowY = [326, 259, 127, 194];
    for (const [pit, count] of (view.pits || []).entries()) {
      const row = Math.floor(pit / columns);
      const seat = row < 2 ? 0 : 1;
      const position = {x: left + (pit % columns) * unit, y: rowY[row]};
      const available = legal.has(pit);
      piece(`rim_${pit}`, available ? 'available' : `rim_${seat}`, position);
      piece(`pit_${pit}`, count ? 'pit' : 'empty', position, {
        text: String(count), aria_label: text('pit_read', {name: playerName(seat), n: pit + 1, count})
      });
      if (last?.from === pit) {
        piece('last_from', 'start', {x: position.x - 8, y: position.y + 21}, {z: 1});
      }
      if (last?.to === pit) {
        piece('last_to', 'landing', {x: position.x + 8, y: position.y + 21}, {z: 1});
      }
      if (available) {
        const hit = unit - 4;
        scene.targets.push({id: `sow_${pit}`, board: 'board', position,
          hit_area: {x: -hit / 2, y: -hit / 2, width: hit, height: hit}, color: '#00000000',
          aria_label: text('pit_sow', {n: pit + 1, count})});
      }
    }
    if (last) {
      label('last_move', text('pit_last'), 394, 20);
      const feedback = last.relay_limit ? 'pit_relay_limit' : last.captured ? 'pit_captured' : 'pit_no_capture';
      label('move_feedback', text(feedback, {count: last.captured}), 419, 20);
    }

    const event = active && message.event?.type === 'tap' && /^sow_(\d+)$/.exec(message.event.id);
    const move = event ? legal.get(Number(event[1])) : undefined;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
