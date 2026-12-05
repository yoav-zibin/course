const SUITS = ['♣', '♦', '♥', '♠'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const actions = new Map();
    const words = {...WORDS, ...state.strings};
    const text = (key, values = {}) =>
      words[key].replace(/\{(\w+)\}/g, (token, field) => values[field] ?? token);
    const name = (seat, limit = 10) => {
      const chars = Array.from(state.players?.[seat]?.name || text('table_player', {n: seat + 1}));
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : chars.join('');
    };
    const label = (id, value, x, y, font_size = 16, color = '#f5eedc') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const gold = '#ffdc91';
    const mint = '#bce8dc';
    const face = value => value === 52 ? '★' : RANKS[value % 13] + SUITS[Math.floor(value / 13)];
    const card = (value, x, y, move, winner = false) => {
      const position = {x, y};
      const type = value === 52 ? 'joker_card' : [1, 2].includes(Math.floor(value / 13)) ? 'red_card' : 'black_card';
      if (move || winner) scene.pieces.push({id: 'rim_' + value, board: 'table', type: 'halo', position, actions: []});
      scene.pieces.push({id: 'card_' + value, board: 'table', type, position, text: face(value), actions: []});
      if (!move) return;
      const id = 'choose_' + value;
      scene.targets.push({
        id, board: 'table', position, color: '#ffffff00',
        hit_shape: {kind: 'polygon', points: [{x: -25, y: -29}, {x: 25, y: -29}, {x: 25, y: 29}, {x: -25, y: 29}]},
        aria_label: text(move.discard === undefined ? 'table_play' : 'table_discard',
          {card: value === 52 ? text('joker') : face(value)}),
      });
      actions.set(id, move);
    };

    if (!Array.isArray(view.tricks)) return {scene};

    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && Number.isInteger(seat) && turn === seat;
    const options = active ? view.options : [];
    const hand = [...(view.hand || [])].sort((a, b) => a - b);
    const winner = view.winners?.[0];
    const winTeam = winner % 2 + 1;
    const trump = SUITS[view.trump];
    const trickCount = view.tricks[0] + view.tricks[1];
    const showingLast = !view.table.length && view.last_trick;
    const cards = showingLast ? view.last_trick.cards : view.table;

    if (over) {
      label('status', winner === undefined ? text('board_finished') : text('team_wins', {n: winTeam}), 12, 9, 21, gold);
    } else if (state.replay) {
      label('status', text('replay'), 12, 9, 21, gold);
    } else if (Number.isInteger(turn)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: name(turn, 18)}), 12, 9, 21, gold);
    }

    for (const team of [0, 1]) {
      const x = 12 + team * 190;
      const color = (!over && turn % 2 === team) || (over && winTeam === team + 1) ? gold : mint;
      label('team_' + team, text('team_tricks', {n: team + 1, count: view.tricks[team]}), x, 45, 17, color);
      for (const member of [team, team + 2]) {
        label('seat_' + member, name(member, 15), x, member === team ? 68 : 88, 15,
          !over && turn === member ? gold : mint);
      }
    }

    if (view.phase === 0) {
      label('phase', text('auction'), 12, 121, 20, gold);
      label('auction_bid', view.bid ? text('high_bid', {bid: view.bid, name: name(view.solo, 16)})
        : text('no_bid'), 12, 151);
      if (view.last_bid?.bid === 0) {
        label('auction_pass', text('passed', {name: name(view.last_bid.seat, 16)}), 12, 175, 16, mint);
      }
    } else {
      const team = view.solo % 2 + 1;
      label('phase', text('contract', {team, bid: view.bid}), 12, 121, 19, gold);
      if (trump) label('trump', text('table_trump', {suit: trump}), 276, 123, 16, gold);
      if (view.phase === 1) {
        label('choose_trump', text('choose_trump'), 12, 151);
        if (view.passes === 4) label('all_passed', text('all_passed'), 12, 175, 15, mint);
      } else if (view.phase === 3) {
        label('kitty', text('kitty'), 12, 151);
      } else {
        label('trick', text(showingLast ? 'trick_won' : 'table_trick', showingLast
          ? {n: trickCount, name: name(view.last_trick.winner, 14)} : {n: trickCount + 1}), 12, 150, 16, mint);
        const latest = cards[cards.length - 1];
        for (const entry of cards) {
          const x = 49 + entry.seat * 98;
          card(entry.card, x, 201, null, showingLast && entry.seat === view.last_trick.winner);
          label('played_' + entry.seat, name(entry.seat, 9), x - 38, 233, 13, entry === latest ? gold : mint);
        }
      }
    }

    if (over && winner !== undefined) {
      label('result', text(view.winners.includes(view.solo) ? 'contract_made' : 'contract_set',
        {won: view.tricks[view.solo % 2], bid: view.bid}), 12, 268, 18, gold);
    } else if (hand.length) {
      let prompt = text('table_hand');
      if (active && view.phase === 0) prompt = text('bid_or_pass');
      if (active && view.phase === 3) prompt = text('discard_left', {n: hand.length - 10});
      if (active && view.phase === 2) {
        prompt = view.lead_suit === undefined ? text('lead') : text('follow', {suit: SUITS[view.lead_suit]});
      }
      label('hand', prompt, 12, 256, 16, mint);
      const permitted = new Map(options.map(move => [move.card ?? move.discard, move]));
      hand.forEach((value, i) => {
        const row = Math.floor(i / 7);
        const count = Math.min(7, hand.length - row * 7);
        card(value, 196 + (i % 7 - (count - 1) / 2) * 54, 308 + row * 62, permitted.get(value));
      });
    }

    for (const move of options) {
      if (move.card !== undefined || move.discard !== undefined) continue;
      const id = move.pass ? 'pass' : move.bid ? 'bid_' + move.bid : 'trump_' + move.trump;
      const value = move.pass ? text('table_pass') : move.bid ? text('table_bid', {n: move.bid})
        : text('table_trump', {suit: SUITS[move.trump]});
      scene.controls.push({id, kind: 'button', label: value});
      actions.set(id, move);
    }

    const move = message.event?.type === 'tap' ? actions.get(message.event.id) : undefined;
    return move ? {scene, make_move: move} : {scene};
  }
};
