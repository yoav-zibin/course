const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const input = message.event;
    const view = state.view;
    const challenge = view.challenge;
    const seat = view.to_move;
    const over = state.status === 'over' || view.winner !== null;
    const active = state.status === 'ongoing' && !over && !state.replay
      && state.acting_for_player_index === seat;
    const atLimit = view.fragment.length >= 200;
    const key = state.move_count + ':' + seat;
    let answer = active && challenge && previous?.key === key ? previous.answer : '';
    if (active && challenge && input?.type === 'change' && input.id === 'word') {
      answer = String(input.value).slice(0, 30);
    }

    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => {
      const chars = Array.from(player.name);
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : player.name;
    });
    const scene = {labels: [], pieces: [], controls: []};
    const moves = new Map();
    const label = (id, text, x, y, font_size, color = '#e8eff8') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const lineBlock = (id, text, y, fontSize, color) => {
      const chunks = text.split(/(\s+|(?=[\u3400-\u9fff]))/u).filter(Boolean);
      const width = s => Array.from(s).reduce((sum, c) => sum + (
        /[\u3400-\u9fff]/u.test(c) ? 1 : /[A-ZMW@]/.test(c) ? .76 : /\s/.test(c) ? .34 : .63
      ), 0) * fontSize;
      const lines = [];
      let line = '';
      for (const chunk of chunks) {
        if (line && width(line + chunk) > 384) {
          lines.push(line.trim());
          line = '';
        }
        line += !line ? chunk.trimStart() : chunk;
      }
      if (line) lines.push(line.trim());
      lines.forEach((text, i) => label(id + '_' + i, text, 18, y + i * (fontSize + 3),
        Math.min(fontSize, fontSize * 384 / width(text)), color));
    };
    const tile = (id, type, x, y, text, action) => {
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text,
        actions: action ? ['tap'] : [], ...(action ? {aria_label: text} : {})});
      if (action) moves.set(id, action);
    };
    const button = (id, text, action, disabled = false) => {
      scene.controls.push({id, kind: 'button', label: text, disabled});
      if (!disabled) moves.set(id, action);
    };

    label('round', t('meta', {round: view.round}), 18, 12, 15, '#c1d1e3');
    const status = over && view.winner !== null ? t('player_wins', {name: names[view.winner]}) :
      t(active ? 'turn_active' : 'turn_waiting', {name: names[seat]});
    lineBlock('turn', status, 35, 23, '#ffe09a');
    view.letters.forEach((losses, index) => {
      const x = 18 + index % 3 * 134;
      const y = 82 + Math.floor(index / 3) * 51;
      const current = !over && index === seat;
      const name = Array.from(names[index]);
      const shortName = name.length > 10 ? name.slice(0, 9).join('') + '…' : names[index];
      label('player_' + index, (current ? '▸ ' : '') + shortName, x, y, 15,
        current ? '#ffe09a' : '#e8eff8');
      label('score_' + index, 'GHOST'.slice(0, losses).padEnd(5, '·'), x, y + 20, 17,
        losses === 5 ? '#ffab9b' : '#c1d1e3');
    });

    const fragment = view.fragment.toUpperCase();
    if (fragment) {
      const visible = fragment.length > 20 ? '…' + fragment.slice(-19) : fragment;
      Array.from(visible).forEach((letter, index) => {
        const latest = index === visible.length - 1;
        tile('fragment_' + index, latest ? 'new_glyph' : 'glyph',
          34 + index % 10 * 39, 201 + Math.floor(index / 10) * 39, letter);
      });
    } else if (!over) {
      label('empty', t('empty_fragment'), 18, 187, 19, '#c1d1e3');
    }

    if (view.last) {
      const last = view.last;
      lineBlock('last', t('last_' + last.reason,
        {name: names[last.loser], word: last.word?.toUpperCase()}), over ? 185 : 269, 16, '#ffe09a');
    }

    if (!over) {
      const hint = challenge
        ? active ? t('prove_prefix', {name: names[challenge.by]}) : t('waiting_answer', {name: names[seat]})
        : active ? t(atLimit ? 'challenge_only' : fragment ? 'append_or_challenge' : 'start_round')
          : fragment ? t('last_added', {name: names[view.last_adder], letter: fragment.slice(-1)}) : '';
      if (hint) lineBlock('action', hint, 326, 17, '#e8eff8');
    }

    if (active && challenge) {
      scene.controls.push({id: 'word', kind: 'text', label: t('word_placeholder'), value: answer});
      const word = answer.trim();
      button('answer', t('answer'), {word}, !/^[a-z]{1,30}$/i.test(word));
      button('give_up', t('give_up'), {give_up: true});
    } else if (!over && !challenge) {
      if (!atLimit) {
        Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ').forEach((letter, index) => {
          tile('write_' + letter.toLowerCase(), active ? 'keyboard' : 'muted_key',
            42 + index % 7 * 56, 388 + Math.floor(index / 7) * 49, letter,
            active ? {letter: letter.toLowerCase()} : null);
        });
      }
      if (active && fragment) button('challenge', t('challenge'), {challenge: true});
    }

    const move = active && input?.type === 'tap' ? moves.get(input.id) : null;
    return {scene, local_state: {key, answer}, ...(move ? {make_move: move} : {})};
  },
};
