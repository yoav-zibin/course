const WIDTH = 360;
const PAGE_SIZE = 4;
const DIGITS = '0123456789';

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const over = state.status === 'over' || view.over;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const key = (state.move_count ?? view.guesses.length) + ':' + state.acting_for_player_index + ':' + view.your_seat;
    let draft = active && previous?.key === key ? previous.draft ?? '' : '';
    let page = previous?.key === key ? previous.page ?? 0 : 0;
    const pages = Math.max(1, Math.ceil(view.guesses.length / PAGE_SIZE));
    const tapped = event?.type === 'tap' ? event.id : '';
    if (tapped === 'guess_previous') page = Math.min(pages - 1, page + 1);
    if (tapped === 'guess_next') page = Math.max(0, page - 1);
    if (active && tapped === 'guess_erase') draft = draft.slice(0, -1);
    if (active && /^digit_[0-9]$/.test(tapped)) {
      const digit = tapped.slice(-1);
      if (draft.length < view.code_len && !draft.includes(digit)) draft += digit;
    }
    const ready = active && draft.length === view.code_len;

    const scene = {pieces: [], labels: [], targets: []};
    const t = (id, values = {}) => state.strings[id].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg]));
    const name = (seat, limit = 14) => {
      const chars = Array.from(state.players[seat]?.name ?? '');
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : chars.join('');
    };
    const label = (id, value, x, y, font_size, color = '#f0f6f8') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, text, x, y) =>
      scene.pieces.push({id, type, text, board: 'main', position: {x, y}, actions: []});
    const target = (id, aria_label, x, y, width, height) => scene.targets.push({
      id, aria_label, board: 'main', position: {x, y}, color: '#8ee6c300',
      hit_area: {x: -width / 2, y: -height / 2, width, height},
    });
    const press = (id, type, title, x, y, width, height, enabled = true) => {
      piece(id + '_face', enabled ? type : type + '_off', title, x, y);
      if (enabled) target(id, title, x, y, width, height);
    };

    let status;
    if (view.over) {
      status = view.draw ? t('draw') : t('won', {name: name(view.winner)});
    } else if (over) {
      const reason = state.end_reason;
      const resigned = reason === 'player_left' && state.local_play_mode === 'computer';
      status = t(resigned ? 'resigned' : reason === 'timed_out' ? 'timed_out' : 'match_ended');
    } else {
      status = active ? t('turn_now', {name: name(view.seat)}) : t('waiting', {name: name(view.seat)});
    }
    label('status', status, 14, 13, 18, '#baf0dc');
    if (over && view.secret) {
      label('solution', t('reveal', {code: view.secret.join('')}), 14, 39, 18);
    } else if (!over) {
      label('hint', t('distinct_hint'), 14, 39, 16);
    }
    if (active) {
      for (let i = 0; i < view.code_len; i++) {
        piece('draft_' + i, 'slot', draft[i] ?? '·', 35 + i * 48, 82);
      }
      label('remaining', t('turn_budget', {n: view.guesses_left}), 163, 72, 16);
      for (let i = 0; i < DIGITS.length; i++) {
        const digit = DIGITS[i];
        press('digit_' + digit, 'key', digit, 42 + i % 5 * 69, 133 + Math.floor(i / 5) * 50,
          60, 44, !ready && !draft.includes(digit));
      }
      press('guess_erase', 'edit', t('erase'), 88, 234, 149, 42, draft.length > 0);
      press('guess_submit', 'submit', t('submit'), WIDTH - 88, 234, 149, 42, ready);
    }

    const historyTop = active ? 271 : 77;
    label('guess_heading', t('guess_log'), 14, historyTop, 17);
    label('bull_heading', t('bulls'), 228, historyTop, 16, '#a4f3ce');
    label('cow_heading', t('cows'), 294, historyTop, 16, '#ffdb9a');
    const rows = view.guesses.slice().reverse().slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    if (!rows.length) {
      label('empty', t('no_guesses'), 14, historyTop + 31, 16, '#c4d5df');
      label('bull_hint', t('bull_hint'), 14, historyTop + 67, 15, '#a4f3ce');
      label('cow_hint', t('cow_hint'), 14, historyTop + 91, 15, '#ffdb9a');
    }
    rows.forEach((guess, index) => {
      const y = historyTop + 38 + 32 * index;
      piece('row_' + index, 'row', '', WIDTH / 2, y);
      label('player_' + index, name(guess.seat, 10), 15, y - 9, 14);
      label('code_' + index, guess.code.join(''), 163, y - 12, 19);
      label('bull_' + index, String(guess.bulls), 242, y - 11, 18, '#a4f3ce');
      label('cow_' + index, String(guess.cows), 309, y - 11, 18, '#ffdb9a');
    });
    if (pages > 1) {
      const y = historyTop + 166;
      const buttons = [['guess_next', 'guess_next', 82, page > 0],
        ['guess_previous', 'guess_previous', 278, page < pages - 1]];
      for (const [id, word, x, enabled] of buttons) {
        press(id, 'page', t(word), x, y, 144, 44, enabled);
      }
      label('page_number', (page + 1) + '/' + pages, 167, y - 10, 16);
    }
    return {scene, local_state: {key, draft, page},
      ...(ready && tapped === 'guess_submit' ? {make_move: {guess: draft}} : {})};
  },
};
