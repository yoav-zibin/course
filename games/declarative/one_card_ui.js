const SUITS = '♣♦♥♠';
const PAGE_SIZE = 8;
const rank = card => ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'][card % 13];
const face = card => rank(card) + SUITS[Math.floor(card / 13)];

function lastTurn(view, names, t) {
  const last = view.last_move;
  if (!last) return null;
  const name = names[last.seat];
  if (last.drawn !== undefined) {
    return last.drawn ? t('last_drew', {name, number: last.drawn}) : t('last_stock_empty', {name});
  }
  const card = face(last.card);
  const number = view.debt;
  switch (rank(last.card)) {
    case '7': return t('last_changed', {name, card, symbol: SUITS[view.suit]});
    case 'J': if (!view.winners.length) return t('last_skipped', {name, card}); break;
    case 'Q': if (!view.winners.length) return t('one_reversed', {name, card}); break;
    case 'K':
    case 'A': if (!view.winners.length) return t('one_attacked', {name, card, number}); break;
  }
  return t('last_played', {name, card});
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    const shortName = (name, length) => Array.from(name ?? '').slice(0, length).join('');
    const names = state.players.map(player => shortName(player.name, 13));
    const over = state.status === 'over' || view.winners.length > 0;
    const active = !over && state.status === 'ongoing' && !state.replay
      && state.acting_for_player_index === view.seat;
    const legal = new Set(active ? view.legal : []);
    const maxPage = Math.max(0, Math.ceil(view.hand.length / PAGE_SIZE) - 1);
    const key = state.move_count + ':' + state.my_player_index + ':' + Boolean(state.replay);
    const same = previous?.key === key && previous.active === active;
    const firstLegal = view.hand.findIndex(card => legal.has(card));
    let page = same ? Math.min(previous.page, maxPage) : Math.max(0, Math.floor(firstLegal / PAGE_SIZE));
    let seven = same && legal.has(previous.seven) ? previous.seven : null;
    const tap = event?.type === 'tap' ? event.id : null;
    if (tap === 'hand_next' && seven === null) page = Math.min(page + 1, maxPage);
    if (tap === 'hand_prev' && seven === null) page = Math.max(0, page - 1);
    if (tap === 'seven_cancel') seven = null;
    const cards = view.hand.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    const selected = seven === null ? cards.find(card => legal.has(card) && tap === 'card_' + card) : undefined;
    let move;
    if (selected !== undefined) {
      if (rank(selected) === '7') seven = selected;
      else move = {card: selected};
    }

    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, text, x, y, size, color = '#fff1d8', width = 384) => {
      const font_size = Math.min(size, Math.floor(width / Math.max(1, Array.from(text).length * 0.65)));
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const control = (id, label, intent) => {
      scene.controls.push({id, label, kind: 'button'});
      if (tap === id && intent) move = intent;
    };
    const piece = (id, type, position, text, actions = [], aria_label) => {
      scene.pieces.push({id, type, position, board: 'main', text, actions,
        ...(aria_label ? {aria_label} : {})});
    };
    const card = (id, value, x, y, enabled, selected = false) => {
      const position = {x, y};
      const text = face(value);
      if (enabled || selected) piece('border_' + id, selected ? 'selected' : 'highlight', position);
      piece(id, /[♦♥]$/.test(text) ? 'red' : 'dark', position, text, enabled ? ['tap'] : [],
        enabled ? t(rank(value) === '7' ? 'one_select_seven' : 'pile_play', {card: text}) : text);
    };

    let status = t('board_wait', {name: names[view.seat]});
    if (active) status = t('board_turn');
    if (over) {
      status = view.winners.length === 1 ? t('board_wins', {name: names[view.winners[0]]})
        : t(view.winners.length ? 'board_draw' : 'last_ended');
    }
    label('status', status, 16, 14, 25, '#f6d68e');
    view.counts.forEach((count, seat) => {
      const marker = !over && seat === view.seat ? '› ' : '';
      label('count_' + seat, marker + shortName(names[seat], 9) + ' · ' + count,
        16 + seat % 3 * 134, 59 + Math.floor(seat / 3) * 23, 16,
        marker ? '#f6d68e' : '#e0eee9', 125);
    });

    label('discard_label', t('pile_discard'), 22, 120, 15);
    card('discard', view.top, 65, 177, false);
    const match = t('last_match', {rank: rank(view.top), symbol: SUITS[view.suit]});
    label('matching', view.debt && !over ? t('last_debt', {number: view.debt}) : match, 125, 146, 22, '#fff1d8', 267);
    if (seven !== null) {
      label('hint', t('last_choose', {card: face(seven)}), 125, 178, 19, '#f6d68e', 267);
      Array.from(SUITS).forEach((symbol, suit) =>
        control('wild_' + suit, t('pile_choose', {symbol}), {card: seven, suit}));
      control('seven_cancel', t('pile_cancel'));
    } else if (active) {
      const hint = view.debt && legal.size
        ? t('last_stack', {rank: rank(view.top)})
        : t(legal.size ? 'last_highlight' : (view.draw_count ? 'last_draw_hint' : 'one_empty_stock'));
      label('hint', hint, 125, 178, 19, '#fff1d8', 267);
      const drawLabel = view.draw_count ? t('draw', {number: view.draw_count}) : t('one_pass');
      control('draw', drawLabel, {draw: true});
    } else if (view.winners.length) {
      const emptied = view.winners.length === 1 && view.counts[view.winners[0]] === 0;
      label('ending', t(emptied ? 'last_empty_hand' : 'last_turn_limit'), 125, 178, 19, '#f6d68e', 267);
    }
    const feedback = lastTurn(view, names, t);
    if (feedback) label('feedback', feedback, 22, 225, 18, '#e0eee9');

    if (view.hand.length) {
      label('hand', t('pile_hand'), 16, 267, 21);
      if (maxPage) label('page', (page + 1) + ' / ' + (maxPage + 1), 355, 269, 18, '#fff1d8', 56);
    }
    cards.forEach((value, i) => {
      const enabled = seven === null && legal.has(value);
      card('card_' + value, value, 59 + i % 4 * 99, 328 + Math.floor(i / 4) * 72, enabled, seven === value);
    });
    if (seven === null) {
      if (page > 0) control('hand_prev', t('pile_cards_prev'));
      if (page < maxPage) control('hand_next', t('pile_cards_next'));
    }
    return {scene, local_state: {key, page, seven, active}, ...(move ? {make_move: move} : {})};
  },
};
