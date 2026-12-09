const SUITS = ['♣', '♦', '♥', '♠'];
const GOLD = '#f8d386';
const INK = '#fff5e2';
const MUTED = '#bcdcd0';
const suit = card => Math.floor(card / 13);
const rank = card => card % 13 + 2;
const face = card => (({11: 'J', 12: 'Q', 13: 'K', 14: 'A'})[rank(card)] || rank(card)) + SUITS[suit(card)];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const scene = {pieces: [], labels: [], targets: []};
    if (!Number.isInteger(view.phase)) return {scene};

    const acting = state.turn_of_player_indices?.[0];
    const over = state.status === 'over' || view.winners.length > 0;
    const active = state.status === 'ongoing' && !over && !state.replay &&
      Number.isInteger(acting) && acting === state.acting_for_player_index;
    const discard = view.phase === 0;
    const options = new Map((active ? view.options : []).map(move => [move.card ?? move.discard, move]));
    const hand = [...view.hand].sort((a, b) => a - b);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, key) => args[key]);
    const name = seat => {
      const chars = Array.from(state.players?.[seat]?.name || text('table_player', {n: seat + 1}));
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : chars.join('');
    };
    const label = (id, content, x, y, size, color = INK, width = 400) => {
      const length = Math.max(1, Array.from(content).length);
      scene.labels.push({id, text: content, x, y, font_size: Math.min(size, width / (length * 0.61)), color});
    };
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, board: 'table', position, actions: [], ...extra});
    const card = (id, value, position, extra) => {
      const red = suit(value) === 1 || suit(value) === 2;
      piece(id, red ? 'red_card' : 'black_card', position, {text: face(value), ...extra});
    };

    if (over) {
      const winner = view.winners[0];
      const score = view.scores[winner];
      const swept = view.tricks[winner] === 11;
      label('status', text(view.winners.length === 1 ? 'board_wins' :
        view.winners.length > 1 ? 'board_draw' : 'board_finished', {name: name(winner)}), 16, 14, 31, GOLD);
      if (view.winners.length) {
        label('guidance', text(swept ? 'sweep' : view.winners.length > 1 ? 'tied_low' : 'lowest', {n: score}),
          16, 51, 23);
      }
    } else {
      const led = view.trick[0]?.card;
      const ledSuit = led === undefined ? null : suit(led);
      const n = discard ? view.discards_left : view.played + 1;
      label('status', text(active ? 'board_turn' : Number.isInteger(acting) ? 'seat_turn' : 'title',
        {name: name(acting)}), 16, 14, 30, GOLD);
      const hint = discard ? (active ? 'discard_hint' : 'discard_wait') :
        !active ? 'table_trick' : ledSuit === null ? 'lead_hint' :
          hand.some(value => suit(value) === ledSuit) ? 'follow_hint' : 'void_hint';
      label('guidance', text(hint, {n, suit: SUITS[ledSuit]}), 16, 51, 24);
    }

    view.scores.forEach((score, seat) => {
      const x = 16 + (seat % 2) * 210;
      const y = 89 + Math.floor(seat / 2) * 62;
      const marked = over ? view.winners.includes(seat) : seat === acting;
      label('seat_' + seat, name(seat), x, y, 23, marked ? GOLD : INK, 197);
      label('score_' + seat, text('seat_score', {score, tricks: view.tricks[seat]}), x, y + 27, 18, MUTED, 197);
    });

    const last = view.last_trick;
    const showLast = last && view.trick.length === 0;
    if (!discard) {
      const tableHeading = showLast ? text('last_trick', {n: view.played}) :
        text('table_trick', {n: view.played + 1});
      label('trick', tableHeading, 16, 217, 22, GOLD);
      const entries = showLast ? last.cards : view.trick;
      for (const [index, entry] of entries.entries()) {
        const position = {x: 65 + index * 102, y: 288};
        const player = name(entry.seat);
        if (showLast && entry.seat === last.winner) piece('winning_card', 'halo', position);
        card('table_' + entry.card, entry.card, position,
          {aria_label: text('played_card', {name: player, card: face(entry.card)})});
        label('played_by_' + index, player, position.x - 37, 329, 17, INK, 88);
      }
      if (last) {
        const result = text('trick_result', {name: name(last.winner), n: last.penalty});
        label('result', result, 16, 355, 21, GOLD);
        if (!showLast) {
          label('last_cards', last.cards.map(entry => face(entry.card)).join('  '), 16, 381, 19, MUTED);
        }
      }
    }

    if (!over && hand.length) {
      const handY = discard ? 266 : 467;
      label('hand', text('table_hand'), 16, handY - 66, 22, MUTED);
      label('values', text('penalty_values'), 215, handY - 66, 20, MUTED, 190);
      hand.forEach((value, index) => {
        const row = Math.floor(index / 5);
        const count = Math.min(5, hand.length - row * 5);
        const position = {x: 215 + ((index % 5) - (count - 1) / 2) * 82, y: handY + row * 82};
        const legal = options.has(value);
        const aria = text(discard ? 'table_discard' : 'table_play', {card: face(value)});
        if (legal) piece('legal_' + value, 'halo', position);
        card('hand_' + value, value, position, {opacity: active && !legal ? 0.56 : 1});
        if (legal) scene.targets.push({id: 'play_' + value, board: 'table', position, color: '#00000000',
          hit_area: {x: -39, y: -39, width: 78, height: 78}, aria_label: aria});
      });
    }

    const tap = message.event?.type === 'tap' && /^play_(\d+)$/.exec(message.event.id);
    const move = tap && options.get(Number(tap[1]));
    return move ? {scene, make_move: move} : {scene};
  }
};
