const PAGE_SIZE = 5;
const EXAMPLE = 'ABLE';

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = {...SOURCE_STRINGS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g,
      (_, name) => String(values[name]));
    const names = state.players.map(({name}) => {
      const letters = Array.from(name);
      return letters.length > 12 ? letters.slice(0, 11).join('') + '…' : name;
    });
    const over = v.over || state.status === 'over';
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === v.seat;
    const key = (state.move_count ?? v.guesses.length) + ':' + v.seat;
    const old = previous?.key === key && active ? previous : {};
    let draft = old.draft ?? '';
    let page = old.page ?? 0;
    let tried = old.tried ?? false;
    const pages = Math.max(1, Math.ceil(v.guesses.length / PAGE_SIZE));
    const tap = active && event?.type === 'tap' ? event.id : null;

    if (active && event?.type === 'change' && event.id === 'guess' && typeof event.value === 'string') {
      draft = event.value.trim().toUpperCase();
      tried = true;
    }
    if (tap === 'guess_example' && !v.guesses.length && !draft) draft = EXAMPLE;
    if (tap === 'guess_previous') page = Math.min(pages - 1, page + 1);
    if (tap === 'guess_next') page = Math.max(0, page - 1);
    if (tap === 'guess_submit') tried = true;

    const valid = GUESS_WORDS.has(draft);
    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const ink = '#eff7f2', muted = '#c0d4df', exact = '#b8efc9', misplaced = '#ffda95';
    const label = (id, text, x, y, font_size = 20, color = ink) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, label) => scene.controls.push({id, kind: 'button', label});

    const status = v.over ? v.draw ? t('draw') : t('won', {name: names[v.winner]}) :
      over ? t('ended') : active ? t('your_turn') : t('waiting', {name: names[v.seat]});
    label('status', status, 20, 15, status.length > 32 ? 21 : 25);
    if (v.over && v.secret) {
      const code = v.secret.map(value => String.fromCharCode(65 + value)).join('');
      label('reveal', t('reveal', {code}), 20, 52, 22, misplaced);
    } else if (!over && v.your_seat >= 0) {
      label('left', t('round_left', {n: v.guesses_left}), 20, 53, 20, muted);
    }
    if (active) {
      const instruction = !tried || valid ? 'entry_hint' :
        /^[A-Z]{4}$/.test(draft) ? 'word_error' : 'length_error';
      label('entry_hint', t(instruction), 20, 87, 19, tried && !valid ? misplaced : ink);
      // The host commits text on blur or Enter, so the button stays available
      // while the player is editing. Only a listed word can emit a move.
      scene.controls.push({id: 'guess', kind: 'text', label: t('field'), value: draft});
      button('guess_submit', t('submit'));
      if (!v.guesses.length && !draft) button('guess_example', t('example', {word: EXAMPLE}));
    }

    label('bull_legend', t('bull_legend'), 20, 120, 19, exact);
    label('cow_legend', t('cow_legend'), 20, 147, 19, misplaced);
    label('player_header', t('player_header'), 20, 182, 19, muted);
    label('guess_header', t('guess_header'), 174, 182, 19, muted);
    label('bull_header', t('bull_header'), 270, 182, 19, exact);
    label('cow_header', t('cow_header'), 359, 182, 19, misplaced);

    if (!v.guesses.length) label('empty', t('empty'), 20, 224, 21, muted);
    const latest = v.guesses.length - 1 - page * PAGE_SIZE;
    for (let row = 0; row < PAGE_SIZE && latest - row >= 0; row++) {
      const guess = v.guesses[latest - row];
      const name = names[guess.seat];
      const code = guess.code.map(value => String.fromCharCode(65 + value)).join('');
      const y = 220 + row * 34;
      label('player_' + row, name, 20, y + 2, Math.min(19, 145 / Math.max(1, name.length)));
      label('code_' + row, code, 174, y, 23);
      label('bulls_' + row, String(guess.bulls), 270, y, 23, exact);
      label('cows_' + row, String(guess.cows), 359, y, 23, misplaced);
    }
    if (pages > 1 && active) {
      label('page', t('page', {page: page + 1, total: pages}), 20, 396, 18, muted);
      if (page + 1 < pages) button('guess_previous', t('guess_previous'));
      if (page > 0) button('guess_next', t('guess_next'));
    }
    const result = {scene, local_state: {key, draft, page, tried}};
    if (tap === 'guess_submit' && valid) result.make_move = {guess: draft};
    return result;
  },
};
