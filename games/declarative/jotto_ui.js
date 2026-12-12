const HISTORY_SIZE = 4;
const WORD_PAGE_SIZE = 6;

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...STRINGS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g,
      (token, arg) => String(values[arg] ?? token));
    const name = seat => {
      const letters = Array.from(state.players[seat]?.name || String(seat + 1));
      return letters.length > 16 ? letters.slice(0, 15).join('') + '…' : letters.join('');
    };
    const setting = view.phase === 'set';
    const field = setting ? 'secret' : 'guess';
    const over = state.status === 'over' || view.over;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const key = [state.move_count, view.guesses.length, view.seat, field, active, view.your_seat, over].join(':');
    const old = previous?.key === key ? previous : {};
    let draft = old.draft ?? '';
    let browsing = old.browsing ?? false;
    let filter = old.filter ?? '';
    let wordPage = old.wordPage ?? 0;
    let historyPage = old.historyPage ?? 0;

    const matching = prefix => WORD_LIST.filter(word => word.startsWith(prefix));
    if (active && event?.type === 'change' && event.id === field && typeof event.value === 'string') {
      draft = event.value.trim().toUpperCase().slice(0, 40);
      wordPage = 0;
      filter = /^[A-Z]{1,4}$/.test(draft) && matching(draft).length ? draft : '';
    }
    if (event?.type === 'tap') {
      if (event.id === 'history_older') historyPage += 1;
      if (event.id === 'history_newer') historyPage -= 1;
      if (active && event.id === 'browse') browsing = !browsing;
      if (active && browsing) {
        if (event.id === 'words_earlier') wordPage -= 1;
        if (event.id === 'words_later') wordPage += 1;
        if (event.id === 'words_all') {
          filter = '';
          wordPage = 0;
        }
      }
    }
    const words = matching(filter);
    wordPage = Math.max(0, Math.min(wordPage, Math.ceil(words.length / WORD_PAGE_SIZE) - 1));
    const choices = words.slice(wordPage * WORD_PAGE_SIZE, (wordPage + 1) * WORD_PAGE_SIZE);
    if (active && browsing && event?.type === 'tap' && event.id.startsWith('word_')) {
      const word = event.id.slice(5);
      if (choices.includes(word)) {
        draft = word;
        browsing = false;
      }
    }
    const valid = WORD_LIST.includes(draft);
    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const label = (id, text, x, y, size = 19, color = '#eff7f2', width = 378) => {
      const length = Array.from(text).length;
      const font_size = Math.min(size, Math.round(width / Math.max(1, length) * 1.63));
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const button = (id, label, disabled = false) => scene.controls.push({id, label, kind: 'button', disabled});
    const title = over ? view.draw ? t('draw') : view.winner == null ? t('finished') :
      t('won', {name: name(view.winner)}) :
      active ? t(setting ? 'your_setup' : 'your_guess') :
        t(setting ? 'setup_wait' : 'guess_wait', {name: name(view.seat)});
    label('status', title, 16, 12, 25, '#fff0d0');

    if (over && view.secrets) {
      view.secrets.forEach((word, seat) => {
        if (word) label('reveal_' + seat, t('reveal_word', {name: name(seat), word}), 16, 46 + 24 * seat, 19, '#f3cd83');
      });
    } else if (!over && setting) {
      label('setup_hint', t('word_hint'), 16, 46, 18, '#b1dfd3');
      if (!active) label('setup_progress', t(view.your_secret ? 'word_locked' : 'setup_private'), 16, 72, 17);
    } else if (!over) {
      if (view.your_seat >= 0) {
        label('remaining', t('guesses_left', {n: view.guesses_left}), 16, 46, 19, '#b1dfd3');
      }
      if (active && view.your_secret) {
        label('own_word', t('your_secret', {word: view.your_secret}), 16, 72, 18, '#f3cd83');
      }
    }

    const guesses = view.guesses;
    const historyPages = Math.max(1, Math.ceil(guesses.length / HISTORY_SIZE));
    historyPage = Math.max(0, Math.min(historyPage, historyPages - 1));
    if (guesses.length) {
      label('guess_heading', t('guess_column'), 16, 110, 17, '#b1dfd3', 182);
      label('score_heading', t('shared_column'), 232, 110, 17, '#b1dfd3', 161);
      const end = guesses.length - historyPage * HISTORY_SIZE;
      for (let index = end - 1; index >= Math.max(0, end - HISTORY_SIZE); index--) {
        const guess = guesses[index];
        const y = 139 + (end - 1 - index) * 30;
        const color = index === guesses.length - 1 ? '#fff0d0' : '#eff7f2';
        label('word_' + index, guess.word, 16, y, 22, color, 93);
        label('player_' + index, name(guess.seat), 115, y + 3, 17, color, 110);
        scene.pieces.push({id: 'score_' + index, type: 'clue', board: 'main',
          position: {x: 269, y: y + 12}, actions: [], text: String(guess.score) + ' / 5',
          aria_label: t('shared_column') + ' ' + guess.score + ' / 5'});
      }
      if (!over && guesses[guesses.length - 1].score === 5 && !historyPage) {
        label('anagram', t('same_letters'), 16, 264, 17, '#f3cd83');
      }
    } else {
      label('no_guesses', t('clue_hint'), 16, 110, 18, '#b1dfd3');
    }

    if (active) {
      scene.controls.push({id: field, kind: 'text', label: t('word_input'), value: draft});
      button('guess_submit', t(setting ? 'set_submit' : 'submit'), !valid);
      if (draft && !valid) {
        const hint = /^[A-Z]{1,4}$/.test(draft) ? 'word_hint' : 'word_rejected';
        label('draft_hint', t(hint), 16, 291, 17, '#f3cd83');
      }
      button('browse', t(browsing ? 'close_words' : 'browse_words'));
      if (browsing) {
        choices.forEach(word => button('word_' + word, word));
        if (filter) button('words_all', t('all_words'));
        if (wordPage > 0) button('words_earlier', t('earlier_words'));
        if (wordPage + 1 < Math.ceil(words.length / WORD_PAGE_SIZE)) button('words_later', t('later_words'));
      }
    }
    if (historyPage + 1 < historyPages) scene.controls.push({
      id: 'history_older', kind: 'button', label: t('guess_previous'), local_only: true,
    });
    if (historyPage > 0) scene.controls.push({
      id: 'history_newer', kind: 'button', label: t('guess_next'), local_only: true,
    });
    const submitted = active && valid && event?.type === 'tap' && event.id === 'guess_submit';
    return {scene, local_state: {key, draft, browsing, filter, wordPage, historyPage},
      ...(submitted ? {make_move: {[field]: draft}} : {})};
  },
};
