const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const t = (key, values = {}) => (state.strings?.[key] ?? SOURCE_STRINGS[key]).replace(/\{(\w+)\}/g,
      (token, arg) => String(values[arg] ?? token));
    const names = state.players.map(({name}) => {
      const chars = Array.from(name);
      return chars.length > 14 ? chars.slice(0, 13).join('') + '…' : name;
    });
    const over = state.status === 'over' || view.over;
    const ongoing = state.status === 'ongoing' && !over;
    const active = ongoing && !state.replay && state.acting_for_player_index === view.seat;
    const key = (state.move_count ?? view.guesses.length) + ':' + view.seat;
    const old = previous?.key === key ? previous : null;
    let draft = active ? old?.draft ?? [] : [];

    const pageSize = 4;
    const lastPage = Math.max(0, Math.ceil(view.guesses.length / pageSize) - 1);
    let page = old?.page ?? 0;
    const tap = event?.type === 'tap' ? event.id : '';
    if (active && tap === 'guess_previous') page = Math.min(lastPage, page + 1);
    if (active && tap === 'guess_next') page = Math.max(0, page - 1);
    if (active && tap === 'guess_erase') draft = draft.slice(0, -1);
    if (active && draft.length < view.pegs && /^guess_peg_[0-5]$/.test(tap)) {
      draft = [...draft, Number(tap.slice(-1))];
    }

    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#eaf2fa') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, aria_label) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, aria_label, actions: []});
    const peg = (id, color, x, y, type = 'peg_') => piece(id, type + color, x, y,
      String(color + 1), t('guess_color', {n: color + 1}));
    const target = (id, text, x, y, width) => scene.targets.push({
      id, board: 'main', position: {x, y}, aria_label: text, color: '#ffcf7600',
      hit_area: {x: -width / 2, y: -23, width, height: 46},
    });
    const button = (id, text, x, enabled) => {
      piece(id + '_face', enabled ? 'button' : 'button_disabled', x, 118, text);
      if (enabled) target(id, text, x, 118, 76);
    };
    const pager = (id) => scene.controls.push({id, kind: 'button', label: t(id)});

    if (view.over) {
      label('status', view.draw ? t('guess_draw') : t('won', {name: names[view.winner]}),
        16, 14, 19, '#ffcf76');
      if (view.secret) {
        label('solution', t('guess_solution'), 16, 63, 17);
        view.secret.forEach((color, i) => peg('solution_' + i, color, 36 + 42 * i, 116, 'pick_'));
      }
    } else if (ongoing) {
      const left = view.max_rounds - view.guesses.filter(guess => guess.seat === view.seat).length;
      label('status', t('guess_turn', {name: names[view.seat]}), 16, 14, 19, '#ffcf76');
      label('remaining', t('guess_remaining', {n: left}), 16, 43, 16);
      if (active) {
        label('hint', t('guess_hint'), 16, 68, 15);
        for (let i = 0; i < view.pegs; i++) {
          const x = 33 + 37 * i;
          if (i < draft.length) peg('draft_' + i, draft[i], x, 118);
          else piece('draft_' + i, 'slot', x, 118, '·');
        }
        button('guess_erase', t('guess_undo'), 218, draft.length > 0);
        button('guess_submit', t('guess_send'), 305, draft.length === view.pegs);
        for (let color = 0; color < view.colors; color++) {
          const x = 36 + 57 * color;
          peg('palette_' + color, color, x, 174, 'pick_');
          if (draft.length < view.pegs) {
            target('guess_peg_' + color, t('guess_color', {n: color + 1}), x, 174, 46);
          }
        }
      }
    }

    label('history', t('guess_history'), 16, 225, 17, '#ffcf76');
    label('exact_heading', t('guess_exact'), 185, 227, 15);
    label('misplaced_heading', t('guess_misplaced'), 263, 227, 15);
    if (!view.guesses.length) label('empty', t('guess_empty'), 16, 263, 16);
    const end = view.guesses.length - page * pageSize;
    for (let index = end - 1; index >= Math.max(0, end - pageSize); index--) {
      const guess = view.guesses[index];
      const y = 284 + 47 * (end - 1 - index);
      label('player_' + index, '#' + (index + 1) + '  ' + names[guess.seat], 16, y - 31, 14, '#b6cce0');
      guess.code.forEach((color, i) => peg('history_' + index + '_' + i, color, 33 + 37 * i, y));
      label('exact_' + index, String(guess.black), 213, y - 12, 19);
      label('misplaced_' + index, String(guess.white), 294, y - 12, 19);
    }
    if (active && page < lastPage) pager('guess_previous');
    if (active && page > 0) pager('guess_next');

    const submitted = active && tap === 'guess_submit' && draft.length === view.pegs;
    return {scene, local_state: {key, draft, page}, ...(submitted ? {make_move: {guess: draft}} : {})};
  },
};
