const gameUI = {
  reduce(message) {
    const state = message.type === 'ui_event' ? message.state_changed : message;
    const view = state.view || state.state;
    const scene = {labels: [], pieces: [], controls: []};
    const out = {scene, local_state: {}};
    const strings = {...WORDS, ...state.strings};
    const text = (key, params = {}) => strings[key].replace(/\{(\w+)\}/g, (_, field) => String(params[field] ?? ''));
    const label = (id, content, x, y, fontSize = 20, color = '#f8f2de') =>
      scene.labels.push({id, text: content, x, y, font_size: fontSize, color});

    if (!view?.data) {
      label('waiting', text('waiting'), 16, 18);
      return out;
    }
    const data = view.data;
    const replay = Boolean(state.replay);
    const ongoing = state.status === 'ongoing' && !view.done;
    const active = ongoing && !replay && state.acting_for_player_index === view.seat;
    const seat = n => n + 1;
    const rollNumber = value => value === 1000 ? 21 : value > 100 ? (value - 100) * 11 : value;
    const rollName = value => value === 1000 ? text('mexico_roll') :
      value > 100 ? text('double_roll', {roll: rollNumber(value)}) : String(value);

    label('round', text('round', {n: view.round}), 16, 11, 19, '#efce8c');
    const status = view.done ? text('seat_wins', {n: seat(view.winner)}) :
      replay ? text('replay') :
      ongoing ? text(active ? 'seat_your_turn' : 'seat_turn', {n: seat(view.seat)}) :
      text(state.status === 'over' ? 'ended' : 'waiting');
    label('status', status, 16, 36, 25);
    for (const [i, chips] of view.scores.entries()) {
      const rawName = state.players?.[i]?.name || '';
      const name = String(rawName).replace(/\s+/gu, ' ').trim();
      const identity = name ? text('seat_name', {n: seat(i), name}) : text('seat', {n: seat(i)});
      const color = ongoing && i === view.seat ? '#ffe6aa' : '#f8f2de';
      const fontSize = Math.min(21, 225 / Math.max(1, Array.from(identity).length) * 1.5);
      label('player_' + i, identity, 16, 78 + i * 34, fontSize, color);
      label('chips_' + i, text('chips', {n: chips}), 268, 78 + i * 34, 20, color);
    }

    const completed = data.lastRound;
    if (!view.done) {
      label('rolls_used', text('roll_count', {n: data.rolls, limit: data.limit}), 16, 154, 20, '#efce8c');
      if (view.roll.length === 2) {
        const [hi, lo] = [...view.roll].sort((a, b) => b - a);
        const value = hi === 2 && lo === 1 ? 1000 : hi === lo ? 100 + hi : hi * 10 + lo;
        const faces = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
        view.roll.forEach((face, i) => scene.pieces.push({
          id: 'die_' + i, type: 'die', board: 'table', position: {x: 62 + i * 68, y: 217},
          text: faces[face - 1], aria_label: text('dice_value', {n: i + 1, value: face}), actions: [],
        }));
        label('current_roll', rollName(value), 180, 202, 25);
      } else if (ongoing) {
        label('first_roll', text(data.taken[data.leader] ? 'roll_to_beat' : 'lead_roll'), 16, 201, 21);
      }
      if (data.taken[data.leader]) {
        label('kept', text('kept', {n: seat(data.leader), roll: rollName(data.values[data.leader])}), 16, 261, 19);
      }
    }
    if (completed) {
      const y = view.done ? 177 : 304;
      label('kept_rolls', text('round_result', {
        n: completed.number, first: rollNumber(completed.values[0]), second: rollNumber(completed.values[1]),
      }), 16, y, 19, '#efce8c');
      const feedback = completed.loser === null ? text('tied_round') :
        text('chip_loss', {n: seat(completed.loser), chips: completed.chipsLost});
      label('round_feedback', feedback, 16, y + 27, 21);
    }

    const tap = message.type === 'ui_event' && message.event.type === 'tap' ? message.event.id : null;
    if (active) {
      for (const move of view.actions || []) {
        const key = move.a === 'bank' ? 'keep_roll' : data.rolls ? 'roll_again' : 'roll_dice';
        scene.controls.push({id: move.a, kind: 'button', label: text(key)});
        if (tap === move.a) out.make_move = move;
      }
    }
    return out;
  }
};
