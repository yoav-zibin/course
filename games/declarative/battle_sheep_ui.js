const SYMBOLS = ['●', '■', '▲', '◆'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state;
    const event = message.event;
    const tap = event?.type === 'tap' ? event.id : '';
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const label = (id, text, y, {x = 18, size = 23, width = BOARD.width - 36, color = BOARD.ink} = {}) => {
      scene.labels.push({id, text, x, y, color,
        font_size: Math.min(size, width / Math.max(1, Array.from(text).length * 0.62))});
    };
    if (!view?.owner) {
      label('status', t('waiting_platform'), 16);
      return {scene, local_state: null};
    }

    const seat = state.turn_of_player_indices?.[0] ?? view.current;
    const over = state.status === 'over' || view.over;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === seat;
    const options = active ? view.options : [];
    const sources = new Set(options.filter(move => move.from !== undefined).map(move => move.from));
    const key = state.move_count + ':' + seat;
    const carriesSelection = key === previous?.key && sources.has(previous.from);
    let from = carriesSelection ? previous.from : null;
    let count = carriesSelection ? previous.count : 1;
    const picked = /^flock_(\d+)$/.exec(tap);
    if (picked && sources.has(Number(picked[1]))) {
      const cell = Number(picked[1]);
      from = from === cell ? null : cell;
      count = 1;
    }
    if (tap === 'cancel') {
      from = null;
      count = 1;
    }

    const names = state.players.map(player => player.name);
    const short = name => {
      const chars = Array.from(name || '');
      return chars.length <= 12 ? chars.join('') : chars.slice(0, 11).join('') + '…';
    };
    const identities = names.map((name, i) => SYMBOLS[i] + ' ' + short(name));
    const scores = view.owner.reduce((scores, owner) => {
      if (owner >= 0) scores[owner]++;
      return scores;
    }, view.scores.map(() => 0));
    const winner = view.winners[0];
    const winDetails = {names: view.winners.map(i => identities[i]).join(' / '), score: scores[winner]};
    let status = t('turn', {name: identities[seat]});
    let hint = active ? t(view.phase === 'place' ? 'your_place' : from === null ? 'your_pick' : 'your_target') : '';
    let statusColor = BOARD.players[seat];
    if (over) {
      status = t(view.winners.length === 1 ? 'over_wins' : view.winners.length > 1 ? 'over_draw' : 'over_none', winDetails);
      statusColor = BOARD.players[winner];
      hint = view.winners.length === 1 && scores.filter(score => score === scores[winner]).length > 1 ? t('herd_win') : '';
    } else if (state.replay) {
      status = t('replay', {index: state.replay.index, total: state.replay.total});
      statusColor = BOARD.ink;
    }
    label('status', status, 12, {size: 30, color: statusColor || BOARD.ink});
    if (hint) label('hint', hint, 48, {size: 24});
    scores.forEach((score, i) => label('score_' + i,
      t(i === state.my_player_index ? 'player_line_you' : 'player_line',
        {symbol: SYMBOLS[i], name: short(names[i]), score}),
      80 + Math.floor(i / 2) * 27,
      {x: 18 + (i % 2) * (BOARD.width / 2), width: BOARD.width / 2 - 30, color: BOARD.players[i]}));

    const pos = cell => ({cell: String(cell)});
    const coordinates = cell => ({row: Math.floor(cell / 8) + 1, column: cell % 8 + 1});
    if (view.last) {
      for (const cell of new Set([view.last.from, view.last.to])) {
        scene.pieces.push({id: 'last_' + cell, type: 'last_ring', board: 'main',
          position: pos(cell), actions: [], z: -1});
      }
      label('last', t(view.last.kind === 'place' ? 'last_place' : 'last_move',
        {name: identities[view.last.seat], count: view.last.count}), BOARD.height - 32, {size: 23});
    }

    const destinations = options.filter(move => move.place !== undefined || move.from === from);
    const targetId = move => 'play_' + (move.place ?? move.to);
    const targetIds = destinations.map(targetId);
    view.owner.forEach((owner, cell) => {
      if (owner < 0) return;
      const selected = cell === from;
      scene.pieces.push({id: 'flock_' + cell, type: 'flock_' + owner, board: 'main',
        position: pos(cell), text: SYMBOLS[owner] + ' ' + view.count[cell], selected,
        aria_label: t('stack_label', {...coordinates(cell), name: names[owner], count: view.count[cell]}),
        actions: sources.has(cell) ? ['tap'] : [],
        move_targets: selected ? targetIds : []});
    });
    for (const move of destinations) {
      const cell = move.place ?? move.to;
      scene.targets.push({id: targetId(move), board: 'main', position: pos(cell), color: BOARD.accent,
        aria_label: t('empty_label', coordinates(cell)),
        hit_area: {x: -27, y: -27, width: 54, height: 54}});
    }

    if (from !== null) {
      const max = view.count[from] - 1;
      if (tap === 'fewer') count = Math.max(1, count - 1);
      if (tap === 'more') count = Math.min(max, count + 1);
      label('amount', t('split', {count, left: view.count[from] - count}), BOARD.height - 62, {size: 25});
      scene.controls.push(
        {id: 'fewer', kind: 'button', label: t('fewer'), disabled: count === 1},
        {id: 'more', kind: 'button', label: t('more'), disabled: count === max},
        {id: 'cancel', kind: 'button', label: t('cancel')},
      );
    }

    const result = {scene, local_state: {key, from, count}};
    const drop = event?.type === 'drop' && from !== null && event.piece_id === 'flock_' + from;
    const move = destinations.find(option => targetId(option) === (drop ? event.target_id : tap));
    if (move) {
      result.make_move = move.place !== undefined ? {place: move.place} : {from, count, direction: move.direction};
      result.local_state = null;
    }
    return result;
  },
};
