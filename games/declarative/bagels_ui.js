const DIGITS = '0123456789';
const PAGE_SIZE = 4;

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg]));
    const names = state.players.map(player => Array.from(player.name).slice(0, 12).join(''));
    const over = state.status === 'over' || view.over;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const key = (state.move_count ?? view.guesses.length) + ':' + view.seat;
    const old = previous?.key === key ? previous : {};
    let draft = active ? old.draft ?? '' : '';
    let page = old.page ?? 0;
    const lastPage = Math.max(0, Math.ceil(view.guesses.length / PAGE_SIZE) - 1);
    const tapped = event?.type === 'tap' ? event.id : '';
    if (tapped === 'guess_previous') page = Math.min(lastPage, page + 1);
    if (tapped === 'guess_next') page = Math.max(0, page - 1);
    if (active && tapped === 'guess_remove') draft = draft.slice(0, -1);
    if (active && /^digit_[0-9]$/.test(tapped) && draft.length < view.code_len) {
      const digit = tapped.slice(-1);
      if (!draft.includes(digit)) draft += digit;
    }

    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const label = (id, text, x, y, font_size = 18, color = '#ecf6f3') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, label, disabled = false) => scene.controls.push({id, kind: 'button', label, disabled});
    const codeText = code => code.map(digit => DIGITS[digit]).join('');
    const prompt = over ? (view.draw || view.winner == null ? t('draw') :
      t('won', {name: names[view.winner]})) : active ? t('your_turn') : t('waiting', {name: names[view.seat]});
    label('status', prompt, 16, 14, 22, '#f8d391');
    if (over && view.secret) {
      label('reveal', t('reveal', {code: codeText(view.secret)}), 16, 44, 20);
    } else if (view.your_seat >= 0) {
      label('left', t('round_left', {n: view.guesses_left}), 16, 44);
    }

    label('fermi', t('fermi'), 16, 77, 17, '#b9e5d7');
    label('pico', t('pico'), 16, 99, 17, '#b9e5d7');
    label('bagels', t('bagels'), 16, 121, 17, '#b9e5d7');
    if (!view.guesses.length) label('empty', t('empty'), 20, 162);
    const end = view.guesses.length - page * PAGE_SIZE;
    for (let index = end - 1; index >= Math.max(0, end - PAGE_SIZE); index--) {
      const guess = view.guesses[index];
      const y = 162 + 30 * (end - 1 - index);
      const color = index === view.guesses.length - 1 ? '#f8d391' : '#ecf6f3';
      label('number_' + index, String(index + 1), 20, y + 2, 15, '#b9e5d7');
      guess.code.forEach((digit, slot) => {
        scene.pieces.push({id: 'code_' + index + '_' + slot, type: 'digit', board: 'main',
          position: {x: 60 + 22 * slot, y: y + 10}, text: DIGITS[digit], actions: []});
      });
      label('clue_' + index, guess.bulls || guess.cows ?
        t('guess_pico', {exact: guess.bulls, partial: guess.cows}) : t('no_match'), 124, y + 1, 18, color);
      label('player_' + index, Array.from(names[guess.seat]).slice(0, 8).join(''), 286, y + 2, 16);
    }

    if (active) {
      label('draft', t('draft', {code: draft.padEnd(view.code_len, '·').split('').join(' ')}), 16, 286, 22, '#f8d391');
      for (const digit of DIGITS) {
        button('digit_' + digit, digit, draft.length === view.code_len || draft.includes(digit));
      }
      button('guess_remove', t('guess_remove'), draft.length === 0);
      button('guess_submit', t('submit'), draft.length !== view.code_len);
    }
    if (page < lastPage) button('guess_previous', t('guess_previous'));
    if (page > 0) button('guess_next', t('guess_next'));
    const submitted = active && draft.length === view.code_len && tapped === 'guess_submit';
    return {scene, local_state: {key, draft, page}, ...(submitted ? {make_move: {guess: draft}} : {})};
  },
};
