const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg] ?? ''));
    const setup = view.phase === 'setup';
    const active = state.status === 'ongoing' && !view.solved && !state.replay &&
      state.my_player_index === 0 && state.acting_for_player_index === 0;
    const scene = {labels: [], controls: [], targets: [], pieces: []};
    const pegs = view.pegs ?? [[], [], []];
    const x = peg => 84 + peg * 156;
    const top = peg => pegs[peg][pegs[peg].length - 1];
    const legal = (from, to) => from !== to && top(from) !== undefined &&
      (top(to) === undefined || top(from) < top(to));
    const canPick = peg => pegs.some((_, to) => legal(peg, to));
    const sameTurn = active && !setup && previous?.moveCount === state.move_count;
    let from = sameTurn ? previous.from : null;
    let restart = sameTurn && previous.restart === true;
    let move;

    if (active && event?.type === 'tap') {
      const id = event.id;
      if (setup) {
        const choice = /^setup_([3-5])$/.exec(id);
        if (choice) move = {setup: Number(choice[1])};
      } else if (restart) {
        if (id === 'cancel_restart') restart = false;
        if (id === 'restart') move = {setup: view.disks};
      } else if (id === 'confirm_restart') {
        from = null;
        restart = true;
      } else if (from === null) {
        const origin = /^from_0_([0-2])$/.exec(id);
        if (origin && canPick(Number(origin[1]))) from = Number(origin[1]);
      } else {
        if (id === 'clear') from = null;
        const destination = /^to_0_([0-2])$/.exec(id);
        if (destination && from !== null && legal(from, Number(destination[1]))) {
          move = {from, to: Number(destination[1])};
        }
      }
    }

    const label = (id, text, left, y, font_size, color = '#fff0d9') =>
      scene.labels.push({id, text, x: left, y, font_size, color});
    const headline = view.solved ? 'hanoi_solved' : state.status === 'over' ? 'hanoi_ended' :
      state.replay ? 'hanoi_replay' : !active ? 'hanoi_watching' :
      setup ? 'hanoi_choose' : restart ? 'hanoi_confirm' : 'hanoi_turn';
    const prompt = view.solved ? (view.moves === view.min ? 'hanoi_optimal' : 'hanoi_complete') :
      !active || setup ? 'hanoi_objective' : restart ? 'hanoi_reset_note' :
      from === null ? 'hanoi_start' : 'hanoi_where';
    label('status', t(headline), 20, 14, 26);
    label('prompt', t(prompt, {disk: from === null ? '' : top(from)}), 20, 49, 21, '#b5e0d4');

    const piece = (id, type, peg, y, text, selected = false) => {
      scene.pieces.push({id, type, board: 'main', position: {x: x(peg), y}, text, selected, actions: []});
    };
    const target = (id, peg, aria, color) =>
      scene.targets.push({
        id, board: 'main', position: {x: x(peg), y: 172}, aria_label: aria, color,
        hit_area: {x: -73, y: -82, width: 146, height: 164},
      });
    for (let peg = 0; peg < 3; peg++) {
      const goal = peg === 2;
      piece('pole_' + peg, 'pole', peg, 168);
      piece('base_' + peg, goal ? 'base_goal' : 'base', peg, 245);
      pegs[peg].forEach((disk, level) =>
        piece('disk_' + disk, 'disk_' + disk, peg, 228 - level * 29, String(disk),
          from === peg && disk === top(peg)));
      label('name_' + peg, t(goal ? 'hanoi_goal' : 'hanoi_peg', {n: peg + 1}),
        x(peg) - 52, 260, 19, goal ? '#ffda87' : '#fff0d9');
      if (!active || setup || restart) continue;
      if (from === null && canPick(peg)) {
        target('from_0_' + peg, peg, t('hanoi_from', {n: peg + 1}), '#72adc00e');
      } else if (peg === from) {
        target('clear', peg, t('hanoi_clear'), '#f8d68b16');
      } else if (from !== null && legal(from, peg)) {
        target('to_0_' + peg, peg, t('hanoi_to', {n: peg + 1}), '#b8ef5b30');
      }
    }
    if (!setup) {
      label('moves', t('hanoi_moves', {used: view.moves, min: view.min}), 20, 304, 21);
    }
    const control = (id, key, args) => scene.controls.push({id, kind: 'button', label: t(key, args)});
    if (active && setup) {
      for (let count = 3; count <= 5; count++) control('setup_' + count, 'hanoi_disks', {n: count});
    } else if (active && restart) {
      control('cancel_restart', 'hanoi_cancel');
      control('restart', 'hanoi_confirm');
    } else if (active) {
      control('confirm_restart', 'hanoi_restart');
    }
    return {scene, local_state: {moveCount: state.move_count, from, restart},
      ...(move ? {make_move: move} : {})};
  },
};
