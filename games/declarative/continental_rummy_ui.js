function face(card) {
  if (card >= 104) return '★';
  const rank = '23456789TJQKA'[card % 13];
  return (rank === 'T' ? '10' : rank) + '♣♦♥♠'[Math.floor(card % 52 / 13)];
}

function cardsUsed(move) {
  if (move.cards) return move.cards;
  if (move.append) return [move.append[1]];
  if (move.discard !== undefined) return [move.discard];
  return [];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg] ?? ''));
    const over = state.status === 'over' || view.winners.length > 0;
    const seat = state.acting_for_player_index;
    const active = !over && state.status === 'ongoing' && !state.replay && seat === view.seat;
    const choices = active ? view.choices : [];
    const key = view.turns + ':' + seat;
    const local = previous?.key === key ? previous : {key, picked: [], page: 0, table: 0};
    const hand = view.hand;
    const pageCount = Math.max(1, Math.ceil(hand.length / 14));
    const rows = view.melds.flatMap((groups, player) => groups.map((group, index) => ({group, player, index})));
    const tableCount = Math.max(1, Math.ceil(rows.length / 4));
    let page = Math.min(local.page, pageCount - 1);
    let table = Math.min(local.table, tableCount - 1);
    let picked = active ? local.picked : [];
    const actions = choices.map(move => ({move, cards: cardsUsed(move)}));
    const compatible = selection => actions.filter(action => selection.every(card => action.cards.includes(card)));
    const selectable = selection => new Set(compatible(selection).flatMap(action => action.cards));
    if (event?.type === 'tap') {
      if (event.id === 'rummy_next') page = Math.min(page + 1, pageCount - 1);
      if (event.id === 'rummy_prev') page = Math.max(page - 1, 0);
      if (event.id === 'melds_next') table = Math.min(table + 1, tableCount - 1);
      if (event.id === 'melds_prev') table = Math.max(table - 1, 0);
      if (event.id === 'rummy_reset') picked = [];
      const match = /^rummy_pick_(\d+)$/.exec(event.id);
      if (match) {
        const card = Number(match[1]);
        if (picked.includes(card)) picked = picked.filter(value => value !== card);
        else if (selectable(picked).has(card)) picked = [...picked, card];
        else if (picked.length === 1 && selectable([]).has(card)) picked = [card];
      }
    }
    const usable = selectable(picked.length < 2 ? [] : picked);
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const commands = new Map();
    const label = (id, text, x, y, size, color = '#fff2d6', width = 590) =>
      scene.labels.push({id, text, x, y, font_size: Math.min(size, width / (Math.max(1, text.length) * .64)), color});
    const button = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      if (move) commands.set(id, move);
    };
    const piece = (id, type, position, text) =>
      scene.pieces.push({id, type, board: 'main', position, text, actions: []});
    const target = (id, position, aria_label) =>
      scene.targets.push({id, board: 'main', position, aria_label, color: '#00000000',
        hit_area: {x: -36, y: -44, width: 72, height: 88}});
    const card = (id, value, x, y, highlight = false) => {
      const text = face(value);
      const type = text.endsWith('♥') || text.endsWith('♦') ? 'red' : 'dark';
      const position = {x, y};
      if (highlight) piece('highlight_' + id, 'halo', position);
      piece(id, type, position, text);
      return position;
    };
    const names = state.players.map(player => Array.from(player.name).slice(0, 18).join(''));
    const status = over ? (view.winners.length ? t('winners', {names: view.winners.map(i => names[i]).join(', ')}) : t('no_winner')) :
      state.replay ? t('replay') : active ? t('board_turn') : t('board_wait', {name: names[view.seat]});
    label('status', status, 25, 16, 28, '#b0e0c8');
    const viewer = state.my_player_index ?? seat;
    if (!over && viewer != null && view.melds[viewer]?.length === 0) {
      label('contract', t('contract'), 25, 54, 21, '#efd19a');
    }
    view.counts.forEach((count, i) => label('count_' + i,
      (i === view.seat && !over ? '▶ ' : '') + names[i] + ' · ' + count,
      25 + (i % 3) * 194, 88 + Math.floor(i / 3) * 23, 16,
      i === view.seat && !over ? '#acf1ce' : '#fff2d6', 181));

    label('stock_label', t('stock'), 25, 150, 17, '#efd19a', 98);
    label('discard_label', t('discard_top'), 129, 150, 17, '#efd19a', 105);
    const stockPosition = {x: 64, y: 218};
    if (!over) piece('stock_pile', 'stock_back', stockPosition, '▧');
    const discardPosition = {x: 172, y: 218};
    if (view.top >= 0) card('discard_pile', view.top, discardPosition.x, discardPosition.y);
    else label('empty_discard', '—', 163, 207, 24, '#efd19a');
    if (rows.length) {
      label('meld_title', t('rummy_melds'), 245, 150, 19, '#efd19a', 348);
      rows.slice(table * 4, (table + 1) * 4).forEach((row, i) => {
        const text = names[row.player] + ' · ' + (row.index + 1) + '   ' + row.group.map(face).join(' ');
        label('meld_' + i, text, 245, 177 + i * 24, 18, '#fff2d6', 350);
      });
    }
    if (active) {
      const hint = view.phase === 0 ? 'draw_hint' : view.openedThisTurn ? 'opening_done' :
        picked.length > 1 && !compatible(picked).some(action => action.cards.length === picked.length)
          ? 'extend_selection' : 'select_hint';
      label('hint', t(hint), 25, 296, 22, '#b0e0c8');
    } else if (hand.length) {
      label('hand', t('rummy_hand'), 25, 296, 22, '#b0e0c8');
    }
    hand.slice(page * 14, (page + 1) * 14).forEach((value, i) => {
      const position = card('hand_' + value, value, 59 + (i % 7) * 83, 384 + Math.floor(i / 7) * 96,
        picked.includes(value));
      if (usable.has(value)) target('rummy_pick_' + value, position, t('rummy_select', {card: face(value)}));
    });

    if (page > 0) button('rummy_prev', t('rummy_hand_prev'));
    if (page + 1 < pageCount) button('rummy_next', t('rummy_hand_next'));
    if (table > 0) button('melds_prev', t('rummy_melds_prev'));
    if (table + 1 < tableCount) button('melds_next', t('rummy_melds_next'));
    if (picked.length) button('rummy_reset', t('rummy_reset'));
    actions.forEach(({move, cards}, index) => {
      if (cards.length !== picked.length || !picked.every(card => cards.includes(card))) return;
      if (move.draw !== undefined) {
        const caption = t(move.draw === 0 ? 'stock' : 'take');
        const id = move.draw === 0 ? 'draw_stock' : 'take_discard';
        target(id, move.draw === 0 ? stockPosition : discardPosition, caption);
        commands.set(id, move);
        button('rummy_action_' + index, caption, move);
      } else if (move.append) {
        button('rummy_action_' + index, t('append', {card: face(move.append[1]), number: move.append[0] + 1}), move);
      } else if (move.discard !== undefined) {
        const caption = t('discard', {card: face(move.discard)});
        target('put_discard', discardPosition, caption);
        commands.set('put_discard', move);
        button('rummy_action_' + index, caption, move);
      } else if (move.cards) {
        const first = move.cards.slice(0, 3).map(face).join(' ');
        const cards = move.cards.length === 6 ? first + ' / ' + move.cards.slice(3).map(face).join(' ') : first;
        button('rummy_action_' + index, t('meld', {cards}), move);
      }
    });
    const move = active && event?.type === 'tap' ? commands.get(event.id) : null;
    return {scene, local_state: {key, picked, page, table}, ...(move ? {make_move: move} : {})};
  },
};
