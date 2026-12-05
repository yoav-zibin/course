const PAGE_SIZE = 4;

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...SOURCE, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg]));
    const names = state.players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const setup = view.phase === 'setup';
    const solved = view.phase === 'over' && view.winner != null;
    const ended = solved || state.status === 'over';
    const turn = state.turn_of_player_indices ?? [];
    const actor = state.acting_for_player_index;
    const editable = !ended && state.status === 'ongoing' && !state.replay && turn.includes(actor);
    const tap = event?.type === 'tap' ? event.id : null;
    const key = `${state.move_count}:${actor}:${view.phase}`;
    const sameTurn = editable && previous?.key === key;
    let draft = sameTurn ? previous.draft : '';
    let typing = sameTurn && previous.typing === true;
    const validCode = code => /^[1-9][0-9]{3}$/.test(code) && new Set(code).size === 4;
    const field = setup ? 'secret' : 'guess';
    const history = [];
    for (let round = 0; round < Math.max(view.guesses[0].length, view.guesses[1].length); round++) {
      for (const seat of [0, 1]) {
        const code = view.guesses[seat][round];
        if (code) history.push({seat, code, ...view.feedback[seat][round]});
      }
    }

    const lastPage = Math.max(0, Math.ceil(history.length / PAGE_SIZE) - 1);
    let page = sameTurn ? previous.page : lastPage;
    const legalDigit = digit => draft.length < 4 && !draft.includes(digit) && (draft.length > 0 || digit !== '0');
    if (editable && tap) {
      const digit = /^digit_([0-9])$/.exec(tap)?.[1];
      if (tap === 'switch_entry') {
        typing = !typing;
        if (!typing && draft && !validCode(draft)) draft = '';
      }
      if (!typing && digit && legalDigit(digit)) draft += digit;
      if (!typing && tap === 'erase') draft = draft.slice(0, -1);
      if (tap === 'guess_previous') page = Math.max(0, page - 1);
      if (tap === 'guess_next') page = Math.min(lastPage, page + 1);
    }

    if (typing && event?.type === 'change' && event.id === field && typeof event.value === 'string') {
      draft = event.value.trim();
    }

    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const label = (id, text, x, y, font_size = 17, color = '#eff7f2') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const tile = (id, type, x, y, text, enabled = false) => scene.pieces.push({
      id, type, position: {x, y}, board: 'main', text, actions: enabled ? ['tap'] : [],
    });
    const button = (id, text, disabled = false) => scene.controls.push({id, kind: 'button', label: text, disabled});
    const viewer = state.my_player_index;
    const name = seat => names[seat] ?? '';
    const status = solved ? t('winner', {name: name(view.winner)}) : ended ? t('ended') :
      editable ? t(setup ? 'sealing' : 'guessing', {name: name(actor)}) :
      turn.length === 1 ? t('waiting', {name: name(turn[0])}) : t(setup ? 'choosing' : 'ready');
    const statusSize = Math.min(21, Math.floor(690 / Math.max(status.length, 1)));
    label('status', status, 16, 13, statusSize, '#fff0d0');

    if (solved) {
      view.secrets.forEach((code, seat) => {
        if (code) label('solution_' + seat, t('named_code', {name: name(seat), code}), 16, 47 + seat * 24);
      });
    } else if (!ended) {
      if (editable) {
        label('restriction', t('restriction'), 16, 46);
        if (!setup && view.mySecret) label('own', t('your_secret', {code: view.mySecret}), 16, 69, 16, '#b1dfd3');
      } else if (setup && view.secretsSet[viewer]) {
        label('sealed', t('sealed'), 16, 47);
      } else if (!setup && view.mySecret) {
        label('own', t('your_secret', {code: view.mySecret}), 16, 47, 16, '#b1dfd3');
      }
    }

    if (editable) {
      button('switch_entry', t(typing ? 'show_keypad' : 'type_code'));
      if (typing) {
        scene.controls.push({id: field, kind: 'text', label: t('type_hint'), value: draft});
        button('guess_submit', t(setup ? 'seal' : 'submit_guess'), !validCode(draft));
        if (draft && !validCode(draft)) label('invalid', t('invalid_code'), 16, 95, 17, '#ffdb92');
      }
      if (page > 0) button('guess_previous', t('guess_previous'));
      if (page < lastPage) button('guess_next', t('guess_next'));
    }

    if (editable && !typing) {
      for (let i = 0; i < 4; i++) tile('slot_' + i, 'slot', 81 + i * 66, 111, draft[i] ?? '·');
      for (let i = 0; i < 10; i++) {
        const digit = String((i + 1) % 10);
        const x = 50 + 65 * (i % 5);
        const y = 169 + 54 * Math.floor(i / 5);
        const legal = legalDigit(digit);
        tile('digit_' + digit, legal ? 'digit' : 'unavailable', x, y, digit, legal);
      }
      tile('erase', draft.length ? 'action' : 'action_off', 98, 278, t('erase'), !!draft.length);
      tile('guess_submit', draft.length === 4 ? 'confirm' : 'action_off', 262, 278,
        t(setup ? 'seal' : 'submit_guess'), draft.length === 4);
    }

    const top = editable && !typing ? 313 : 126;
    label('bull_legend', t('bull_legend'), 16, top, 16, '#ffd487');
    label('cow_legend', t('cow_legend'), 16, top + 23, 16, '#b1dfd3');
    if (!history.length) {
      label('empty', t('no_guesses'), 16, top + 58);
    } else {
      label('guess_header', t('code'), 135, top + 55, 15);
      label('bulls_header', t('bulls'), 208, top + 55, 15, '#ffd487');
      label('cows_header', t('cows'), 289, top + 55, 15, '#b1dfd3');
      const end = history.length - (lastPage - page) * PAGE_SIZE;
      const start = Math.max(0, end - PAGE_SIZE);
      history.slice(start, end).forEach(({seat, code, b, c}, row) => {
        const y = top + 79 + 25 * row;
        const latest = start + row === history.length - 1;
        const color = latest ? '#ffd487' : '#eff7f2';
        label('player_' + row, name(seat), 16, y, 15, color);
        label('code_' + row, code, 135, y, 18, color);
        label('bulls_' + row, String(b), 223, y, 18, color);
        label('cows_' + row, String(c), 304, y, 18, color);
      });
      if (lastPage > 0) label('history_page', t('history_page', {page: page + 1, total: lastPage + 1}), 16, top + 178, 15);
    }

    const result = {scene, local_state: {key, draft, page, typing}};
    if (editable && tap === 'guess_submit' && validCode(draft)) {
      result.make_move = setup ? {kind: 'set_secret', secret: draft} : {kind: 'guess', guess: draft};
    }
    return result;
  },
};
