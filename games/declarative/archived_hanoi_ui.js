const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const s = {...WORDS, ...state.strings};
    const t = (key, values = {}) => s[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg] ?? ''));
    const running = state.status === 'ongoing' && !v.solved;
    const active = running && !state.replay && state.acting_for_player_index === 0;
    const scene = {labels: [], controls: [], targets: [], pieces: []};
    const actions = new Map();
    const x = peg => 113 + peg * 186;
    const label = (id, text, left, y, font_size, color = '#fff0d9') =>
      scene.labels.push({id, text, x: left, y, font_size, color});
    const piece = (id, type, at, text) =>
      scene.pieces.push({id, type, board: 'main', position: at, text, actions: []});
    const control = (id, label, move) => {
      scene.controls.push({id, kind: 'button', label});
      if (move) actions.set(id, move);
    };
    const target = (id, peg, label) =>
      scene.targets.push({id, board: 'main', position: {x: x(peg), y: 257}, aria_label: label, color: '#ebca86',
        hit_area: {x: 0, y: 0, width: 170, height: 226}});
    let from = previous?.moveCount === state.move_count && active ? previous.from : null;
    let restart = previous?.moveCount === state.move_count && active && previous.restart;
    if (active && event?.type === 'tap') {
      const origin = /^from_0_([0-2])$/.exec(event.id);
      if (origin && v.pegs?.[Number(origin[1])]?.length) from = Number(origin[1]);
      if (event.id === 'clear') from = null;
      if (event.id === 'confirm_restart') restart = !restart;
    }
    label('title', t('title'), 25, 16, 28);
    label('status', t(v.solved ? 'hanoi_solved' : v.phase === 'setup' ? 'hanoi_choose' :
      from === null ? 'hanoi_start' : 'hanoi_where'), 25, 58, 17, '#b5e0d4');
    const pegs = v.pegs ?? [[], [], []];
    for (let peg = 0; peg < 3; peg++) {
      piece('base_' + peg, peg === from ? 'base_selected' : 'base', {x: x(peg), y: 344});
      piece('pole_' + peg, 'pole', {x: x(peg), y: 239});
      label('name_' + peg, t(peg === 2 ? 'hanoi_goal' : 'hanoi_peg', {n: peg + 1}),
        x(peg) - 62, 366, 19, '#f8d68b');
      pegs[peg].forEach((disk, level) =>
        piece('disk_' + disk, 'disk_' + disk, {x: x(peg), y: 325 - level * 32}, String(disk)));
    }
    if (v.phase !== 'setup') {
      label('moves', t('hanoi_moves', {used: v.moves, min: v.min}), 25, 405, 16);
    }
    if (active && v.phase === 'setup') {
      for (let setup = 3; setup <= 5; setup++) control('setup_' + setup, t('hanoi_disks', {n: setup}), {setup});
    } else if (active) {
      const top = peg => pegs[peg][pegs[peg].length - 1];
      for (let peg = 0; peg < 3; peg++) {
        if (from !== null && peg !== from && (top(peg) === undefined || top(from) < top(peg))) {
          const id = 'to_0_' + peg;
          target(id, peg, t('hanoi_to', {n: peg + 1}));
          actions.set(id, {from, to: peg});
        } else if (top(peg) !== undefined && peg !== from) {
          target('from_0_' + peg, peg, t('hanoi_from', {n: peg + 1}));
        }
      }
      if (from !== null) control('clear', t('hanoi_clear'));
      if (restart) control('restart', t('hanoi_confirm'), {setup: v.disks});
      control('confirm_restart', t(restart ? 'hanoi_cancel' : 'hanoi_restart'));
    }
    const move = active && event?.type === 'tap' ? actions.get(event.id) : null;
    return {scene, local_state: {moveCount: state.move_count, from, restart: restart === true},
      ...(move ? {make_move: move} : {})};
  },
};
