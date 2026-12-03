const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && turn != null && turn === seat;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const options = active ? view.options || [] : [];
    const attacks = options.filter(move => move.kind === 'attack');
    const splits = options.filter(move => move.kind === 'split');
    const key = state.move_count + ':' + seat;
    const canSelect = hand => attacks.some(move => move.from === hand);
    const local = {key, from: key === previous?.key && canSelect(previous.from) ? previous.from : null};
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const selection = /^hand_([01])$/.exec(event);
    if (selection && canSelect(Number(selection[1]))) {
      const hand = Number(selection[1]);
      local.from = hand === local.from ? null : hand;
    }
    if (event === 'clear') local.from = null;

    const scene = {labels: [], pieces: [], controls: [], targets: []};
    const label = (id, text, x, y, font_size, color = '#f9edd7') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, z = 0) => scene.pieces.push({
      id, type, board: 'table', position: {x, y}, z, actions: []
    });
    const target = (id, x, y, aria_label) => scene.targets.push({
      id, board: 'table', position: {x, y}, color: '#00000000', aria_label,
      hit_area: {x: -104, y: -43, width: 208, height: 86}
    });
    const button = (id, text) => scene.controls.push({id, kind: 'button', label: text});
    const name = i => state.players?.[i]?.name || t('hand_player', {number: i + 1});
    const shortName = i => {
      const letters = Array.from(name(i));
      return letters.length > 16 ? letters.slice(0, 15).join('') + '…' : letters.join('');
    };
    const side = hand => t(hand ? 'hand_right' : 'hand_left');
    const last = view.last_move;
    const winner = view.winnerIndex;
    const over = state.status === 'over';
    const status = winner != null ? t('board_wins', {name: shortName(winner)}) :
      over ? t('board_finished') :
      state.replay ? t('hand_replay') :
      turn != null ? t(active ? 'hand_turn' : 'board_wait', {name: shortName(turn)}) : '';
    label('status', status, 22, 16, 27);
    const hint = active ? t(local.from !== null ? 'hand_attack' : splits.length ? 'hand_choose_or_split' : 'hand_choose') :
      !over && !state.replay ? t('hand_goal') : '';
    if (hint) label('hint', hint, 22, 50, 18, '#e0e9f4');

    let makeMove;
    for (const [i, counts] of (view.hands || []).entries()) {
      const y = 147 + i * 126;
      label('player_' + i, shortName(i), 22, y - 69, 22, i ? '#c4e5fb' : '#f1d199');
      for (const [hand, fingers] of counts.entries()) {
        const x = 128 + 224 * hand;
        const id = `card_${i}_${hand}`;
        const own = i === seat && canSelect(hand);
        const selected = own && local.from === hand;
        const strike = i === 1 - seat && attacks.find(move => move.from === local.from && move.to === hand);
        const updated = last && (last.kind === 'split' ? i === last.actor : i === 1 - last.actor && hand === last.to);
        if (own || strike || updated) piece(`frame_${i}_${hand}`, selected || strike ? 'bright' : own ? 'ready' : 'changed', x, y, -2);
        piece(id, fingers ? i ? 'blue' : 'gold' : 'dead', x, y, -1);
        const total = strike ? fingers + view.hands[seat][local.from] : null;
        const count = total == null ? String(fingers) :
          total < 5 ? `${fingers} → ${total}` : `${fingers} → 0`;
        label(`side_${i}_${hand}`, side(hand), x - 84, y - 12, 18, '#24323e');
        label(`count_${i}_${hand}`, fingers ? count : t('hand_out'), x - (strike ? 12 : 20), y - 12,
          fingers ? 27 : 21, '#182536');
        for (let finger = 0; finger < 4; finger++) {
          piece(`pin_${i}_${hand}_${finger}`, finger < fingers ? 'raised' : 'lowered',
            x - 75 + finger * 16, y + 17);
        }
        if (own) target('hand_' + hand, x, y, t(selected ? 'hand_clear' : 'select_named', {side: side(hand), fingers}));
        if (strike) {
          target('attack_' + hand, x, y, t(total < 5 ? 'hand_attack_result' : 'hand_knockout',
            {side: side(hand), fingers, total}));
          if (event === 'attack_' + hand) makeMove = strike;
        }
      }
    }
    if (last?.kind === 'attack') {
      const count = view.hands[1 - last.actor][last.to];
      label('last_move', t(count ? 'hand_last_attack' : 'hand_last_out',
        {side: side(last.to), added: last.added, count}), 22, 338, 19);
    } else if (last?.kind === 'split') {
      const [left, right] = view.hands[last.actor];
      label('last_move', t('hand_last_split', {left, right}), 22, 338, 19);
    }
    for (const move of splits) {
      const id = `split_${move.left}_${move.right}`;
      button(id, t('hand_split', move));
      if (event === id) makeMove = move;
    }
    if (local.from !== null) button('clear', t('hand_clear'));
    if (makeMove) local.from = null;
    const response = {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
    if (last && message.type === 'state_changed') {
      const ids = last.kind === 'split' ? [`card_${last.actor}_0`, `card_${last.actor}_1`] :
        [`card_${1 - last.actor}_${last.to}`];
      response.animations = ids.map(id => ({
        piece_id: id, key: `tap_${state.move_count}_${id}`, z: -1, duration_ms: 270, from: {scale: 0.94}
      }));
    }
    return response;
  }
};
