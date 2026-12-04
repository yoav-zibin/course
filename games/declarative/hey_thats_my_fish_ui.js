const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const seat = view.to_move;
    const over = state.status === 'over' || view.phase === 'over';
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === seat;
    const options = active ? view.options : [];
    const movable = new Set(options.filter(move => move.from !== undefined).map(move => move.from));
    const key = state.move_count + ':' + seat;
    let from = key === previous?.key && movable.has(previous.from) ? previous.from : null;
    const selection = /^select_(\d+)$/.exec(event);
    if (selection && movable.has(Number(selection[1]))) {
      const picked = Number(selection[1]);
      from = picked === from ? null : picked;
    }
    if (event === 'cancel') from = null;

    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => player.name);
    const shortName = (name, limit = 14) => {
      const chars = Array.from(name);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : name;
    };
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#e3f4f6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const target = (id, cell, aria_label, color, label) => scene.targets.push({
      id, board: 'main', position: {cell: String(cell)}, color, aria_label, label,
      hit_area: {x: -25, y: -22, width: 50, height: 44},
    });

    let status = active ? t('your_move') : t('waiting_for', {names: shortName(names[seat])});
    if (state.replay) status = t('moves_count', {count: state.move_count});
    if (over) {
      if (view.winner != null) {
        const result = view.scores[0] === view.scores[1] ? 'wins_on_floes' : 'wins';
        status = t(result, {name: shortName(names[view.winner])});
      } else {
        status = t(view.draw ? 'draw' : 'over');
      }
    }
    label('status', status, 20, 29, 26);
    if (!over) {
      const hint = view.phase === 'setup'
        ? (active ? 'place_progress' : 'phase_setup')
        : (active ? (from === null ? 'select_hint' : 'slide_hint') : 'phase_play');
      label('hint', t(hint, {count: view.placed[seat] + 1}), 20, 54, 20, '#bde0ec');
    }
    const colors = ['#f5bc75', '#92d4e7'];
    view.scores.forEach((fish, i) => {
      const x = 20 + i * 280;
      const current = !over && seat === i;
      const name = (current ? '● ' : '') + shortName(names[i], 11);
      label('name_' + i, name, x, 85, 22, colors[i]);
      label('score_' + i, t('score_totals', {fish, tiles: view.collected[i]}), x, 109, 19);
    });
    if (view.last >= 0) {
      label('last_move', t('last_floe', {floe: view.last + 1}), 20, 499, 19, '#bde0ec');
    }

    view.board.forEach((fish, cell) => {
      const position = {cell: String(cell)};
      const owner = view.penguins[cell] - 1;
      const details = {floe: cell + 1, fish, name: names[owner]};
      const piece = {board: 'main', position, actions: []};
      const last = cell === view.last ? '_last' : '';
      if (owner >= 0) {
        const sameSeat = owner === (state.acting_for_player_index ?? state.my_player_index);
        scene.pieces.push({
          ...piece, id: 'penguin_' + cell, type: 'penguin_' + owner + last,
          text: '♟ ' + fish, selected: from === cell,
          aria_label: t(sameSeat ? 'your_penguin' : 'named_penguin', details),
        });
      } else if (fish > 0) {
        scene.pieces.push({
          ...piece, id: 'ice_' + cell, type: 'ice_' + fish + last,
          text: String(fish), aria_label: t('empty_floe', details),
        });
      } else if (last) {
        scene.pieces.push({...piece, id: 'water_last', type: 'water_last',
          aria_label: t('last_floe', {floe: cell + 1})});
      }
    });

    for (const cell of movable) {
      const name = cell === from ? t('cancel') : t('your_penguin', {floe: cell + 1, fish: view.board[cell]});
      target('select_' + cell, cell, name, '#92d4e733');
    }
    const result = {scene, local_state: {key, from}};
    for (const move of options) {
      if (move.place === undefined && move.from !== from) continue;
      const cell = move.place ?? move.to;
      const id = 'play_' + cell;
      target(id, cell, t(move.place !== undefined ? 'place_penguin' : 'slide_to', {floe: cell + 1}), '#ffe0a6', String(view.board[cell]));
      if (event === id) result.make_move = move;
    }
    if (from !== null) scene.controls.push({id: 'cancel', kind: 'button', label: t('cancel')});
    return result;
  },
};
