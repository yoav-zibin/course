const SUITS = '♣♦♥♠';
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const suitOf = card => Math.floor(card / 13);
const face = card => RANKS[card % 13] + SUITS[suitOf(card)];
const HAND_SIZE = 7;

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const scene = {pieces: [], labels: []};
    if (!Array.isArray(view.bids)) return {scene};

    const actor = state.turn_of_player_indices?.[0];
    const over = view.over || state.status === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay &&
      Number.isInteger(actor) && actor === state.acting_for_player_index;
    const bidding = view.phase === 'bid';
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = (seat, limit = 15) => {
      const full = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const chars = Array.from(full);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : full;
    };
    const cream = '#fff5df', gold = '#ffdb8f', mint = '#c7e3d6';
    const label = (id, value, x, y, font_size = 17, color = cream) =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, x, y, props = {}) =>
      scene.pieces.push({id, board: 'table', type, position: {x, y}, actions: [], ...props});

    const actions = new Map();
    const cards = new Map();
    const bids = new Map();
    for (const move of active ? view.choices || [] : []) {
      if (move.card !== undefined) cards.set(move.card, move);
      if (move.bid !== undefined) bids.set(move.bid, move);
    }
    const card = (value, x, y, {move, winning, dim} = {}) => {
      const id = 'card_' + value;
      if (move) actions.set(id, move);
      const type = [1, 2].includes(suitOf(value)) ? 'red_card' : 'black_card';
      if (winning || move) piece('halo_' + value, 'halo', x, y);
      piece(id, type, x, y, {
        text: face(value),
        aria_label: move ? text('table_play', {card: face(value)}) : face(value),
        actions: move ? ['tap'] : [],
        opacity: dim ? 0.52 : 1,
      });
    };

    const winner = Number.isInteger(view.winner) ? view.winner : null;
    const status = over ? winner !== null ? text('board_wins', {name: name(winner)}) :
      text(view.draw ? 'board_draw' : 'board_finished') : active ? text('board_turn') :
      Number.isInteger(actor) ? text('board_wait', {name: name(actor)}) : text('title');
    label('status', status, 14, 10, 24, gold);
    if (view.upcard != null) {
      label('trump', text('table_trump', {suit: SUITS[view.trump]}) + ' · ' + face(view.upcard), 14, 42, 17, mint);
    }

    view.bids.forEach((bid, seat) => {
      const column = seat % 2, row = Math.floor(seat / 2);
      const x = 14 + column * 190, y = 72 + row * 53;
      const focused = over ? seat === winner : seat === actor;
      piece('player_panel_' + seat, focused ? 'active_panel' : 'panel', x + 89, y + 22);
      const suffix = seat === view.your_seat ? text('oh_you', {name: name(seat, 10)}) : name(seat, 14);
      label('player_' + seat, suffix, x + 6, y + 2, 16, focused ? gold : cream);
      const stats = over ? text('oh_points', {bid, won: view.tricks_won[seat], points: view.scores[seat]}) :
        text('oh_tally', {bid: bid ?? '—', won: view.tricks_won[seat]});
      label('tally_' + seat, stats, x + 6, y + 23, 14, mint);
    });

    if (bidding) {
      if (active) {
        label('prompt', text('oh_bid_prompt'), 14, 180, 19);
        const forbidden = Array.from({length: HAND_SIZE + 1}, (_, n) => n).find(n => !bids.has(n));
        if (forbidden !== undefined) label('hook', text('oh_hook', {n: forbidden}), 14, 205, 16, gold);
        for (let n = 0; n <= HAND_SIZE; n += 1) {
          const id = 'bid_' + n;
          const move = bids.get(n);
          if (move) actions.set(id, move);
          piece(id, move ? 'bid' : 'blocked_bid', 40 + n * 45, 256, {
            text: String(n), aria_label: text(move ? 'table_bid' : 'oh_blocked_bid', {n}),
            actions: move ? ['tap'] : [],
          });
        }
      } else {
        label('prompt', text('oh_bidding'), 14, 180, 19);
      }
      label('bid_total', text('oh_bid_total', {n: view.bids.reduce((total, bid) => total + (bid ?? 0), 0)}),
        14, 295, 17, mint);
    } else {
      const current = view.trick || [];
      const previous = view.last_trick || [];
      const completed = view.tricks_won.reduce((total, won) => total + won, 0);
      const lastWinner = previous.length ? (current[0]?.seat ?? view.seat) : null;
      const lead = current.length ? suitOf(current[0].card) : null;
      const prompt = over ? text('oh_final') : active ?
        lead === null ? text('oh_lead') :
          view.your_hand.some(value => suitOf(value) === lead) ?
            text('oh_follow', {suit: SUITS[lead]}) : text('oh_void', {suit: SUITS[lead]}) :
        text('oh_trick_progress', {n: completed + 1});
      label('prompt', prompt, 14, 180, 19);

      const shown = current.length ? current : previous;
      if (shown.length) {
        const trick = text(current.length ? 'oh_trick_progress' : 'oh_previous', {n: completed + Number(current.length > 0)});
        label('trick', trick, 14, 207, 16, mint);
        shown.forEach(({card: value, seat}, index) => {
          const x = 55 + index * 95;
          card(value, x, 266, {winning: !current.length && seat === lastWinner});
          label('played_' + seat, name(seat, 9), x - 34, 305, 14);
        });
      }
      if (lastWinner !== null) label('last_winner', text('oh_took', {name: name(lastWinner), n: completed}), 14, 331, 17, gold);
    }

    if (view.your_hand?.length) {
      label('hand', text('table_hand'), 14, 368, 19, mint);
      view.your_hand.forEach((value, index) => {
        const move = cards.get(value);
        card(value, 55 + index % 4 * 95, 432 + Math.floor(index / 4) * 85,
          {move, dim: active && !bidding && !move});
      });
    }
    const move = message.event?.type === 'tap' ? actions.get(message.event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
