const PAGE_SIZE = 5;

function shortName(name) {
  const characters = Array.from(name);
  return characters.length > 16 ? characters.slice(0, 15).join('') + '…' : name;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
    const names = state.players.map(player => player.name);
    const winner = view.winners[0];
    const over = winner != null || state.status === 'over';
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const key = (state.move_count ?? 0) + ':' + view.seat;
    const sameTurn = active && previous?.key === key;
    let draft = sameTurn ? previous.draft : '';
    let page = sameTurn ? previous.page : 0;
    if (active && event?.type === 'change' && event.id === 'word') {
      draft = typeof event.value === 'string' ? Array.from(event.value).slice(0, 32).join('') : '';
      page = 0;
    }
    if (active && event?.type === 'tap' && event.id === 'clear_filter') {
      draft = '';
      page = 0;
    }

    const scene = {labels: [], controls: []};
    const commands = new Map();
    const label = (id, text, x, y, font_size, color = '#fbefdc') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, text, move) => {
      scene.controls.push({id, label: text, kind: 'button'});
      if (move) commands.set(id, move);
    };

    const status = over ? (winner == null ? t('round_ended') : t('board_wins', {name: shortName(names[winner])})) :
      state.replay ? t('replay') : active ? t('board_turn') : t('board_wait', {name: shortName(names[view.seat])});
    label('status', status, 20, 13, 25, '#b2e2d0');

    const lastPlace = view.used[view.used.length - 1];
    const lastSeat = state.last_move_player_index;
    if (lastPlace) {
      label('last_place', t('last_place', {place: lastPlace}), 20, 56, 22);
    }
    if (!over) {
      label('prompt', lastPlace ? t('word_starts', {letter: view.letter.toUpperCase()}) : t('opening'),
        20, lastPlace ? 84 : 56, 23, '#f0cf92');
    }
    if (lastSeat != null && names[lastSeat] && !view.alive.includes(lastSeat)) {
      label('elimination', t('eliminated_player', {name: shortName(names[lastSeat])}), 20, 114, 18, '#ffc8b9');
    }

    const options = view.options;
    if (active && options.length) {
      const filter = draft.normalize('NFC').trim().toLowerCase();
      const shown = options.filter(option => option.toLowerCase().startsWith(filter));
      const exact = shown.find(option => option.toLowerCase() === filter);
      const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
      if (event?.type === 'tap' && event.id === 'word_prev') page = Math.max(0, page - 1);
      if (event?.type === 'tap' && event.id === 'word_next') page = Math.min(pages - 1, page + 1);

      label('choices', shown.length ? t(filter ? 'places_available' : 'place_count', {count: shown.length}) : t('no_matches'),
        20, 143, 20, '#b2e2d0');
      scene.controls.push({id: 'word', kind: 'text', label: t('filter_places'), value: draft});
      if (draft) button('clear_filter', t('clear_filter'));
      if (exact) button('word_submit', t('play_place'), {word: exact});
      for (const [index, word] of shown.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).entries()) {
        button('suggestion_' + index, word, {word});
      }
      if (page > 0) button('word_prev', t('previous_places'));
      if (page + 1 < pages) button('word_next', t('more_places'));
    } else if (active) {
      label('choices', t('no_places'), 20, 143, 20, '#ffc8b9');
    }
    if (active) button('word_pass', t('pass_out'), {pass: true});

    const earlier = view.used.slice(-5, -1);
    if (earlier.length) {
      label('earlier_places', t('word_recent') + ' · ' + earlier.join(' → '), 20, 175, 15, '#bdcbd0');
    }

    const playerStatus = (seat) => {
      if (!view.alive.includes(seat)) return 'out';
      if (winner === seat) return 'won';
      return !over && view.seat === seat ? 'next' : 'in';
    };
    names.forEach((name, seat) => {
      const player = playerStatus(seat);
      const color = {out: '#bdcbd0', won: '#f0cf92', next: '#b2e2d0', in: '#fbefdc'}[player];
      const x = 20 + (seat % 2) * 229;
      const y = 212 + Math.floor(seat / 2) * 38;
      label('seat_' + seat, shortName(name), x, y, 20, color);
      label('seat_status_' + seat, t('seat_' + player), x, y + 20, 13, color);
    });

    const move = active && event?.type === 'tap' ? commands.get(event.id) : null;
    return {scene, local_state: {key, draft, page}, ...(move ? {make_move: move} : {})};
  },
};
