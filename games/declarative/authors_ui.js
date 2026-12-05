const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['♣', '♦', '♥', '♠'];
const cardName = card => RANKS[card >> 2] + SUITS[card % 4];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const view = state.view;
    const viewer = state.acting_for_player_index ?? state.my_player_index;
    const over = state.status === 'over' || view.winners.length > 0;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      viewer === view.seat && view.choices.length > 0;
    const key = state.move_count + ':' + viewer;
    const legalCards = new Set(active ? view.choices.map(move => move.card) : []);
    let selected = key === previous?.key && legalCards.has(previous.selected)
      ? previous.selected : null;
    const pick = /^pick_(\d+)$/.exec(event);
    if (pick && legalCards.has(Number(pick[1]))) {
      const card = Number(pick[1]);
      selected = selected === card ? null : card;
    }

    const words = {...WORDS, ...state.strings};
    const text = (id, args = {}) => words[id].replace(/\{(\w+)\}/g, (_, field) => args[field] ?? '');
    const names = state.players.map(player => player.name);
    const scene = {labels: [], pieces: [], targets: []};
    const ink = '#fff3dd';
    const muted = '#c6e2d9';
    const gold = '#ffda8b';
    const label = (id, value, x, y, size, color = ink, maxWidth = 386) => {
      const units = Array.from(value).reduce((sum, char) =>
        sum + (/[a-z0-9 .,:]/.test(char) ? .62 : 1), 0);
      scene.labels.push({id, text: value, x, y, color,
        font_size: Math.min(size, maxWidth / Math.max(1, units))});
    };
    const tile = (id, type, x, y, value, chosen = false) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, text: value, selected: chosen});
    const target = (id, x, y, width, height, aria_label) =>
      scene.targets.push({id, board: 'table', position: {x, y}, aria_label,
        color: '#ffffff00', hit_area: {x: -width / 2, y: -height / 2, width, height}});

    const heading = over
      ? view.winners.length === 1 ? text('winners', {names: names[view.winners[0]]})
        : text(view.winners.length ? 'board_draw' : 'ended')
      : active ? text('your_turn') : text('turn', {name: names[view.seat]});
    label('status', heading, 14, 17, 25, gold);

    view.counts.forEach((count, seat) => {
      const x = 14 + (seat % 3) * 135;
      const y = 60 + Math.floor(seat / 3) * 43;
      const highlighted = over ? view.winners.includes(seat) : seat === view.seat;
      label('player_' + seat, names[seat], x, y, 16, highlighted ? gold : ink, 121);
      label('score_' + seat, text('score', {cards: count, books: view.scores[seat]}),
        x, y + 18, 13, muted, 121);
    });

    const last = view.lastRequest;
    if (last) {
      label('last_request', text('asked', {
        name: names[last.actor], target: names[last.target], card: cardName(last.card),
      }), 14, 148, 16);
      label('last_result', text(last.book ? 'booked' : last.hit ? 'received' : 'missed'),
        14, 168, 15, muted);
    }

    if (over) {
      if (view.winners.length) label('ending', text(view.scores.reduce((sum, score) => sum + score, 0) === 13 ? 'all_books' : 'limit'),
        14, 202, 17, gold);
      return {scene, local_state: {key, selected}};
    }

    if (active || view.hand.length) {
      const instruction = selected !== null ? text('choose_player', {card: cardName(selected)})
        : text(active ? 'choose_card' : 'your_cards');
      label('prompt', instruction, 14, 201, 17, gold);
    }

    const hand = new Set(view.hand);
    RANKS.forEach((rank, index) => {
      const cards = SUITS.map((_, suit) => index * 4 + suit);
      if (!cards.some(card => hand.has(card))) return;
      const x = 14 + (index % 2) * 200;
      const y = 237 + Math.floor(index / 2) * 36;
      label('rank_' + index, rank, x, y - 9, 17);
      cards.forEach((card, suit) => {
        const held = hand.has(card);
        const legal = legalCards.has(card);
        if (!held && !legal) return;
        const value = SUITS[suit];
        const red = suit === 1 || suit === 2;
        const center = x + 44 + 37 * suit;
        const type = held ? (red ? 'held_red' : 'held') : selected === card ? 'chosen' : 'request';
        tile('card_' + card, type, center, y, value);
        if (legal) target('pick_' + card, center, y, 37, 36, text('request_card', {card: cardName(card)}));
      });
    });

    let move;
    if (selected !== null) {
      view.choices.filter(choice => choice.card === selected).forEach((choice, index) => {
        const id = 'ask_' + choice.target;
        const x = 108 + 198 * (index % 2);
        const y = 489 + 42 * Math.floor(index / 2);
        tile('player_button_' + choice.target, 'player_button', x, y, '');
        const name = names[choice.target];
        label('player_button_name_' + choice.target, name, x - 83, y - 9, 17, '#162c29', 164);
        target(id, x, y, 190, 40, text('ask', {name, card: cardName(selected)}));
        if (event === id) move = choice;
      });
    }
    return {scene, local_state: {key, selected}, ...(move ? {make_move: move} : {})};
  },
};
