const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => (strings[key] ?? key).replace(/\{(\w+)\}/g,
      (token, name) => String(values[name] ?? token));
    const names = state.players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const setting = view.phase === 'setup';
    const solved = view.phase === 'over';
    const ended = solved || state.status === 'over';
    const active = !ended && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.active && view.seat === view.active;
    const key = [state.move_count, view.phase, view.active, view.seat, state.replay?.index].join(':');
    const old = previous?.key === key ? previous : {};
    const [left, right] = view.logs.map(log => log.length / 6);
    const rowCount = left + right;
    // A notebook with one extra entry belongs to the opening guesser.
    const firstSeat = left === right ? view.first : Number(right > left);
    const lastPage = Math.max(0, Math.ceil(rowCount / 4) - 1);
    let page = active ? old.page ?? lastPage : lastPage;
    let draft = active ? old.draft ?? '' : '';

    if (active && event?.type === 'tap') {
      if (/^digit_[0-9]$/.test(event.id)) {
        const digit = event.id.slice(-1);
        if (draft.length < 4 && !draft.includes(digit)) draft += digit;
      }
      if (event.id === 'erase') draft = draft.slice(0, -1);
      if (event.id === 'clear') draft = '';
      if (event.id === 'suggested' && view.recommended) draft = view.recommended.code;
      if (event.id === 'guess_previous') page = Math.max(0, page - 1);
      if (event.id === 'guess_next') page = Math.min(lastPage, page + 1);
    }

    const scene = {pieces: [], labels: [], controls: []};
    const ink = '#233f40';
    const accent = '#285a55';
    const label = (id, text, x, y, font_size, color = ink) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, actionable = false, aria_label = text) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, ...(aria_label ? {aria_label} : {}),
        actions: actionable ? ['tap'] : []});
    const button = (id, text, disabled = false) =>
      scene.controls.push({id, kind: 'button', label: text, disabled});
    const status = solved ? t('winner', {name: names[view.winner]}) :
      ended ? t('match_ended') :
      state.replay ? t('replay', state.replay) :
      active ? t('your_turn', {name: names[view.active]}) :
      t('waiting', {name: names[view.active]});
    label('status', status, 15, 10, 20, accent);

    if (solved) {
      for (const seat of [0, 1]) {
        label('reveal_' + seat, t('reveal', {name: names[seat], code: view.revealed[seat]}),
          15, 38 + 24 * seat, 17);
      }
    } else if (setting && !ended) {
      label('phase', active ? t('setup') : t('sealing'), 15, 39, 17);
      label('setup_count', t('setup_count', {count: view.chosen.filter(Boolean).length}), 15, 65, 16);
    } else if (!ended) {
      label('phase', t('guess'), 15, 39, 17);
    }
    if (!setting) {
      label('bull_legend', t('bull_legend'), 15, 87, 16, accent);
      label('cow_legend', t('cow_legend'), 15, 110, 16, accent);
      piece('ledger', 'ledger', 200, 188, '', false, t('target'));
      label('code_heading', t('code'), 166, 140, 16);
      label('bulls_heading', t('bulls'), 240, 140, 16);
      label('cows_heading', t('cows'), 324, 140, 16);
      if (!rowCount) label('empty', t('no_guesses'), 15, 169, 16);
      const firstRow = page * 4;
      for (let i = firstRow; i < Math.min(rowCount, firstRow + 4); i++) {
        const seat = i % 2 === 0 ? firstSeat : 1 - firstSeat;
        const offset = Math.floor(i / 2) * 6;
        const entry = view.logs[seat].slice(offset, offset + 6);
        const y = 166 + (i - firstRow) * 23;
        const color = i === rowCount - 1 ? '#136657' : ink;
        label('player_' + i, names[seat], 15, y, 15, color);
        label('code_' + i, entry.slice(0, 4), 166, y, 18, color);
        label('bulls_' + i, entry[4], 258, y, 18, color);
        label('cows_' + i, entry[5], 338, y, 18, color);
      }
    }

    if (active) {
      const draftY = setting ? 133 : 267;
      if (setting) label('privacy', t('keep_private'), 15, 90, 15, accent);
      label('entry_hint', t(setting ? 'setup_digits' : 'guess_digits'), 15, draftY - 22, 15, accent);
      for (let i = 0; i < 4; i++) {
        piece('slot_' + i, 'slot', 113 + 58 * i, draftY + 22, '', false, '');
        label('draft_' + i, draft[i] ?? '·', 106 + 58 * i, draftY + 9, 24);
      }
      for (let i = 0; i < 10; i++) {
        const digit = String(i);
        const enabled = draft.length < 4 && !draft.includes(digit);
        piece('digit_' + digit, enabled ? 'key' : 'key_disabled',
          40 + (i % 5) * 80, draftY + 75 + Math.floor(i / 5) * 58, digit, enabled);
      }
      button('guess_submit', setting ? t('seal') : t('guess_send'), draft.length !== 4);
      button('erase', t('backspace'), !draft.length);
      button('clear', t('clear'), !draft.length);
      if (view.recommended && !setting) button('suggested', t('use_suggestion'));
      if (page > 0) button('guess_previous', t('guess_previous'));
      if (page < lastPage) button('guess_next', t('guess_next'));
    }

    const submit = active && draft.length === 4 && event?.type === 'tap' && event.id === 'guess_submit';
    return {scene, local_state: {key, draft, page},
      ...(submit ? {make_move: {type: setting ? 'secret' : 'guess', code: draft}} : {})};
  },
};
