const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const categories = BOARD.mode === 'categories';
    const inputId = categories ? 'text' : 'word';
    const original = state.view;
    const view = categories ? {...original, used: original.data.used, over: original.done} : original;
    const s = {...WORDS, ...state.strings};
    const t = (key, args = {}) => s[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    const names = state.players.map(player => Array.from(player.name).slice(0, 15).join(''));
    const over = view.over || state.status === 'over' || (view.winners && view.winners.length > 0);
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const key = (state.move_count ?? 0) + ':' + view.seat;
    let draft = active && previous?.key === key ? previous.draft : '';
    let group = active && previous?.key === key ? previous.group : 0;
    if (active && event?.type === 'change' && event.id === inputId && typeof event.value === 'string') {
      draft = Array.from(event.value.trim()).slice(0, 60).join('');
      group = 0;
    }
    const scene = {labels: [], targets: [], controls: [], pieces: []};
    const commands = new Map();
    const label = (id, text, x, y, font_size, color = '#fbefdc') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      if (move) commands.set(id, move);
    };
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    const winner = view.winner ?? (view.winners?.length === 1 ? view.winners[0] : null);
    label('title', t('title'), 24, 18, 29);
    label('status', over ? winner != null && winner >= 0 ? t('board_wins', {name: names[winner]}) :
      t('board_draw') : active ? t('board_turn') : t('board_wait', {name: names[view.seat]}),
      24, 55, 19, '#b2e2d0');
    if (categories) label('category_prompt', t('category', {letter: view.data.letter.toUpperCase()}), 26, 108, 23, '#efd19a');
    if (view.topic) label('subject', t('word_topic', {topic: view.topic}), 26, 103, 19, '#efd19a');
    if (view.letter) label('initial', t('word_starts', {letter: view.letter}), 26, 130, 19);
    const glyphs = Array.from(view.letters || view.word || '');
    glyphs.forEach((letter, i) => piece('letter_' + i, 'letter', 47 + i * 65, 161, letter));
    if (BOARD.mode === 'ladder') label('target', t('word_goal', {word: 'WARM'}), 25, 103, 19, '#efd19a');
    if (Array.isArray(view.scores)) view.scores.forEach((score, seat) =>
      label('score_' + seat, names[seat] + ' · ' + score, 25 + seat % 2 * 290, 209 + Math.floor(seat / 2) * 24, 16));
    if (Array.isArray(view.alive)) {
      view.alive.forEach((seat, i) => label('seat_' + i, names[seat], 25 + i % 3 * 195,
        179 + Math.floor(i / 3) * 24, 16, '#b2e2d0'));
    }
    const recent = (view.claims || view.used || []).slice(-5);
    if (recent.length) {
      label('recent', t('word_recent'), 25, 280, 19, '#efd19a');
      recent.forEach((item, i) => label('recent_' + i, typeof item === 'string' ? item :
        t('claim_line', {name: names[item.seat], word: item.word, points: item.points}),
        29, 310 + 23 * i, 17));
    }
    if (categories) {
      label('vocabulary_heading', t('vocabulary'), 25, 428, 17, '#efd19a');
      const used = view.data.used;
      BOARD.vocabulary.forEach((word, i) =>
        label('vocabulary_' + i, word, 26 + (i % 4) * 146, 460 + Math.floor(i / 4) * 25, 16,
          used.includes(word) ? '#92a3a7' : '#fbefdc'));
    }
    if (active) {
      const normalize = value => value.normalize('NFC').toLowerCase();
      const options = view.options || [];
      const shown = draft ? options.filter(option => normalize(option).startsWith(normalize(draft))) : options;
      const entered = options.find(option => normalize(option) === normalize(draft));
      const count = Math.max(1, Math.ceil(shown.length / 8));
      if (event?.type === 'tap' && event.id === 'word_prev') group = Math.max(0, group - 1);
      if (event?.type === 'tap' && event.id === 'word_next') group = Math.min(count - 1, group + 1);
      scene.controls.push({id: inputId, kind: 'text', label: t('word_input'), value: draft});
      if (categories && draft) button('word_submit', t('submit'), {a: 'word', text: draft});
      else if (entered || (BOARD.mode === 'anagrams' && draft)) {
        button('word_submit', t('word_submit'), {word: entered ?? draft.toUpperCase()});
      }
      for (const [i, word] of shown.slice(group * 8, (group + 1) * 8).entries()) {
        button('suggestion_' + i, word, {word});
      }
      if (group > 0) button('word_prev', t('word_prev'));
      if (group + 1 < count) button('word_next', t('word_next'));
      if (categories) button('word_concede', t('concede'), {a: 'concede'});
      else if (BOARD.mode !== 'ladder') button('word_pass', t('word_pass'), {pass: true});
    }
    const move = active && event?.type === 'tap' ? commands.get(event.id) : null;
    return {scene, local_state: {key, draft, group}, ...(move ? {make_move: move} : {})};
  },
};
