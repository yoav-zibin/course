const SUITS = '♣♦♥♠';
const PAGE_SIZE = 8;

const rank = card => ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'][card % 13];
const face = card => rank(card) + SUITS[Math.floor(card / 13)];

function lastTurn(view, prior, names, t) {
  if (!prior || view.turns !== prior.turns + 1) return null;
  const seat = prior.seat;
  const name = names[seat];
  if (view.top === prior.top) {
    const number = view.counts[seat] - prior.counts[seat];
    return number ? t('last_drew', {name, number}) : t('last_stock_empty', {name});
  }
  const card = face(view.top);
  if (rank(view.top) === 'A') return t('last_changed', {name, card, symbol: SUITS[view.suit]});
  if (rank(view.top) === '10' && !view.winners.length) return t('last_skipped', {name, card});
  return t('last_played', {name, card});
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    const names = state.players.map(player => Array.from(player.name).slice(0, 13).join(''));
    const over = state.status === 'over' || view.winners.length > 0;
    const live = !over && state.status === 'ongoing' && !state.replay;
    const active = live && state.acting_for_player_index === view.seat;
    const legal = new Set(active ? view.legal : []);
    const maxPage = Math.max(0, Math.ceil(view.hand.length / PAGE_SIZE) - 1);
    const key = state.move_count + ':' + state.my_player_index + ':' + Boolean(state.replay);
    const same = previous?.key === key && previous.active === active;
    const firstLegal = view.hand.findIndex(card => legal.has(card));
    let page = same ? Math.min(previous.page, maxPage) : Math.max(0, Math.floor(firstLegal / PAGE_SIZE));
    let ace = same && legal.has(previous.ace) ? previous.ace : null;
    const tap = event?.type === 'tap' ? event.id : null;
    const prior = state.presentation_history?.find(item => item.move_count === state.move_count - 1)?.view
      ?? (previous?.moveCount === state.move_count - 1 ? previous.snapshot : null);
    const feedback = lastTurn(view, prior, names, t) ?? (same ? previous.feedback : null);

    if (tap === 'hand_next' && ace === null) page = Math.min(page + 1, maxPage);
    if (tap === 'hand_prev' && ace === null) page = Math.max(0, page - 1);
    if (tap === 'ace_cancel') ace = null;
    const cards = view.hand.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    const selected = ace === null ? cards.find(card => legal.has(card) && tap === 'card_' + card) : undefined;
    let move;
    if (selected !== undefined) {
      if (rank(selected) === 'A') ace = selected;
      else move = {card: selected};
    }

    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff1d8') =>
      scene.labels.push({id, text, x, y, font_size, color});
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
        enabled ? t(rank(value) === 'A' ? 'last_select_ace' : 'pile_play', {card: text}) : undefined);
    };

    let status = t('board_wait', {name: names[view.seat]});
    if (active) status = t('board_turn');
    if (over) {
      status = view.winners.length === 1 ? t('board_wins', {name: names[view.winners[0]]})
        : t(view.winners.length ? 'board_draw' : 'last_ended');
    }
    label('status', status, 16, 14, 25, '#f6d68e');
    view.counts.forEach((count, seat) => {
      const name = Array.from(names[seat]).slice(0, 9).join('');
      const marker = !over && seat === view.seat ? '› ' : '';
      label('count_' + seat, marker + name + ' · ' + count,
        16 + seat % 3 * 134, 59 + Math.floor(seat / 3) * 23, 16,
        marker ? '#f6d68e' : '#e0eee9');
    });

    label('discard_label', t('pile_discard'), 22, 119, 15);
    card('discard', view.top, 65, 178, false);
    const match = rank(view.top) === 'A'
      ? t('pile_matching', {symbol: SUITS[view.suit]})
      : t('last_match', {rank: rank(view.top), symbol: SUITS[view.suit]});
    label('matching', view.debt && !over ? t('last_debt', {number: view.debt}) : match, 125, 141, 20);
    if (ace !== null) {
      label('hint', t('last_choose', {card: face(ace)}), 125, 176, 18, '#f6d68e');
      Array.from(SUITS).forEach((symbol, suit) =>
        control('wild_' + suit, t('pile_choose', {symbol}), {card: ace, suit}));
      control('ace_cancel', t('pile_cancel'));
    } else if (active) {
      const hint = view.debt && legal.size
        ? t('last_stack', {rank: rank(view.top)})
        : t(legal.size ? 'last_highlight' : 'last_draw_hint');
      label('hint', hint, 125, 176, 18);
      control('draw', t('draw', {number: view.debt || 1}), {draw: true});
    } else if (view.winners.length) {
      const emptied = view.winners.length === 1 && view.counts[view.winners[0]] === 0;
      label('ending', t(emptied ? 'last_empty_hand' : 'last_turn_limit'), 125, 176, 18);
    }
    if (feedback) label('feedback', feedback, 22, 228, 17, '#e0eee9');

    if (view.hand.length) {
      label('hand', t('pile_hand'), 16, 267, 21);
      if (maxPage) label('page', (page + 1) + ' / ' + (maxPage + 1), 355, 269, 18);
    }
    cards.forEach((value, i) => {
      const id = 'card_' + value;
      const enabled = ace === null && legal.has(value);
      card(id, value, 59 + i % 4 * 99, 328 + Math.floor(i / 4) * 72, enabled, ace === value);
    });
    if (ace === null) {
      if (page > 0) control('hand_prev', t('pile_cards_prev'));
      if (page < maxPage) control('hand_next', t('pile_cards_next'));
    }
    const {top, counts, seat, turns} = view;
    return {scene, local_state: {key, page, ace, active, feedback, moveCount: state.move_count,
      snapshot: {top, counts, seat, turns}}, ...(move ? {make_move: move} : {})};
  },
};
