const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const options = active ? view.options || [] : [];
    const key = state.move_count + ':' + seat;
    const local = {key, from: active && key === previous?.key ? previous.from : null};
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    if (event === 'clear') local.from = null;
    const selection = /^hand_([01])$/.exec(event);
    const attack = options.filter(move => move.kind === 'attack');
    if (selection && attack.some(move => move.from === Number(selection[1]))) local.from = Number(selection[1]);
    const scene = {labels: [], pieces: [], controls: [], targets: []};
    const label = (id, value, x, y, font_size, color = '#f9edd7') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, x, y, text) => scene.pieces.push({id, type, board: 'table', position: {x,y},
      ...(text === undefined ? {} : {text})});
    const target = (id, x, y, aria_label) => scene.targets.push({id, board: 'table', position: {x,y},
      color: '#00000000', aria_label, hit_area: {x: 0, y: 0, width: 184, height: 108}});
    const name = i => state.players?.[i]?.name;
    let makeMove;
    label('title', t('title'), 24, 15, 32);
    const winner = name(view.winnerIndex);
    label('status', winner ? t('board_wins', {name: winner}) :
      active ? t(local.from === null ? 'hand_choose' : 'hand_attack') :
        turn !== undefined ? t('board_wait', {name: name(turn)}) : '', 24, 62, 22);
    for (const [i, counts] of (view.hands || []).entries()) {
      const y = 178 + i * 194;
      label('player_' + i, name(i), 44, y - 79, 19, i ? '#cfdeeb' : '#eed6a4');
      for (const [hand, fingers] of counts.entries()) {
        const x = 162 + 276 * hand;
        const canSelect = active && i === seat && attack.some(move => move.from === hand);
        const strike = active && i !== seat && attack.find(move => move.from === local.from && move.to === hand);
        const highlighted = i === seat && local.from === hand || strike;
        piece(`hand_${i}_${hand}`, highlighted ? 'highlighted' : fingers ? i ? 'blue' : 'gold' : 'dead', x, y);
        label(`hand_name_${i}_${hand}`, t(hand ? 'hand_right' : 'hand_left'), x - 72, y - 40, 16, '#24323e');
        for (let pin = 0; pin < 4; pin++) piece(`pin_${i}_${hand}_${pin}`, pin < fingers ? 'raised' : 'lowered',
          x - 58 + pin * 37, y + 10);
        if (canSelect || strike) {
          const id = (strike ? 'attack_' : 'hand_') + hand;
          target(id, x, y, t(strike ? 'attack_named' : 'select_named',
            {side: t(hand ? 'hand_right' : 'hand_left'), fingers}));
          if (event === id && strike) makeMove = strike;
        }
      }
    }
    for (const move of options.filter(move => move.kind === 'split')) {
      const id = `split_${move.left}_${move.right}`;
      scene.controls.push({id, kind: 'button', label: t('hand_split', move)});
      if (event === id) makeMove = move;
    }
    if (local.from !== null) scene.controls.push({id: 'clear', kind: 'button', label: t('hand_clear')});
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
