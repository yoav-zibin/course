const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, key) => args[key]);
    const compact = (text, length) => {
      const letters = Array.from(text);
      return letters.length > length ? letters.slice(0, length - 1).join('') + '…' : text;
    };
    const name = (seat, length = 16) => compact(state.players[seat]?.name ?? '', length);
    const over = state.status === 'over' || view.over;
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const active = state.status === 'ongoing' && !over && !state.replay && seat === turn;
    const options = active ? view.options : [];
    const key = state.move_count + ':' + seat;
    const tap = event?.type === 'tap' ? event.id : '';
    const selection = /^hand_(\d+)$/.exec(tap);
    const forCard = index => options.filter(move => move.card === index || move.card2 === index);
    let picked = active && previous?.key === key ? previous.picked : null;
    if (selection && forCard(Number(selection[1])).length) {
      const index = Number(selection[1]);
      picked = picked === index ? null : index;
    }

    const scene = {pieces: [], labels: [], controls: [], targets: []};
    const commands = new Map();
    const label = (id, text, x, y, size = 17, color = '#f8ead6') =>
      scene.labels.push({id, text, x, y, font_size: size, color});
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    const button = (id, text, move) => {
      scene.controls.push({id, kind: 'button', label: text});
      commands.set(id, move);
    };
    const cardNames = t('card_names').split('|');
    const cardName = code => code < 100 ? String(code) : cardNames[code - 100];
    const status = over
      ? view.winner == null ? t('collect_draw') : t('collect_wins', {name: name(view.winner)})
      : active ? t('collect_turn') : t('collect_wait', {name: name(turn)});
    label('status', status, 16, 12, 27);
    if (over) {
      const reason = view.winner != null && (view.points[view.winner] >= 40 || view.queens[view.winner].length >= 4)
        ? 'queen_goal' : view.plies_left <= 0 && view.draw && view.last_play?.deck_left > 0
          ? 'queen_turn_limit' : 'queen_deck_end';
      label('goal', t(reason), 16, 46, 16, '#f1ca8d');
    } else {
      label('goal', t('queen_goal'), 16, 46, 16, '#f1ca8d');
    }

    view.points.forEach((points, index) => {
      const x = 18 + (index % 2) * 188;
      const y = 82 + Math.floor(index / 2) * 66;
      label('name_' + index, (index === turn && !over ? '▸ ' : '') + name(index, 14), x, y, 17);
      label('points_' + index, t('collect_queens', {n: points}), x, y + 22, 15, '#c0d9da');
      const queens = view.queens[index];
      if (queens.length) label('queens_' + index, '♛ ' + queens.join(' · '), x, y + 41, 14);
    });
    const stockY = view.points.length > 2 ? 217 : 151;
    label('stock', t('collect_sleeping', {n: view.sleeping_left}), 16, stockY, 17, '#f1ca8d');
    const last = view.last_play;
    if (last) {
      label('last_player', t('queen_last', {name: name(last.seat)}), 16, stockY + 29, 15, '#c0d9da');
      label('last_play', t(last.kind === 'discard' ? 'queen_discarded' : 'queen_' + last.kind, {
        card: cardName(last.code), name: name(last.target, 12), n: last.points,
      }), 16, stockY + 49, 17);
    }
    if (over || !view.hand.length) return {scene, local_state: {key, picked: null}};

    const handY = stockY + 78;
    const hint = active
      ? picked == null ? t('queen_pick') : t('queen_choice', {card: cardName(view.hand[picked])})
      : t('collect_hand');
    label('hand', hint, 16, handY, 17, '#c0d9da');
    view.hand.forEach((code, index) => {
      const x = 43 + index * 76;
      const y = handY + 55;
      const legal = forCard(index).length > 0;
      if (legal) piece('edge_' + index, picked === index ? 'selected' : 'available', x, y);
      const number = code < 100;
      const symbol = number ? String(code) : ['♛', '⚔', '⬟', '✦', '◈'][code - 100];
      piece('card_' + index, 'card_' + (number ? 5 : code - 100), x, y, symbol);
      if (!number) {
        const words = cardName(code).split(' ');
        const lines = words.length <= 1 ? words : [words.slice(0, -1).join(' '), words[words.length - 1]];
        lines.forEach((line, row) =>
          piece('caption_' + index + '_' + row, 'caption', x, y + 30 + row * 13, line));
      }
      if (legal) scene.targets.push({
        id: 'hand_' + index, board: 'main', position: {x, y: y + 7},
        hit_area: {x: -36, y: -36, width: 72, height: 72}, aria_label: cardName(code), color: '#00000000',
      });
    });

    if (picked != null) {
      const code = view.hand[picked];
      const card = cardName(code);
      for (const move of forCard(picked)) {
        let action = t('queen_discard', {card});
        const id = 'action_' + move.card + '_' + move.card2 + '_' + move.target;
        if (move.card2 >= 0) action = t('collect_pair', {card});
        else if (move.target >= 0) {
          const points = Math.max(...view.queens[move.target]);
          action = t(code === 101 ? 'queen_steal' : 'queen_sleep', {name: name(move.target, 14), n: points});
        } else if (code === 100 && view.sleeping_left) action = t('queen_wake');
        button(id, action, move);
      }
    }

    const move = commands.get(tap);
    return {scene, local_state: {key, picked}, ...(move ? {make_move: move} : {})};
  },
};
