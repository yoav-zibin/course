// The rules own scoring. The reducer reads the public marks and never sees an unsolved answer.
const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g,
      (token, field) => String(values[field] ?? token));
    const shortName = (seat, limit) => {
      const name = state.players.find(player => player.player_index === seat)?.name ??
        state.players[seat]?.name ?? String(seat + 1);
      const chars = Array.from(name);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : name;
    };
    const over = state.status === 'over' || view.over;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const key = (state.move_count ?? view.guesses.length) + ':' + view.seat;
    const old = previous?.key === key ? previous : {};
    const pageCount = Math.max(1, Math.ceil(view.guesses.length / 7));
    let page = old.page ?? pageCount - 1;
    let draft = active ? old.draft ?? '' : '';
    let invalid = active && old.invalid === true;
    if (event?.type === 'tap') {
      if (event.id === 'guess_previous') page = Math.max(0, page - 1);
      if (event.id === 'guess_next') page = Math.min(pageCount - 1, page + 1);
    }
    if (active && event?.type === 'change' && event.id === 'guess' && typeof event.value === 'string') {
      draft = event.value;
      invalid = false;
    }
    const word = draft.trim().toUpperCase();
    const submit = active && event?.type === 'tap' && event.id === 'guess_submit';
    if (submit) invalid = !/^[A-Z]{5}$/.test(word);

    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#eff7f2') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, label) => scene.controls.push({id, kind: 'button', label});
    const solo = state.players.length === 1;
    let status;
    if (view.over) {
      status = view.winner == null ? t(solo ? 'dordle_loss' : 'dordle_draw') :
        t(solo ? 'dordle_solo_win' : 'dordle_win', {name: shortName(view.winner, 18)});
    } else if (over || state.replay) {
      status = t(over ? 'dordle_ended' : 'dordle_replay');
    } else {
      status = active ? t('dordle_turn') : t('waiting', {name: shortName(view.seat, 18)});
    }
    label('status', status, 12, 9, 19, '#b1dfd3');
    if (!over && !state.replay && view.guesses_left != null && view.your_seat >= 0) {
      label('left', t('guesses_left', {n: view.guesses_left}), 12, 37, 15);
    }
    if (invalid) label('invalid', t('dordle_length'), 12, 60, 16, '#f3cd83');
    else if (active) label('help', t('dordle_goal'), 12, 60, 16);

    const boardX = [82, 242];
    for (let board = 0; board < 2; board++) {
      label('board_' + board, t('dordle_board', {n: board + 1}), boardX[board], 88, 17);
      if (view.solved[board] || view.secrets?.[board]) {
        const solved = view.guesses.find(guess => guess.marks[board].every(mark => mark === 2));
        const answer = view.secrets?.[board] ?? solved?.word;
        if (answer) label('answer_' + board, view.solved[board] ? '✓ ' + answer : answer,
          boardX[board], 111, 17, view.solved[board] ? '#a4e6bc' : '#f3cd83');
      }
    }

    const marks = [
      {symbol: '×', color: '#e7edf5', key: 'dordle_unmatched'},
      {symbol: '↔', color: '#251b11', key: 'dordle_elsewhere'},
      {symbol: '✓', color: '#142b20', key: 'dordle_exact'},
    ];
    const start = page * 7;
    const onPage = view.guesses.slice(start, start + 7);
    for (let row = 0; row < 7; row++) {
      const guess = onPage[row];
      const y = 150 + 33 * row;
      const number = String(start + row + 1);
      label('row_' + number, guess && !solo ? shortName(guess.seat, 7) : number, 12, y - 7, 13,
        guess && start + row === view.guesses.length - 1 ? '#ffdc91' : '#b1dfd3');
      for (let board = 0; board < 2; board++) {
        for (let index = 0; index < 5; index++) {
          const x = boardX[board] + 14 + 30 * index;
          const mark = guess?.marks[board][index];
          const id = 'tile_' + number + '_' + board + '_' + index;
          const piece = {id, type: guess ? 'mark_' + mark : 'empty', board: 'main',
            position: {x, y}, actions: []};
          if (guess) {
            const letter = guess.word[index];
            piece.text = letter;
            piece.aria_label = t('dordle_tile', {board: board + 1, row: number,
              clue: t('guess_mark_' + mark, {letter})});
            label('symbol_' + id, marks[mark].symbol, x + 5, y - 12, 10, marks[mark].color);
          }
          scene.pieces.push(piece);
        }
      }
    }
    const legendX = [12, 141, 269];
    marks.forEach(({symbol, key}, index) => {
      scene.pieces.push({id: 'legend_chip_' + index, type: 'mark_' + index, board: 'main',
        position: {x: legendX[index] + 10, y: 387}, scale: 0.76, text: symbol, actions: []});
      label('legend_' + index, t(key), legendX[index] + 24, 378, 14);
    });
    if (pageCount > 1) label('page', t('dordle_page', {n: page + 1, total: pageCount}), 12, 408, 14);

    if (active) {
      scene.controls.push({id: 'guess', kind: 'text', label: t('dordle_input'), value: draft});
      // The web text control delivers the changed draft on blur, including when Guess is clicked.
      button('guess_submit', t('submit'));
    }
    if (active && page > 0) button('guess_previous', t('guess_previous'));
    if (active && page + 1 < pageCount) button('guess_next', t('guess_next'));
    return {scene, local_state: {key, draft, page, invalid},
      ...(submit && !invalid ? {make_move: {guess: word}} : {})};
  },
};
