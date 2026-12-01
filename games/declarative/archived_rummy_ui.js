function face(card) {
  if (card >= TABLE.jokers) return '★';
  const ranks = '23456789TJQKA';
  const rank = ranks[card % 13];
  return (rank === 'T' ? '10' : rank) + '♣♦♥♠'[Math.floor(card % 52 / 13)];
}

function cardsUsed(move) {
  if (move.cards) return move.cards;
  if (move.append) return [move.append[1]];
  if (move.discard !== undefined) return [move.discard];
  if (move.close !== undefined) return [move.close];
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
    const allUsable = new Set(choices.flatMap(cardsUsed));
    if (event?.type === 'tap') {
      if (event.id === 'rummy_next') page = Math.min(page + 1, pageCount - 1);
      if (event.id === 'rummy_prev') page = Math.max(page - 1, 0);
      if (event.id === 'melds_next') table = Math.min(table + 1, tableCount - 1);
      if (event.id === 'melds_prev') table = Math.max(table - 1, 0);
      if (event.id === 'rummy_reset') picked = [];
      const match = /^rummy_pick_(\d+)$/.exec(event.id);
      if (match && allUsable.has(Number(match[1]))) {
        const card = Number(match[1]);
        if (picked.includes(card)) picked = picked.filter(value => value !== card);
        else if (choices.some(move => [card, ...picked].every(value => cardsUsed(move).includes(value)))) {
          picked = [...picked, card];
        } else picked = [card];
      }
    }
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const commands = new Map();
    const label = (id, text, x, y, font_size = 18, color = '#fff2d6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      if (move) commands.set(id, move);
    };
    const piece = (id, type, position, text) =>
      scene.pieces.push({id, type, board: 'main', position, text, actions: []});
    const card = (id, value, x, y, highlight = false) => {
      const text = face(value);
      const type = text.endsWith('♥') || text.endsWith('♦') ? 'red' : 'dark';
      const position = {x, y};
      if (highlight) piece('highlight_' + id, 'halo', position);
      piece(id, type, position, text);
      return position;
    };
    const names = state.players.map(player => Array.from(player.name).slice(0, 15).join(''));
    label('title', t('title'), 25, 16, 30);
    label('status', over ? view.winners.length ? t('winners', {names: view.winners.map(i => names[i]).join(', ')}) :
      t('tie') : active ? t('board_turn') : t('board_wait', {name: names[view.seat]}), 25, 56, 19, '#b0e0c8');
    view.counts.forEach((count, i) => label('count_' + i, names[i] + ' · ' + count,
      25 + (i % 3) * 193, 92 + Math.floor(i / 3) * 23, 15));
    label('pool', t('pile', {cards: view.top >= 0 ? face(view.top) : '—'}), 25, 147, 19, '#efd19a');
    if (view.top >= 0) card('discard_pile', view.top, 62, 218);
    if (rows.length) {
      label('meld_title', t('rummy_melds'), 132, 147, 19, '#efd19a');
      rows.slice(table * 4, (table + 1) * 4).forEach((row, i) => {
        let text = names[row.player] + ' · ' + (row.index + 1) + '   ' + row.group.map(face).join(' ');
        if (text.length > 50) text = text.slice(0, 49) + '…';
        label('meld_' + i, text, 132, 179 + i * 26, 17);
      });
    }
    if (hand.length) label('hand', t('rummy_hand'), 25, 306, 20, '#b0e0c8');
    hand.slice(page * 14, (page + 1) * 14).forEach((value, i) => {
      const position = card('hand_' + value, value, 59 + (i % 7) * 83, 384 + Math.floor(i / 7) * 96,
        picked.includes(value));
      if (allUsable.has(value)) scene.targets.push({
        id: 'rummy_pick_' + value, board: 'main', position, aria_label: t('rummy_select', {card: face(value)}),
        color: '#00000000', hit_area: {x: 0, y: 0, width: 75, height: 88},
      });
    });

    if (page > 0) button('rummy_prev', t('rummy_hand_prev'));
    if (page + 1 < pageCount) button('rummy_next', t('rummy_hand_next'));
    if (table > 0) button('melds_prev', t('rummy_melds_prev'));
    if (table + 1 < tableCount) button('melds_next', t('rummy_melds_next'));
    if (picked.length) button('rummy_reset', t('rummy_reset'));
    choices.forEach((move, index) => {
      const attached = cardsUsed(move);
      if (attached.length && (attached.length !== picked.length || !picked.every(value => attached.includes(value)))) return;
      let label;
      if (move.draw !== undefined) label = t(move.draw === 0 ? 'stock' : 'take');
      else if (move.append) label = t('append', {card: face(move.append[1]), number: move.append[0] + 1});
      else if (move.close !== undefined) label = t('close', {card: face(move.close)});
      else if (move.discard !== undefined) label = t('discard', {card: face(move.discard)});
      else if (move.cards) label = t('meld', {cards: move.cards.map(face).join(' ')});
      else if (move.pass) label = t('pass');
      if (label) button('rummy_action_' + index, label, move);
    });
    const move = active && event?.type === 'tap' ? commands.get(event.id) : null;
    return {scene, local_state: {key, picked, page, table}, ...(move ? {make_move: move} : {})};
  },
};
