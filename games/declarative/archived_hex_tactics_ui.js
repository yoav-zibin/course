const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const view = state.view;
    const fish = BOARD.mode === 'fish';
    const sheep = BOARD.mode === 'sheep';
    const seat = fish ? view.to_move : sheep ? view.current : view.seat;
    const active = state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === seat;
    const key = state.move_count + ':' + String(state.acting_for_player_index);
    let from = active && key === previous?.key ? previous.from : null;
    let count = active && key === previous?.key ? previous.count : 1;
    const options = active ? view.options : [];
    const open = /^(?:select)_(\d+)$/.exec(event);
    if (open) {
      const index = Number(open[1]);
      if (options.some(move => move.from === index)) {
        from = index;
        count = 1;
      }
    }
    if (event === 'cancel') from = null;
    const number = /^share_(\d+)$/.exec(event);
    if (sheep && from !== null && number) count = Number(number[1]);

    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 15).join(''));
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = BOARD.ink) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const pos = index => ({cell: String(index)});
    const piece = (id, index, type, extra) =>
      scene.pieces.push({id, type, board: 'main', position: pos(index), ...extra});
    const target = (id, index, aria_label) => scene.targets.push({
      id, board: 'main', position: pos(index), color: BOARD.accent, aria_label,
      hit_area: {x: -BOARD.hit / 2, y: -BOARD.hit / 2, width: BOARD.hit, height: BOARD.hit},
    });
    const control = (id, text, disabled = false) =>
      scene.controls.push({id, kind: 'button', label: text, disabled});
    const winners = sheep ? view.winners : view.winner == null ? [] : [view.winner];
    const over = state.status === 'over' || view.over || view.phase === 'over';
    const winningName = winners.map(seat => names[seat]).join(' · ');
    let status;
    if (sheep) {
      status = over ? t(winners.length === 1 ? 'over_wins' : winners.length > 1 ? 'over_draw' : 'over_none',
        {names: winningName, score: view.scores[winners[0]]}) :
        active ? t(view.phase === 'place' ? 'your_place' : from === null ? 'your_pick' : 'your_target') :
          t('waiting_for', {names: names[seat]});
    } else {
      status = over ? (winners.length ? t('wins', {name: winningName}) : t('draw')) :
        active ? t('your_move') : t('waiting_for', {name: names[seat], names: names[seat]});
    }
    label('title', t('title'), 22, 14, 31);
    label('status', status, 22, 53, 17, BOARD.subdued);
    if (fish) {
      const hint = view.phase === 'setup' ? 'setup_hint' : from === null ? 'select_hint' : 'slide_hint';
      if (active) label('hint', t(hint), 22, BOARD.height - 25, 16, BOARD.subdued);
      view.scores.forEach((score, i) => label('score_' + i,
        t('player_score', {name: names[i], fish: score, tiles: view.collected[i]}), 23 + i * 294, 80, 16, BOARD.players[i]));
      view.board.forEach((fish, i) => {
        if (fish === 0) {
          piece('water_' + i, i, 'water');
          return;
        }
        const penguin = view.penguins[i];
        const details = {floe: i + 1, fish};
        if (!penguin) piece('ice_' + i, i, 'ice_' + fish, {text: String(fish), aria_label: t('empty_floe', details)});
        else piece('penguin_' + i, i, 'penguin_' + (penguin - 1), {
          text: '♟ ' + fish, selected: from === i, aria_label: t(penguin === seat + 1 ? 'your_penguin' : 'enemy_penguin', details),
        });
      });
    } else if (sheep) {
      view.scores.forEach((score, i) => label('score_' + i,
        t('player_line', {symbol: '', name: names[i], score}), 24 + (i % 2) * 282,
        90 + Math.floor(i / 2) * 24, 16, BOARD.players[i]));
      view.owner.forEach((owner, i) => {
        if (owner < 0) return;
        piece('flock_' + i, i, 'flock_' + owner, {
          text: String(view.count[i]), selected: from === i, aria_label: t('stack_label',
            {row: Math.floor(i / 8) + 1, column: i % 8 + 1, name: names[owner], count: view.count[i]}),
        });
      });
    } else {
      view.cells.forEach((stone, i) => {
        if (stone) piece('stone_' + i, i, 'stone_' + (stone - 1));
      });
    }

    const selectable = [...new Set(options.filter(move => move.from !== undefined).map(move => move.from))];
    for (const cell of selectable) {
      if (cell !== from) target('select_' + cell, cell, fish ?
        t('your_penguin', {floe: cell + 1, fish: view.board[cell]}) : t('stack_label',
          {row: Math.floor(cell / 8) + 1, column: cell % 8 + 1, name: names[seat], count: view.count[cell]}));
    }
    for (const move of options.filter(move => move.from === undefined || move.from === from)) {
      const cell = move.place ?? move.cell ?? move.to;
      const id = 'play_' + cell;
      const label = fish ? t(move.place !== undefined ? 'place_penguin' : 'slide_to', {floe: cell + 1}) :
        sheep ? t('empty_label', {row: Math.floor(cell / 8) + 1, column: cell % 8 + 1}) :
          t('cell_label', {n: cell + 1});
      target(id, cell, label);
      if (event === id) {
        const applied = sheep && move.from !== undefined ? {from, count, direction: move.direction} : move;
        return {scene, local_state: {key, from, count}, make_move: applied};
      }
    }
    if (from !== null) {
      control('cancel', t('cancel'));
      if (sheep) {
        for (let n = 1; n < view.count[from]; n++) control('share_' + n, t('amount', {count: n}), n === count);
      }
    }
    return {scene, local_state: {key, from, count}};
  },
};
