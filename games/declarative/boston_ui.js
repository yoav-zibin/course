const SUITS = ['♣', '♦', '♥', '♠'];
const GOLD = '#f8d386';
const INK = '#fff5e2';
const MUTED = '#c1dfd3';
const suit = card => Math.floor(card / 13);
const face = card => {
  const rank = card % 13 + 2;
  return (({11: 'J', 12: 'Q', 13: 'K', 14: 'A'})[rank] || rank) + SUITS[suit(card)];
};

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
    const bidding = view.phase === 0;
    const choosingTrump = view.phase === 1;
    const hand = [...(view.hand || [])].sort((a, b) => a - b);
    const options = active ? view.options || [] : [];
    const legalCards = new Map(options.filter(move => move.card !== undefined).map(move => [move.card, move]));
    const actions = new Map();
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, field) => args[field] ?? token);
    const name = seat => {
      const chars = Array.from(state.players?.[seat]?.name || text('table_player', {n: seat + 1}));
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : chars.join('');
    };
    const label = (id, content, x, y, size, color = INK, width = 398) => {
      const length = Math.max(1, Array.from(content).length);
      scene.labels.push({id, text: content, x, y, font_size: Math.min(size, width / (length * 0.61)), color});
    };
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, position, board: 'table', actions: [], ...extra});
    const card = (id, value, position, extra) =>
      piece(id, suit(value) === 1 || suit(value) === 2 ? 'red_card' : 'black_card',
        position, {text: face(value), ...extra});
    const target = (id, content, position, width, height, move) => {
      scene.targets.push({id, board: 'table', position, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}, aria_label: content});
      actions.set(id, move);
    };

    const last = view.last_trick;
    const done = view.tricks.reduce((total, count) => total + count, 0);
    const led = view.table[0]?.card;
    const soloTricks = view.tricks[view.solo];
    const contract = {name: name(view.solo), bid: view.bid, won: soloTricks};
    const status = over ? (view.winners.length === 1 ? 'solo_wins' :
      view.winners.length === 3 ? 'defenders_win' : 'board_finished') :
      active ? 'board_turn' : Number.isInteger(acting) ? 'seat_turn' : 'title';
    label('status', text(status, {name: name(over ? view.winners[0] : acting)}), 16, 14, 31, GOLD);

    let hint;
    if (over) hint = view.bid > 0 ? 'contract_progress' : 'board_finished';
    else if (bidding) hint = active ? 'bid_hint' : 'auction_round';
    else if (choosingTrump) hint = active ? 'trump_hint' : 'trump_wait';
    else if (!active) hint = 'play_wait';
    else if (led === undefined) hint = 'lead_hint';
    else hint = hand.some(value => suit(value) === suit(led)) ? 'follow_hint' : 'void_hint';
    label('hint', text(hint, {...contract, n: done + 1, suit: SUITS[suit(led)]}), 16, 53, 25);

    view.tricks.forEach((count, seat) => {
      const x = 16 + (seat % 2) * 204;
      const y = 92 + Math.floor(seat / 2) * 51;
      const marked = over ? view.winners.includes(seat) : seat === acting;
      label('seat_' + seat, name(seat), x, y, 23, marked ? GOLD : INK, 192);
      label('seat_tricks_' + seat, text(!bidding && seat === view.solo ? 'solo_tricks' : 'seat_tricks',
        {n: count}), x, y + 24, 18, MUTED, 192);
    });

    if (bidding) {
      label('auction', text(view.bid ? 'highest_bid' : 'no_bid', contract), 16, 207, 23, GOLD);
    } else {
      if (!over) label('contract', text('contract_progress', contract), 16, 207, 23, GOLD);
      if (view.trump < SUITS.length) {
        label('trump', text('table_trump', {suit: SUITS[view.trump]}), 16, over ? 207 : 235, 20, MUTED);
      } else if (choosingTrump && view.passes === view.steps) {
        label('all_pass', text('all_pass'), 16, 235, 20, MUTED);
      }
    }

    if (bidding || choosingTrump) {
      options.forEach((move, index) => {
        const position = {x: 51 + (index % 5) * 82, y: 303 + Math.floor(index / 5) * 57};
        const content = bidding ? move.pass ? text('table_pass') : text('table_bid', {n: move.bid}) :
          text('table_trump', {suit: SUITS[move.trump]});
        piece('button_' + index, 'action_button', position, {text: bidding ? move.pass ? content : String(move.bid) : SUITS[move.trump]});
        target('option_' + index, content, position, 78, 52, move);
      });
    } else {
      const showLast = last && view.table.length === 0;
      const entries = showLast ? last.cards : view.table;
      const heading = showLast ? 'last_trick' : over ? 'board_finished' : 'trick_progress';
      label('trick', text(heading, {n: showLast ? done : done + 1}), 16, 267, 21, GOLD);
      entries.forEach((entry, index) => {
        const position = {x: 60 + index * 102, y: 325};
        const player = name(entry.seat);
        if (showLast && entry.seat === last.winner) piece('trick_winner', 'halo', position);
        card('table_' + entry.card, entry.card, position,
          {aria_label: text('played_card', {name: player, card: face(entry.card)})});
        label('played_by_' + index, player, position.x - 36, 370, 17, INK, 86);
      });
      if (last) {
        label('last_winner', text('trick_winner', {name: name(last.winner)}), 16, 395, 21, GOLD);
      }
    }

    if (!over && hand.length) {
      label('hand', text('table_hand'), 16, 428, 22, MUTED);
      hand.forEach((value, index) => {
        const row = Math.floor(index / 5);
        const count = Math.min(5, hand.length - row * 5);
        const position = {x: 215 + ((index % 5) - (count - 1) / 2) * 82, y: 491 + row * 85};
        const move = legalCards.get(value);
        if (move) piece('legal_' + value, 'halo', position);
        card('hand_' + value, value, position,
          {opacity: active && !bidding && !choosingTrump && !move ? 0.55 : 1});
        if (move) target('play_' + value, text('table_play', {card: face(value)}), position, 78, 82, move);
      });
    }

    const move = message.event?.type === 'tap' && actions.get(message.event.id);
    return move ? {scene, make_move: move} : {scene};
  }
};
