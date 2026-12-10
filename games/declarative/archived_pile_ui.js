const SUITS = '♣♦♥♠';
const SHAPES = '●△✚□★';

function face(card) {
  if (TABLE.kind === 'whot') return card >= 100 ? '20✦' : String(card % 20) + SHAPES[Math.floor(card / 20)];
  const rank = '23456789TJQKA'[card % 13];
  return (rank === 'T' ? '10' : rank) + SUITS[Math.floor(card / 13) % 4];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    const names = state.players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const whot = TABLE.kind === 'whot';
    const capture = TABLE.kind === 'capture';
    const symbols = whot ? SHAPES : SUITS;
    const over = state.status === 'over' || v.winners.length > 0;
    const active = !over && state.status === 'ongoing' && state.acting_for_player_index === v.seat && !state.replay;
    const key = state.move_count + ':' + v.seat;
    const local = previous?.key === key ? previous : {key, hand: 0, table: 0, wild: null};
    let hand = local.hand;
    let table = local.table;
    let wild = active ? local.wild : null;
    const available = new Set(active ? capture ? v.hand : v.legal : []);
    const maxHand = Math.max(0, Math.ceil(v.hand.length / 14) - 1);
    const maxTable = Math.max(0, Math.ceil((v.table?.length || 0) / 14) - 1);
    const commands = new Map();
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff1d8') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const control = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      if (move) commands.set(id, move);
    };
    const piece = (id, type, position, text) => scene.pieces.push({id, type, position,
      board: 'main', text, actions: []});
    const card = (id, value, x, y, enabled) => {
      const position = {x, y};
      const shown = face(value);
      if (enabled) piece('highlight_' + id, 'highlight', position);
      piece('face_' + id, shown.endsWith('♦') || shown.endsWith('♥') ? 'red' : 'dark', position, shown);
      if (enabled) {
        scene.targets.push({id, board: 'main', position, color: '#00000000', aria_label: t('pile_play', {card: shown}),
          hit_area: {x: 0, y: 0, width: 75, height: 76}});
      }
    };
    const isWild = value => whot ? value >= 100 : value % 13 === TABLE.wild;
    let move;
    if (event?.type === 'tap') {
      if (event.id === 'hand_next') hand = Math.min(hand + 1, maxHand);
      if (event.id === 'hand_prev') hand = Math.max(hand - 1, 0);
      if (event.id === 'table_next') table = Math.min(table + 1, maxTable);
      if (event.id === 'table_prev') table = Math.max(table - 1, 0);
      if (event.id === 'wild_cancel') wild = null;
      const hit = /^card_(\d+)$/.exec(event.id);
      if (hit) {
        const value = Number(hit[1]);
        if (available.has(value)) {
          if (!capture && isWild(value)) wild = value;
          else move = {card: value};
        }
      }
    }
    label('title', t('title'), 25, 17, 30);
    const status = over ? v.winners.length === 1 ? t('board_wins', {name: names[v.winners[0]]}) : t('board_draw') :
      active ? t('board_turn') : t('board_wait', {name: names[v.seat]});
    label('status', status, 25, 56, 19, '#beded4');
    v.counts.forEach((count, i) => label('count_' + i, names[i] + ' · ' + count,
      25 + i % 3 * 195, 94 + Math.floor(i / 3) * 23, 15));
    if (capture) {
      label('table', t('pile_table'), 25, 146, 20, '#f0cc88');
      v.table.slice(table * 14, (table + 1) * 14).forEach((value, i) =>
        card('table_' + value, value, 61 + (i % 7) * 83, 220 + Math.floor(i / 7) * 86, false));
      if (table > 0) control('table_prev', t('pile_table_prev'));
      if (table < maxTable) control('table_next', t('pile_table_next'));
    } else {
      label('table', t('pile_discard'), 25, 146, 20, '#f0cc88');
      if (v.top != null) {
        card('top', v.top, 308, 219, false);
        label('suit', t('pile_matching', {symbol: symbols[whot ? v.shape : v.suit]}), 385, 205, 17);
      }
      if (active) control('draw', t('draw', {number: v.debt || 1}), {draw: true});
    }
    const handTop = capture ? 357 : 282;
    if (v.hand.length) label('hand', t('pile_hand'), 25, handTop, 20, '#beded4');
    v.hand.slice(hand * 14, (hand + 1) * 14).forEach((value, i) =>
      card('card_' + value, value, 61 + (i % 7) * 83, handTop + 64 + Math.floor(i / 7) * 86,
        available.has(value)));
    if (hand > 0) control('hand_prev', t('pile_cards_prev'));
    if (hand < maxHand) control('hand_next', t('pile_cards_next'));
    if (wild != null && available.has(wild)) {
      Array.from(symbols).forEach((symbol, i) => control('wild_' + i, t('pile_choose', {symbol}),
        {card: wild, [whot ? 'shape' : 'suit']: i}));
      control('wild_cancel', t('pile_cancel'));
    }
    if (!move && active && event?.type === 'tap') move = commands.get(event.id);
    return {scene, local_state: {key, hand, table, wild}, ...(move ? {make_move: move} : {})};
  },
};
