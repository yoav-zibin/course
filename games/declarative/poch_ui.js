const SUITS = ['♣', '♦', '♥', '♠'];
const RANKS = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const face = card => RANKS[card % 8] + SUITS[Math.floor(card / 8)];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const scene = {pieces: [], labels: [], controls: []};
    if (!view.coins) return {scene};

    const words = {...WORDS, ...state.strings};
    const text = (key, args) => words[key].replace(/\{(\w+)\}/g, (match, name) => args[name] ?? match);
    const player = (seat, limit = 12) => {
      const name = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const characters = Array.from(name);
      return characters.length <= limit ? name : characters.slice(0, limit - 1).join('') + '…';
    };
    const gold = '#ffdd8e';
    const mint = '#cbe7df';
    const label = (id, content, x, y, font_size = 18, color = '#fff5df') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const actions = new Map();
    const piece = (id, type, x, y, properties = {}) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, actions: [], ...properties});
    const card = (value, x, y, move, muted = false) => {
      const id = 'card_' + value;
      if (move) {
        actions.set(id, move);
        piece('highlight_' + value, 'halo', x, y);
      }
      piece(id, [1, 2].includes(Math.floor(value / 8)) ? 'red_card' : 'black_card', x, y, {
        text: face(value),
        aria_label: move ? text('table_play', {card: face(value)}) : face(value),
        actions: move ? ['tap'] : [],
        opacity: muted ? 0.66 : 1,
      });
    };
    const over = state.status === 'over' || view.winners.length > 0;
    const actor = state.turn_of_player_indices?.[0];
    const active = !over && !state.replay && state.status === 'ongoing' &&
      Number.isInteger(actor) && state.acting_for_player_index === actor;
    const choices = active ? view.choices : [];
    const plays = new Map(choices.filter(move => move.card !== undefined).map(move => [move.card, move]));
    const bid = choices.find(move => move.bid);
    const bidding = view.phase === 0;
    const hand = [...view.hand].sort((a, b) => a - b);
    const n = view.coins.length;
    const lastPlayer = (view.seat + n - view.passed - 1) % n;
    const winner = view.winners[0];

    label('phase', over ? words.poch_result : bidding ? words.poch_bid_phase : words.poch_shed_phase, 16, 12, 20, mint);
    const status = over ? view.winners.length > 1 ? words.poch_tie :
      winner === undefined ? words.board_finished : text('board_wins', {name: player(winner)}) :
      state.replay ? words.poch_replay : active ? words.board_turn :
      Number.isInteger(actor) ? text('board_wait', {name: player(actor)}) : '';
    if (status) label('status', status, 16, 39, 25, gold);

    view.coins.forEach((coins, seat) => {
      const x = 16 + seat % 2 * 202;
      const y = 80 + Math.floor(seat / 2) * 37;
      const focused = over ? view.winners.includes(seat) : actor === seat;
      piece('seat_' + seat, focused ? 'active_seat' : 'seat_panel', x + 93, y + 14);
      const name = seat === (state.acting_for_player_index ?? state.my_player_index) ?
        words.poch_you : player(seat, 10);
      label('seat_name_' + seat, name, x + 8, y + 4, 18);
      label('score_' + seat, String(coins), x + 151, y + 4, 18, focused ? gold : mint);
    });
    label('pay_suit', text('poch_pay_suit', {suit: SUITS[view.trump]}), 18, 198, 19, mint);

    let detail;
    let hint;
    if (bidding) {
      detail = text('poch_bid_pool', {n: view.bids.length});
      hint = active ? bid ? words.poch_bid_hint : words.poch_no_pair : words.poch_rewards;
    } else if (view.last < 0) {
      detail = view.bids.length ? text('poch_bid_winner', {name: player(view.bids[0])}) : words.poch_no_bids;
      hint = words.poch_lead;
    } else {
      detail = text(over ? 'poch_went_out' : 'poch_played', {name: player(lastPlayer, 9)});
      card(view.last, 348, 277);
      if (over) hint = words.poch_coin_goal;
      else if (active && !plays.size) {
        hint = view.last % 8 === 7 ? words.poch_run_ended : text('poch_missing', {card: face(view.last + 1)});
      } else if (active && view.last % 8 !== 7 && plays.has(view.last + 1)) {
        hint = text('poch_follow', {card: face(view.last + 1)});
      } else if (active) hint = words.poch_lead;
      else if (view.passed > 0) hint = text('poch_passes', {n: view.passed});
    }
    if (detail) label('feedback', detail, 18, 245, 19, gold);
    if (hint) label('hint', hint, 18, 282, 17, mint);

    if (hand.length) label('hand', words.table_hand, 18, 335, 19, mint);
    hand.forEach((value, i) => {
      const row = Math.floor(i / 5);
      const count = Math.min(5, hand.length - row * 5);
      card(value, 210 + (i % 5 - (count - 1) / 2) * 76, 398 + row * 82,
        plays.get(value), active && plays.size > 0 && !plays.has(value));
    });
    for (const move of choices.filter(move => move.card === undefined)) {
      const id = move.bid ? 'bid' : 'pass';
      const title = move.bid ? words.poch_bid_one : bidding ? words.poch_skip_bid : words.table_pass;
      scene.controls.push({id, label: title, kind: 'button'});
      actions.set(id, move);
    }
    const move = active && message.event?.type === 'tap' ? actions.get(message.event.id) : null;
    return move ? {scene, make_move: move} : {scene};
  }
};
