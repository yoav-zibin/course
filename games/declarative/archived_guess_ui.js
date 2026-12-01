const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const notebook = BOARD.notebook;
    const bulgarian = BOARD.bulgarian;
    const viewer = state.acting_for_player_index ?? state.my_player_index;
    const v = notebook ? {
      ...view, seat: view.active, phase: view.phase === 'setup' ? 'set' : view.phase,
      code_len: 4, over: view.phase === 'over', your_secret: view.ownSecret,
      secrets: view.phase === 'over' ? view.revealed : null,
      guesses: Array.from({length: Math.max(...view.logs.map(log => log.length / 6))}, (_, row) =>
        [view.first, 1 - view.first].flatMap(seat => {
          const cell = view.logs[seat].slice(row * 6, row * 6 + 6);
          return cell ? [{seat, code: cell.slice(0,4), bulls: Number(cell[4]), cows: Number(cell[5])}] : [];
        })).flat(),
    } : bulgarian ? {
      ...view, phase: view.phase === 'setup' ? 'set' : view.phase,
      seat: view.phase === 'setup' ? viewer : view.active,
      code_len: 4, over: view.phase === 'over', your_secret: view.mySecret,
      guesses: Array.from({length: Math.max(...view.guesses.map(history=>history.length))}, (_, row)=>
        [0,1].flatMap(seat=>view.guesses[seat][row] ? [{seat,code:view.guesses[seat][row],
          bulls:view.feedback[seat][row].b,cows:view.feedback[seat][row].c}] : [])).flat(),
      secrets: view.phase === 'over' ? view.secrets : null,
    } : view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => (strings[key] ?? key).replace(/\{(\w+)\}/g,
      (token, arg) => String(values[arg] ?? token));
    const names = state.players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const pegGame = BOARD.mode === 'pegs';
    const wordGrid = BOARD.mode === 'grid';
    const setting = v.phase === 'set';
    const field = notebook ? 'code' : setting ? 'secret' : 'guess';
    const length = v.pegs ?? v.code_len ?? 5;
    const over = state.status === 'over' || v.over;
    const active = !over && !state.replay && state.status === 'ongoing' && state.acting_for_player_index === v.seat && (!bulgarian || state.turn_of_player_indices.includes(v.seat));
    const key = (state.move_count ?? v.guesses.length) + ':' + v.seat + ':' + field;
    const old = previous?.key === key ? previous : {};
    let draft = active ? old.draft ?? (pegGame ? [] : '') : pegGame ? [] : '';
    const pageCount = Math.max(1, Math.ceil(v.guesses.length / 7));
    let page = old.page ?? (pageCount - 1);
    if (event?.type === 'tap') {
      if (event.id === 'guess_previous') page = Math.max(0, page - 1);
      if (notebook && active && event.id === 'suggested' && v.recommended) draft = v.recommended.code;
      if (event.id === 'guess_next') page = Math.min(pageCount - 1, page + 1);
      if (active && pegGame && event.id === 'guess_erase') draft = draft.slice(0, -1);
      if (active && pegGame && /^guess_peg_[0-7]$/.test(event.id)) {
        const color = Number(event.id.slice(-1));
        if (color < v.colors && draft.length < length) draft = [...draft, color];
      }
    }
    if (active && !pegGame && event?.type === 'change' && event.id === field && typeof event.value === 'string') {
      draft = event.value.trim().toUpperCase().slice(0, length);
    }

    const scene = {pieces: [], targets: [], labels: [], controls: [], paths: []};
    const label = (id, text, x, y, font_size = 18, color = '#eff7f2') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, aria_label) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, aria_label, actions: []});
    const button = (id, label, disabled = false) => scene.controls.push({id, kind: 'button', label, disabled});
    const algebra = BOARD.letters ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : '0123456789';
    const displayCode = code => Array.isArray(code) ? code.map(value => algebra[value]).join('') : code;
    const prompt = over ? v.winner == null || v.winner === -1 || v.draw ? t('draw') :
      t(v.boards === 2 ? 'won_dordle' : 'won', {name: names[v.winner]}) :
      active ? t((notebook || bulgarian) ? (setting ? 'setup' : 'guess') : setting ? 'set_prompt' : 'your_turn') : t('waiting', {name: names[v.seat]});
    label('title', t('title'), 25, 16, 27, '#fff0d0');
    label('status', prompt.length > 64 ? prompt.slice(0, 63) + '…' : prompt,
      25, 52, 16, '#b1dfd3');
    if (!over && !setting && v.guesses_left != null && v.your_seat >= 0) {
      label('left', t('round_left' in strings ? 'round_left' : 'guesses_left', {n: v.guesses_left}), 25, 78, 16);
    }
    if (!over && (!active || bulgarian) && v.your_secret && !notebook) {
      label('own', t('your_secret', {word: v.your_secret, code: displayCode(v.your_secret)}),
        25, 100, 15, '#e9d3a4');
    }
    if (over && v.secrets && !pegGame) {
      label('reveal', t(v.secrets.length === 2 ? 'reveal_two' : 'reveal', {
        one: displayCode(v.secrets[0]), two: displayCode(v.secrets[1]), word: displayCode(v.secrets[0]),
      }), 25, 79, 16, '#f3cd83');
    } else if (over && !pegGame && v.secret) {
      label('reveal', t('reveal', {code: displayCode(v.secret)}), 25, 79, 16, '#f3cd83');
    }

    const start = page * 7;
    v.guesses.slice(start, start + 7).forEach((guess, row) => {
      const y = 139 + 45 * row;
      const name = names[guess.seat];
      label('player_' + row, name, 25, y - 9, 14, '#b1dfd3');
      if (wordGrid) {
        guess.marks.forEach((results, board) => results.forEach((mark, index) => {
          const letter = guess.word[index];
          const x = 182 + board * 210 + index * 38;
          piece('mark_' + row + '_' + board + '_' + index, 'mark_' + mark, x, y, letter,
            t('guess_mark_' + mark, {letter}));
        }));
      } else if (pegGame) {
        guess.code.forEach((color, index) => piece('history_' + row + '_' + index,
          'peg_' + color, 184 + 40 * index, y, String(color + 1), t('guess_color', {n: color + 1})));
        label('feedback_' + row, t('guess_feedback', {exact: guess.black, partial: guess.white}), 442, y - 9, 16);
      } else {
        const code = displayCode(guess.code) ?? guess.word;
        label('code_' + row, code, 184, y - 12, 23, '#fff0d0');
        const feedback = (notebook || bulgarian) ? `${t('bulls')} ${guess.bulls} · ${t('cows')} ${guess.cows}` : BOARD.mode === 'jotto' ? t('guess_matches', {n: guess.score}) :
          t(BOARD.pico ? 'guess_pico' : 'guess_feedback', {exact: guess.bulls, partial: guess.cows});
        label('feedback_' + row, feedback, 363, y - 9, 16);
      }
    });
    if (over && pegGame) {
      const revealed = v.secrets || (v.secret ? [v.secret] : []);
      revealed.forEach((code, player) => {
        if (!code) return;
        label('reveal_' + player, v.secrets ? names[player] : t('guess_solution'),
          25 + player * 290, 481, 16, '#f3cd83');
        code.forEach((color, i) => piece('reveal_peg_' + player + '_' + i, 'peg_' + color,
          40 + player * 290 + i * 37, 522, String(color + 1), t('guess_color', {n: color + 1})));
      });
    }
    if (active && pegGame) {
      for (let i = 0; i < length; i++) {
        const color = draft[i];
        piece('draft_' + i, color === undefined ? 'mark_0' : 'peg_' + color,
          43 + i * 38, 484, color === undefined ? '·' : String(color + 1));
      }
      for (let i = 0; i < v.colors; i++) {
        const position = {x: 43 + i * 67, y: 541};
        const name = t('guess_color', {n: i + 1});
        piece('palette_' + i, 'pick_' + i, position.x, position.y, String(i + 1), name);
        if (draft.length < length) scene.targets.push({
          id: 'guess_peg_' + i, board: 'main', position, aria_label: name, color: '#f1cc81',
          hit_area: {x: -23, y: -23, width: 46, height: 46},
        });
      }
      button('guess_erase', t('guess_remove'), draft.length === 0);
    } else if (active) {
      const hint = (notebook || bulgarian) ? t('code') : wordGrid || BOARD.mode === 'jotto' ? t('placeholder') :
        t(BOARD.letters ? 'placeholder_letters' : 'placeholder_digits', {len: length});
      scene.controls.push({id: field, kind: 'text', label: hint, value: draft});
    }

    if (active && notebook && v.recommended) button('suggested', t('suggested', {code: v.recommended.code}));
    if (active) button('guess_submit', (notebook || bulgarian) ? t(setting ? 'seal' : 'submit', {code: draft || '····'}) :
      t(setting ? BOARD.mode === 'jotto' ? 'set_submit' :
      pegGame ? 'guess_set' : 'set_submit' : pegGame ? 'guess_send' : 'submit'), pegGame && draft.length !== length);
    if (page > 0) button('guess_previous', t('guess_previous'));
    if (page + 1 < pageCount) button('guess_next', t('guess_next'));
    const pattern = BOARD.letters ? /^[A-Z]+$/ : /^[0-9]+$/;
    const valid = draft.length === length && (pegGame || pattern.test(draft)) &&
      (!(notebook || bulgarian) || new Set(draft).size === length) && (!bulgarian || draft[0] !== '0');
    const submitted = active && valid && event?.type === 'tap' && event.id === 'guess_submit';
    return {scene, local_state: {key, draft, page}, ...(submitted ? {make_move: notebook ? {type: setting ? 'secret' : 'guess', code: draft} : bulgarian ?
      {kind:setting ? 'set_secret' : 'guess',[field]:draft} : {[field]: draft}} : {})};
  },
};
