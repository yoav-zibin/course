const SUITS = { S: '♠', C: '♣', D: '♦', H: '♥' };
const TABLE_WIDTH = 400;
const CARD_STEP = 54;
const CARD_ROW = 60;

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = { ...WORDS, ...state.strings };
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => {
      const characters = Array.from(player.name);
      return characters.length > 15 ? characters.slice(0, 14).join('') + '…' : player.name;
    });
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === turn;
    const hand = view.hand;
    const top = view.plays[view.plays.length - 1];
    const options = active ? view.portable_options : [];
    const plays = options.filter(option => option.type === 'play');
    const pass = options.find(option => option.type === 'pass');
    const key = state.move_count + ':' + seat;
    let picked = active && previous?.key === key ? previous.picked : [];
    const includes = (option, cards) => cards.every(card => option.cards.includes(card));
    const tap = event?.type === 'tap' ? event.id : null;
    const cardMatch = /^shed_hand_(\d+)$/.exec(tap ?? '');
    if (active && tap === 'shed_reset') picked = [];
    if (active && cardMatch) {
      const card = hand[Number(cardMatch[1])];
      if (picked.includes(card)) picked = picked.filter(value => value !== card);
      else if (card && plays.some(option => includes(option, [...picked, card]))) picked = [...picked, card];
    }
    const compatible = plays.filter(option => includes(option, picked));
    const selection = compatible.find(option => option.cards.length === picked.length);
    const accessibleCards = new Set(compatible.flatMap(option => option.cards));

    const scene = { labels: [], pieces: [], targets: [], controls: [] };
    const label = (id, text, x, y, size, color = '#fcf0da') =>
      scene.labels.push({ id, text, x, y, font_size: size, color });
    const piece = (id, type, position, text) =>
      scene.pieces.push({ id, type, position, text, board: 'main', actions: [] });
    const button = (id, label, enabled) =>
      scene.controls.push({ id, label, kind: 'button', disabled: !enabled });
    const gold = '#ffd58a';
    const mist = '#b8d6cc';

    function drawCards(cards, y, inHand = false) {
      cards.forEach((card, index) => {
        const row = Math.floor(index / 7);
        const rowCount = Math.min(7, cards.length - row * 7);
        const position = { x: TABLE_WIDTH / 2 + (index % 7 - (rowCount - 1) / 2) * CARD_STEP,
          y: y + row * CARD_ROW - (inHand && picked.includes(card) ? 4 : 0) };
        const selected = inHand && picked.includes(card);
        const enabled = inHand && (selected || accessibleCards.has(card));
        const suit = card.slice(-1);
        const text = card.slice(0, -1) + SUITS[suit];
        piece('edge_' + card, selected ? 'selected' : enabled ? 'available' : inHand ? 'quiet' : 'top', position);
        piece('face_' + card, suit === 'D' || suit === 'H' ? 'red' : 'dark', position, text);
        if (enabled) {
          scene.targets.push({ id: 'shed_hand_' + index, position, board: 'main', color: '#00000000',
            aria_label: text, hit_area: { x: -26, y: -28, width: 52, height: 56 } });
        }
      });
    }

    label('title', t('title'), 15, 7, 24);
    const status = over ? (view.winner == null ? t('over') : t('wins', { name: names[view.winner] }))
      : state.replay ? t('replay', state.replay)
      : active ? t('shed_turn') : turn == null ? t('waiting_platform') : t('shed_wait', { name: names[turn] });
    label('status', status, 15, 37, 20, gold);

    const order = view.places ?? view.hand_counts.map((_, i) => i);
    order.forEach((player, slot) => {
      const x = 12 + slot % 2 * 192;
      const y = 65 + Math.floor(slot / 2) * 49;
      const place = (view.places ?? view.finished).indexOf(player);
      const onTurn = !over && player === turn;
      piece('seat_' + player, onTurn ? 'current_seat' : 'seat', { x: x + 92, y: y + 22 });
      label('name_' + player, names[player], x + 8, y + 3, 16, onTurn ? gold : '#fcf0da');
      const count = view.hand_counts[player];
      const detail = place >= 0 ? t('table_place', { place: place + 1 })
        : view.passed[player] ? t('table_passed', { count }) : t('table_cards', { count });
      label('detail_' + player, detail, x + 8, y + 23, 14, mist);
    });

    const pile = top ? t('table_top', { name: names[top.seat] })
      : t(view.first_move ? 'shed_opening' : 'table_lead');
    label('pile', pile, 16, 169, 17, gold);
    if (top) drawCards(top.cards, 219);

    if (hand.length) label('hand', t('hand_label'), 15, 315, 18);
    if (active) {
      const hint = plays.length === 0 ? 'table_pass_only' : selection ? 'table_ready'
        : picked.length ? 'table_more' : view.passed[seat] ? 'table_bomb' : 'table_choose';
      label('hint', t(hint), 15, 337, 16, mist);
      button('shed_play', t('shed_play', { count: picked.length }), Boolean(selection));
      button('shed_option_pass', t('pass'), Boolean(pass));
      if (picked.length) button('shed_reset', t('shed_reset'), true);
    } else if (!hand.length && !over && !state.replay && state.my_player_index == null) {
      label('spectator', t('spectating'), 15, 315, 18, mist);
    }
    drawCards(hand, 385, true);

    let move;
    if (active && tap === 'shed_play') move = selection;
    if (active && tap === 'shed_option_pass') move = pass;
    return { scene, local_state: { key, page: 0, picked }, ...(move ? { make_move: move } : {}) };
  },
};
