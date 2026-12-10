const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const view = state.view;
    const over = state.status === 'over' || view.over;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      view.seat === state.acting_for_player_index;
    const key = view.plies + ':' + view.seat;
    let entry = active && previous?.key === key ? previous.entry : null;
    if (event === 'cancel' || !view.options.some(option => option.at === entry)) entry = null;
    const source = /^from_(\d+)$/.exec(event);
    if (active && source && entry === null &&
        view.options.some(option => option.at === Number(source[1]))) entry = Number(source[1]);

    const strings = {...WORDS, ...state.strings};
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const scene = {labels: [], pieces: [], targets: [], controls: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#f6eee1') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, extra) =>
      scene.pieces.push({id, type, board: 'main', position, ...extra});
    const pos = cell => ({cell: String(cell)});
    const path = (id, cells, color, width) => scene.paths.push({
      id, color, width, points: cells.map(cell => {
        const {x, y} = BOARD.points[cell];
        return {x, y: y + BOARD.top};
      }),
    });
    const target = (id, cell, aria_label) => scene.targets.push({
      id, board: 'main', position: pos(cell), aria_label, color: '#00000000',
      hit_area: {x: -23, y: -23, width: 46, height: 46},
    });

    if (!over) {
      label('status', t('turn_name', {name: names[view.seat]}), 18, 12, 26);
    } else if (view.over) {
      const status = view.draw ? t('board_draw') : t('wins', {name: names[view.winner]});
      label('status', status, 18, 12, 26);
      label('hint', t(view.reserve[view.seat] === 0 ? 'empty_reserve' :
        view.draw ? 'equal_stones' : 'more_stones'), 18, 49, 19, '#e9cf91');
    } else if (active) {
      label('hint', t(entry === null ? 'pick_entry' : 'pick_direction'), 18, 49, 19, '#e9cf91');
    }
    view.reserve.forEach((count, seat) => {
      const x = 18 + seat * 254;
      label('reserve_name_' + seat, names[seat], x, 76, 19, BOARD.colors[seat]);
      label('reserve_' + seat, t('reserve_count', {count}), x, 100, 18, BOARD.colors[seat]);
    });

    view.cells.forEach((value, cell) => {
      if (!value) return;
      const owner = (value - 1) % 2;
      piece('stone_' + cell, (value > 2 ? 'gipf_' : 'stone_') + owner, pos(cell), {
        text: value > 2 ? '◆' : '',
        aria_label: t(value > 2 ? 'gipf_at' : 'stone_at', {name: names[owner], cell: cell + 1}),
      });
    });

    if (view.last) {
      const {at, dir, shifted, recycled} = view.last;
      const cells = [at];
      // Even an insertion on an empty point has a chosen direction.
      for (let i = 0; i < Math.max(1, shifted); i++) cells.push(BOARD.neighbors[cells[cells.length - 1]][dir]);
      path('last_push', cells, '#c4a474', 6);
      piece('last_entry', 'last_entry', pos(at));
      label('last_action', t('last_push', {name: names[1 - view.seat], cell: at + 1}),
        18, 566, 19);
      if (recycled.some(Boolean)) {
        label('recycled_0', t('returned', {count: recycled[0]}), 18, 594, 18, BOARD.colors[0]);
        label('recycled_1', t('returned', {count: recycled[1]}), 272, 594, 18, BOARD.colors[1]);
      }
    }
    if (!over) label('remaining', t('moves_left', {count: view.plies_left}), 18, 622, 17, '#badae4');

    let move;
    if (active && entry === null) {
      for (const cell of new Set(view.options.map(option => option.at))) {
        target('from_' + cell, cell, t('enter_label', {cell: cell + 1}));
      }
    } else if (active) {
      piece('selected_entry', 'selected_entry', pos(entry));
      for (const option of view.options) {
        if (option.at !== entry) continue;
        const cell = BOARD.neighbors[entry][option.dir];
        const id = 'dir_' + option.dir;
        path('option_' + option.dir, [entry, cell], '#f5dc93', 5);
        target(id, cell, t('push_toward', {cell: cell + 1}));
        if (id === event) move = option;
      }
      scene.controls.push({id: 'cancel', label: t('clear_selection'), kind: 'button'});
    }
    return {scene, local_state: {key, entry}, ...(move ? {make_move: move} : {})};
  },
};
