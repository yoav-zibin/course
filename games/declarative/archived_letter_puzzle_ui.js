const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f8ecd7') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, board: 'main', type, position: {x, y}, ...(text === undefined ? {} : {text})});
    const tap = (id, x, y, aria_label, size) => scene.targets.push({id, board: 'main', position: {x,y}, aria_label,
      color: '#00000000', hit_area: {x: 0, y: 0, width: size, height: size}});
    const control = (id, key) => scene.controls.push({id, kind: 'button', label: t(key)});
    const name = i => state.players?.[i]?.name;
    const event = active ? message.event : null;
    const action = event?.type === 'tap' ? event.id : '';
    let makeMove;
    label('title', t('title'), 24, 15, 32);
    if (BOARD.mode === 'hangman') {
      const winner = name(view.winner);
      const guessed = view.guessed || [];
      label('status', winner ? t('wins', {name: winner}) : active ? t('your_move', {name: name(turn)}) :
        turn !== undefined ? t('waiting_for', {names: name(turn)}) : '', 24, 58, 22);
      const word = Array.from(view.word || view.revealed || '');
      word.forEach((letter, index) => piece('letter_' + index, letter === '_' ? 'blank' : 'right',
        300 + (index - (word.length - 1) / 2) * 62, 143, letter === '_' ? '·' : letter.toUpperCase()));
      for (let i = 0; i < 6; i++) piece('miss_' + i, i < (view.wrong || 0) ? 'miss' : 'pip', 225 + 30 * i, 213);
      label('guessed', t('guessed_and_wrong', {guessed: guessed.join(' ').toUpperCase() || '–', wrong: view.wrong || 0}),
        24, 250, 18, '#ead194');
      if (state.status !== 'over' && view.revealed) {
        for (const [i, letter] of Array.from(LETTERS).entries()) {
          const x = 48 + i % 11 * 50, y = 322 + Math.floor(i / 11) * 58;
          const used = guessed.includes(letter);
          const id = 'guess_' + letter;
          piece('key_' + letter, used ? 'used_key' : 'key', x, y, letter.toUpperCase());
          if (active && !used) {
            tap(id, x, y, t('guess_letter', {letter: letter.toUpperCase()}), 46);
            if (action === id) makeMove = {guessLetter: letter};
          }
        }
      }
      return {scene, ...(makeMove ? {make_move: makeMove} : {})};
    }

    const team = i => view.seats === 4 ? t('team_pair', {a: name(i), b: name(i + 2)}) : name(i);
    const winner = view.winners?.length === 1 ? team(view.winners[0]) : null;
    const phase = view.phase;
    const key = state.move_count + ':' + seat;
    let draft = key === previous?.key && active ? previous.draft : '';
    if (event?.type === 'change' && event.id === 'guess' && typeof event.value === 'string') {
      draft = event.value.toLowerCase().replace(/[^a-z]/g, '').slice(0,5);
    }
    if (state.status === 'over') label('status', winner ? t('they_win', {names: winner}) : t('tie'), 24, 56, 19);
    else if (active) label('status', t(phase === 'draw' ? 'your_draw' : phase === 'steal' ? 'your_steal' : 'your_guess',
      {tries: view.tries}), 24, 56, 19);
    else if (turn !== undefined) label('status', t('waiting', {name: name(turn)}), 24, 56, 19);
    if (view.round) label('round', t('meta', {round: view.round, word: Math.min(view.words_per_round, view.word_no + 1), total: view.words_per_round}),
      24, 87, 17, '#e9d09a');
    for (const [i, letter] of (view.letters || []).entries()) {
      piece('prompt_' + i, letter ? 'right' : 'blank', 47 + 61 * i, 151, letter?.toUpperCase() || '·');
    }
    for (const [i, entry] of (view.guesses || []).slice(-6).entries()) {
      for (const [j, letter] of Array.from(entry.word.slice(0,5)).entries()) {
        const mark = entry.marks?.[j];
        const style = mark === 2 ? 'exact_guess' : mark === 1 ? 'near_guess' : 'letter_guess';
        piece(`guess_${i}_${j}`, style, 47 + 61 * j, 210 + 54 * i, letter.toUpperCase());
      }
      if (entry.marks === null) label('invalid_' + i, '×', 307, 195 + 54 * i, 22, '#f4aa9d');
    }
    for (const [i, card] of (view.cards || []).entries()) {
      const start = 119 + i * 244;
      label('team_' + i, t('team_points', {names: team(i), points: view.scores[i]}), 354, start, 15,
        i ? '#b7e4cb' : '#eed29b');
      card.numbers.forEach((number, j) => piece(`card_${i}_${j}`, card.covered[j] ? 'number_hit' : 'number',
        374 + j % 5 * 44, start + 48 + Math.floor(j / 5) * 36, String(number)));
    }
    if (phase === 'draw') {
      label('balls', t('draws_left', {count: view.draws_left}), 24, 567, 18, '#e9d09a');
      if (active) control('draw', 'draw');
      if (action === 'draw') makeMove = {draw: true};
    } else if (active) {
      scene.controls.push({id: 'guess', kind: 'text', label: t('guess_label'), value: draft});
      if (draft.length === 5) control('submit_guess', 'guess');
      if (action === 'submit_guess' && draft.length === 5) makeMove = {guess: draft};
    }
    if (view.last_word) label('last_word', t(view.discarded ? 'discarded' : 'last_word', {word: view.last_word}),
      24, 609, 17, '#b7e4cb');
    return {scene, local_state: {key, draft}, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
