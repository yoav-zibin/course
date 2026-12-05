const SUITS = ['♣', '♦', '♥', '♠'];
const BOARD_WIDTH = 560;
const HAND_Y = 411;
const TABLE_Y = 270;
const rank = card => card % 13 + 2;
const suit = card => Math.floor(card / 13);
const face = card => (({11: 'J', 12: 'Q', 13: 'K'})[rank(card)] || rank(card)) + SUITS[suit(card)];
const cardId = card => 'card_' + card;

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const acting = state.turn_of_player_indices?.[0];
    const winners = view.winners || [];
    const active = state.status === 'ongoing' && !state.replay && acting != null &&
      state.acting_for_player_index === acting && winners.length === 0;
    const options = new Map((active ? view.options || [] : []).map(move => [cardId(move.card), move]));
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const white = '#fff5df';
    const muted = '#c3ded5';
    const gold = '#ffdb89';
    const teams = ['#ffdb89', '#bde4fe'];
    const label = (id, content, x, y, font_size, color = white) => {
      scene.labels.push({id, text: content, x, y, font_size, color});
    };
    const name = seat => {
      const letters = Array.from(state.players?.[seat]?.name || text('table_player', {n: seat + 1}));
      return letters.length > 11 ? letters.slice(0, 10).join('') + '…' : letters.join('');
    };
    const nameSize = seat => Math.min(21, 110 / Array.from(name(seat)).reduce(
      (width, char) => width + (char.codePointAt(0) >= 0x2e80 ? 1 : 0.7), 0));
    const marker = (id, type, x, y) => scene.pieces.push({
      id, type, board: 'table', position: {x, y}, actions: [],
    });
    const addCard = (card, x, y, playable = false) => {
      const id = cardId(card);
      const value = face(card);
      scene.pieces.push({
        id, board: 'table', position: {x, y}, text: value,
        type: [1, 2].includes(suit(card)) ? 'red_card' : 'black_card',
        actions: playable ? ['tap'] : [],
        aria_label: playable ? text('table_play', {card: value}) : value,
      });
    };

    if (winners.length) {
      label('status', text('team_wins', {n: winners[0] % 2 + 1}), 18, 12, 30, teams[winners[0] % 2]);
    } else if (state.status === 'over') {
      label('status', text('board_finished'), 18, 12, 30);
    } else if (Number.isInteger(acting)) {
      label('status', text(active ? 'play_turn' : 'board_wait', {name: name(acting)}), 18, 12, 30);
    }

    for (const team of [0, 1]) {
      const x = 18 + 273 * team;
      const tricks = (view.tricks?.[team] || 0) + (view.tricks?.[team + 2] || 0);
      label('score_' + team, text('team_score', {n: team + 1, score: tricks}), x, 61, 24, teams[team]);
      label('partner_a_' + team, name(team), x, 91, nameSize(team));
      label('partner_b_' + team, name(team + 2), x + 132, 91, nameSize(team + 2));
    }

    const chosen = view.trumps?.[0];
    if (Number.isInteger(chosen)) {
      label('chosen', text('chosen_suit', {suit: SUITS[chosen]}), 18, 131, 24, gold);
    }
    if (view.shown?.length) {
      const low = view.shown.reduce((a, b) => rank(b) < rank(a) ? b : a);
      label('deal', text('exposed_cards'), 305, 122, 17, muted);
      view.shown.forEach((card, index) => {
        label('exposed_' + index, face(card), 309 + 60 * index, 145, 23, card === low ? gold : white);
      });
    }

    const current = view.trick || [];
    const previous = view.last_trick;
    const complete = !current.length && previous;
    const trick = complete ? previous.cards : current;
    if (complete) {
      label('trick', text('trick_won', {n: view.played, name: name(previous.winner)}), 18, 185, 24, gold);
    } else if (Number.isInteger(view.played)) {
      label('trick', text('table_trick', {n: view.played + 1}), 18, 185, 24);
    }

    const firstSeat = trick[0]?.seat ?? acting ?? 0;
    for (let index = 0; index < 4; index++) {
      const x = 74 + 137 * index;
      const seat = (firstSeat + index) % 4;
      const entry = trick[index];
      if (!entry) marker('slot_' + index, 'slot', x, TABLE_Y);
      if (entry && complete && entry.seat === previous.winner) {
        marker('winner_card', 'winner', x, TABLE_Y);
      }
      if (entry) addCard(entry.card, x, TABLE_Y);
      label('seat_' + seat, name(seat), x - 49, 320, nameSize(seat), teams[seat % 2]);
    }

    const hand = view.hand || [];
    const restricted = active && view.played === 0 && current.length === 0 &&
      hand.some(card => suit(card) === chosen && rank(card) === 7);
    if (hand.length && !winners.length) {
      label('hand', text(restricted ? 'first_lead' : 'table_hand', {suit: SUITS[chosen]}), 18, 346, 24, muted);
      hand.forEach((card, index) => {
        const x = BOARD_WIDTH / 2 + (index - (hand.length - 1) / 2) * 108;
        addCard(card, x, HAND_Y, options.has(cardId(card)));
      });
    }

    const move = message.event?.type === 'tap' ? options.get(message.event.id) : undefined;
    return move ? {scene, make_move: move} : {scene};
  },

  getLastMoveAnimations(view, scene) {
    const trick = view.trick?.length ? view.trick : view.last_trick?.cards;
    if (!trick?.length) return [];
    const last = trick[trick.length - 1];
    const piece = scene.pieces.find(item => item.id === cardId(last.card));
    if (!piece) return [];
    return [{
      piece_id: piece.id,
      path: [
        {board: 'table', position: {x: piece.position.x, y: TABLE_Y - 42}},
        {board: 'table', position: piece.position},
      ],
    }];
  },
};
