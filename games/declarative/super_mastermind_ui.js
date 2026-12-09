const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g,
      (token, arg) => String(values[arg] ?? token));
    const name = seat => {
      const chars = Array.from(state.players[seat]?.name ?? '');
      return chars.length > 15 ? chars.slice(0, 14).join('') + '…' : chars.join('');
    };
    const over = state.status === 'over' || v.over;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === v.seat;
    const key = state.move_count + ':' + v.seat;
    const old = previous?.key === key ? previous : {};
    let draft = active ? old.draft ?? [] : [];
    const rowsPerPage = 4;
    const lastPage = Math.max(0, Math.ceil(v.guesses.length / rowsPerPage) - 1);
    let page = Math.min(old.page ?? 0, lastPage);
    if (event?.type === 'tap') {
      if (event.id === 'guess_previous') page = Math.min(lastPage, page + 1);
      if (event.id === 'guess_next') page = Math.max(0, page - 1);
      if (active && event.id === 'guess_erase') draft = draft.slice(0, -1);
      if (active && /^guess_peg_[0-7]$/.test(event.id) && draft.length < v.pegs) {
        draft = [...draft, Number(event.id.slice(-1))];
      }
    }

    const scene = {pieces: [], targets: [], labels: [], controls: [], paths: []};
    const label = (id, text, x, y, font_size = 16, color = '#eff7f2') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const peg = (id, x, y, color, {pick = false, opacity = 1} = {}) => {
      const position = {x, y};
      const aria_label = color === undefined ? undefined : t('guess_color', {n: color + 1});
      scene.pieces.push({
        id, board: 'main', position, opacity, actions: [],
        type: color === undefined ? 'mark_0' : (pick ? 'pick_' : 'peg_') + color,
        text: color === undefined ? '·' : String(color + 1),
        ...(aria_label ? {aria_label} : {}),
      });
      if (pick && draft.length < v.pegs) {
        scene.targets.push({
          id: 'guess_peg_' + color, board: 'main', position, aria_label, color: '#f1cc81',
          hit_area: {x: -24, y: -24, width: 48, height: 48},
        });
      }
    };
    const button = (id, key, disabled = false) =>
      scene.controls.push({id, kind: 'button', label: t(key), disabled});
    label('title', t('title'), 18, 10, 24, '#fff0d0');
    let status;
    if (v.over && v.winner != null) status = t('won', {name: name(v.winner)});
    else if (v.over && state.players.length === 1) status = t('guess_solo_loss');
    else if (v.over && v.draw) status = t('draw');
    else if (over) status = t('guess_ended');
    else if (active) status = t('your_turn');
    else status = t('waiting', {name: name(v.seat)});
    label('status', status, 18, 42, Array.from(status).length > 33 ? 15 : 17, '#b1dfd3');

    if (active) {
      label('left', t('round_left', {n: v.max_rounds - v.guesses.filter(g => g.seat === v.seat).length}), 18, 67);
      for (let i = 0; i < v.pegs; i++) peg('draft_' + i, 37 + 40 * i, 111, draft[i]);
      for (let i = 0; i < v.colors; i++) {
        peg('palette_' + i, 42 + 78 * (i % 4), 164 + 52 * Math.floor(i / 4), i,
          {pick: true, opacity: draft.length === v.pegs ? 0.48 : 1});
      }
      button('guess_submit', 'guess_send', draft.length !== v.pegs);
      button('guess_erase', 'guess_remove', draft.length === 0);
    } else if (over && v.secret) {
      label('reveal', t('guess_solution'), 18, 69, 16, '#f3cd83');
      v.secret.forEach((color, i) => peg('reveal_peg_' + i, 37 + 40 * i, 110, color));
    }

    const historyY = active ? 251 : over && v.secret ? 144 : 72;
    const end = v.guesses.length - rowsPerPage * page;
    const start = Math.max(0, end - rowsPerPage);
    if (!end) {
      label('empty', t('guess_empty'), 18, historyY, 16, '#b1dfd3');
    }
    v.guesses.slice(start, end).forEach((guess, row) => {
      const index = start + row;
      const y = historyY + 49 * row;
      const author = state.players.length === 1 ? '' : ' · ' + name(guess.seat);
      label('player_' + index, '#' + (index + 1) + author, 18, y, 13, '#b1dfd3');
      guess.code.forEach((color, i) => peg('history_' + index + '_' + i, 30 + 32 * i, y + 28, color));
      label('exact_' + index, t('guess_exact', {exact: guess.black}), 176, y + 10, 14);
      label('color_only_' + index, t('guess_color_only', {partial: guess.white}), 176, y + 28, 14);
    });
    if (page < lastPage) button('guess_previous', 'guess_previous');
    if (page > 0) button('guess_next', 'guess_next');

    const submitted = active && draft.length === v.pegs && event?.type === 'tap' && event.id === 'guess_submit';
    return {scene, local_state: {key, draft, page}, ...(submitted ? {make_move: {guess: draft}} : {})};
  },
};
