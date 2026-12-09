const suits = '♣♦♥♠';

function face(card) {
  return ['2','3','4','5','6','7','8','9','10','J','Q','K','A'][card % 13] + suits[Math.floor(card / 13)];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    const names = state.players.map(player => Array.from(player.name).slice(0, 13).join(''));
    const ended = v.winners.length > 0 || state.status === 'over';
    const active = !ended && state.status === 'ongoing' && !state.replay && state.acting_for_player_index === v.seat;
    const key = [state.move_count, v.seat, state.acting_for_player_index, state.replay ? 1 : 0].join(':');
    let selected = active && previous?.key === key && v.hand.includes(previous.selected) ? previous.selected : null;
    const maxPage = Math.max(0, Math.ceil(v.table.length / 12) - 1);
    let page = previous?.key === key ? Math.min(previous.page, maxPage) : 0;
    let move;
    if (event?.type === 'tap') {
      if (event.id === 'table_prev') page = Math.max(0, page - 1);
      if (event.id === 'table_next') page = Math.min(maxPage, page + 1);
      if (active) {
        const hit = /^card_(\d+)$/.exec(event.id);
        if (hit && v.hand.includes(Number(hit[1]))) {
          const card = Number(hit[1]);
          selected = selected === card ? null : card;
          const target = selected == null ? undefined : capture(card, v.table)[0];
          if (target !== undefined) page = Math.floor(v.table.indexOf(target) / 12);
        }
        if (event.id === 'play' && selected != null) {
          move = {card: selected};
          selected = null;
        }
      }
    }

    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff4df') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, label) => scene.controls.push({id, label, kind: 'button'});
    const drawCard = (card, x, y, hint, playable) => {
      const position = {x, y};
      const symbol = face(card);
      if (hint) scene.pieces.push({id: 'hint_' + card, type: hint, board: 'main', position, actions: []});
      scene.pieces.push({id: 'face_' + card, type: /[♦♥]/.test(symbol) ? 'red' : 'dark',
        board: 'main', position, text: symbol, actions: []});
      if (card % 13 >= 9) label('value_' + card, String(rank(card)), x - 6, y + 9, 11, '#324760');
      if (playable) scene.targets.push({id: 'card_' + card, board: 'main', position, color: '#00000000',
        aria_label: t('zw_select', {card: symbol, value: rank(card)}), hit_area: {x: 0, y: 0, width: 59, height: 62}});
    };
    const taken = selected == null ? [] : capture(selected, v.table);
    const status = v.winners.length === 1 ? t('board_wins', {name: names[v.winners[0]]}) :
      v.winners.length > 1 ? t('board_draw') : ended ? t('zw_ended') :
      active ? t('board_turn') : t('board_wait', {name: names[v.seat]});
    label('status', status, 16, 12, 24);
    names.forEach((name, i) => {
      const x = 16 + 198 * i;
      label('name_' + i, name, x, 52, 19, !ended && i === v.seat ? '#f8d386' : '#fff4df');
      label('score_' + i, t('zw_score', {points: v.scores[i], cards: v.counts[i]}), x, 76, 15, '#c1ded2');
    });
    if (v.last_play) {
      const last = v.last_play;
      const action = last.sweep ? 'zw_swept' : last.count ? 'zw_took' : 'zw_left';
      label('last', t(action, {name: names[last.seat], card: face(last.card), count: last.count}), 16, 109, 15);
    }
    label('table', t('zw_table', {cards: v.table.length, stock: v.stock_count}), 16, 148, 17, '#f8d386');
    if (!ended && !v.table.length) label('empty', t('zw_empty'), 22, 227, 18, '#c1ded2');
    v.table.slice(page * 12, (page + 1) * 12).forEach((card, i) =>
      drawCard(card, 41 + 65 * (i % 6), 210 + 65 * Math.floor(i / 6), taken.includes(card) ? 'selected' : null, false));
    if (page > 0) button('table_prev', t('pile_table_prev'));
    if (page < maxPage) button('table_next', t('pile_table_next'));
    if (active) {
      const hint = selected == null ? t('zw_pick') : t(taken.length ? 'zw_preview' : 'zw_trail',
        {card: face(selected), count: taken.length});
      label('hint', hint, 16, 327, 17, '#c1ded2');
    } else if (v.hand.length) label('hand', t('pile_hand'), 16, 327, 17, '#c1ded2');
    if (ended && v.winners.length) label('final', t('zw_final'), 16, 327, 17, '#c1ded2');
    v.hand.forEach((card, i) =>
      drawCard(card, 41 + 65 * i, 390, selected === card ? 'selected' : active ? 'highlight' : null, active));
    if (selected != null) button('play', t('pile_play', {card: face(selected)}));
    return {scene, local_state: {key, selected, page}, ...(move ? {make_move: move} : {})};
  }
};
