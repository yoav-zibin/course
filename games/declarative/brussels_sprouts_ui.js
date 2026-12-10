const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const {view} = state;
    const words = {...WORDS, ...state.strings};
    const t = (key, params = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '');
    const playerName = seat => Array.from(state.players[seat]?.name || '').slice(0, 16).join('');
    const winner = view.winners[0];
    const over = state.status === 'over' || winner != null;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const choices = active ? view.choices : [];
    const origins = new Set(choices.flatMap(({a, b}) => [a, b]));
    const key = state.move_count + ':' + view.seat;
    let selected = key === previous?.key && origins.has(previous.selected) ? previous.selected : null;
    const tap = message.event?.type === 'tap' && /^arm_(\d+)$/.exec(message.event.id);
    const arm = tap ? Number(tap[1]) : null;
    let move;
    if (origins.has(arm)) {
      if (selected === null) {
        selected = arm;
      } else if (selected === arm) {
        selected = null;
      } else {
        move = choices.find(({a, b}) => (a === selected && b === arm) || (b === selected && a === arm));
        if (move) selected = null;
      }
    }

    const partners = new Set(choices.filter(({a, b}) => a === selected || b === selected)
      .map(({a, b}) => a === selected ? b : a));
    const scene = {labels: [], pieces: [], paths: []};
    const label = (id, text, x, y, font_size, color) => scene.labels.push({id, text, x, y, font_size, color});
    const status = winner != null ? t('winners', {names: playerName(winner)}) :
      over ? t('match_finished') : t('turn', {name: playerName(view.seat)});
    label('status', status, 14, 12, 25, '#fbf4df');
    const hint = winner != null ? t('no_pairs') :
      over ? '' : state.replay ? t('history') :
      active ? t(selected === null ? 'choose_arm' : 'choose_partner') : t('waiting');
    if (hint) label('hint', hint, 14, 44, 18, '#d4e8d9');
    const moved = view.next > 8;
    if (moved) label('move', t('new_arms', {n: (view.next - 8) / 2}), 14, 71, 16, '#ffdf97');

    let top = 103;
    for (let index = 0; index < view.regions.length; index += 2) {
      let rowHeight = 0;
      for (const [column, region] of view.regions.slice(index, index + 2).entries()) {
        const number = index + column + 1;
        const left = 14 + column * 198;
        const lines = region.reduce((sum, cycle) => sum + Math.ceil(cycle.length / 4), 0);
        const height = 34 + 46 * lines;
        const hasSelection = region.some(cycle => cycle.includes(selected));
        const corners = [[left, top], [left + 190, top], [left + 190, top + height],
          [left, top + height], [left, top]];
        scene.paths.push({id: 'outline_' + number, points: corners.map(([x, y]) => ({x, y})),
          color: hasSelection ? '#93e2be' : '#567566', width: hasSelection ? 2.5 : 1.5});
        label('region_' + number, t('region', {n: number}), left + 9, top + 6, 17, '#d4e8d9');
        let row = 0;
        for (const cycle of region) {
          for (const [i, id] of cycle.entries()) {
            const isNew = moved && id >= view.next - 2;
            const isSelected = id === selected;
            const canTap = selected === null ? origins.has(id) : isSelected || partners.has(id);
            const type = isSelected ? 'selected' : canTap ? 'available' : 'inactive';
            scene.pieces.push({
              id: 'arm_' + id, board: 'main', type,
              position: {x: left + 26 + 46 * (i % 4), y: top + 53 + 46 * (row + Math.floor(i / 4))},
              text: (isNew ? '+' : '') + (id + 1), selected: isSelected,
              aria_label: t(isSelected ? 'cancel_arm' : isNew ? 'new_arm' : 'arm', {n: id + 1}),
              actions: canTap ? ['tap'] : [],
            });
          }
          row += Math.ceil(cycle.length / 4);
        }
        rowHeight = Math.max(rowHeight, height);
      }
      top += rowHeight + 8;
    }
    return {scene, local_state: {key, selected}, ...(move ? {make_move: move} : {})};
  },
};
