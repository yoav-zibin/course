const SUITS = '♠♥♦♣';
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const suitOf = card => Math.floor(card / RANKS.length);
const face = card => RANKS[card % RANKS.length] + SUITS[suitOf(card)];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const scene = {pieces: [], labels: []};
    if (!Array.isArray(view.tricks)) return {scene};

    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = (seat, limit = 13) => {
      const full = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const chars = Array.from(full);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : full;
    };
    const gold = '#ffdc91', mint = '#d3ede0';
    const label = (id, content, x, y, font_size = 19, color = '#fff5df') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const moves = new Map();
    const piece = (id, type, x, y, props = {}, move = null) => {
      scene.pieces.push({id, board: 'table', type, position: {x, y}, actions: move ? ['tap'] : [], ...props});
      if (move) moves.set(id, move);
    };
    const card = (value, x, y, {move, winner, dimmed} = {}) => {
      if (move || winner) piece('halo_' + value, 'halo', x, y);
      const red = [1, 2].includes(suitOf(value));
      piece('card_' + value, red ? 'red_card' : 'black_card', x, y, {
        text: face(value),
        aria_label: move ? text('table_play', {card: face(value)}) : face(value),
        opacity: dimmed ? 0.55 : 1,
      }, move);
    };

    const actor = state.turn_of_player_indices?.[0];
    const over = view.over || state.status === 'over';
    const active = !over && !state.replay && state.status === 'ongoing' &&
      Number.isInteger(actor) && actor === state.acting_for_player_index;
    const options = active ? view.options : [];
    const bidding = view.phase === 'auction';
    const choosing = view.phase === 'pick';
    const teamTricks = [0, 1].map(team => view.tricks[team] + view.tricks[team + 2]);
    const status = over ? text(Number.isInteger(view.winner) ? 'tn_team_wins' : 'board_finished', {n: view.winner + 1}) :
      active ? text('board_turn') : Number.isInteger(actor) ? text('board_wait', {name: name(actor)}) : text('title');
    label('status', status, 14, 10, 24, gold);

    teamTricks.forEach((total, team) => {
      const x = 14 + team * 208;
      label('team_' + team, text('tn_team', {n: team + 1, total}), x, 47, 18, mint);
      for (const seat of [team, team + 2]) {
        const y = seat >= 2 ? 110 : 79;
        const focused = over ? team === view.winner : seat === actor;
        piece('seat_panel_' + seat, focused ? 'active_panel' : 'panel', x + 98, y + 12);
        const own = seat === view.your_seat;
        const player = own ? text('tn_you', {name: name(seat, 10)}) : name(seat, 11);
        label('seat_' + seat, player, x + 6, y + 3, 16, focused ? gold : undefined);
        if (bidding && (view.mask & (1 << seat))) {
          label('passed_' + seat, text('tn_passed'), x + 136, y + 5, 13, mint);
        }
      }
    });

    if (bidding || choosing) {
      label('phase', text(bidding ? 'tn_auction' : 'tn_choose'), 14, 149, 21);
      if (view.bid > 0) {
        label('bid', text('tn_standing', {name: name(view.bidder), n: view.bid}), 14, 181, 19, gold);
      }
      if (active && bidding) {
        const canPass = options.some(move => move.bid === 0);
        label('prompt', text(view.bid === 13 ? 'tn_bid_max' : canPass ? 'tn_bid_or_pass' : 'tn_bid_required'), 14, 211, 18, mint);
        for (const move of options) {
          if (move.bid === 0) {
            piece('pass', 'pass_button', 220, 344, {text: text('table_pass')}, move);
          } else {
            piece('bid_' + move.bid, 'choice', 40 + (move.bid - 7) * 60, 274, {
              text: String(move.bid), aria_label: text('table_bid', {n: move.bid}),
            }, move);
          }
        }
      }
      if (active && choosing) {
        for (const move of options) {
          const suit = SUITS[move.trump];
          piece('trump_' + move.trump, 'choice', 58 + move.trump * 108, 274, {
            text: suit, aria_label: text('table_trump', {suit}),
          }, move);
        }
      }
    } else {
      const team = view.bidder % 2;
      const args = {n: team + 1, bid: view.bid, total: teamTricks[team], suit: SUITS[view.trump]};
      label('contract', text('tn_contract', args), 14, 149, 20, gold);
      const completed = teamTricks[0] + teamTricks[1];
      const current = view.trick;
      const previous = view.last_trick || [];
      const showingPrevious = !current.length && previous.length > 0;
      const lead = current.length ? suitOf(current[0].c) : null;
      const follows = lead !== null && view.your_hand.some(value => suitOf(value) === lead);
      if (over) {
        label('prompt', text(teamTricks[team] >= view.bid ? 'tn_made' : 'tn_set', args), 14, 181, 18, mint);
      } else if (active) {
        label('prompt', text(lead === null ? 'tn_lead' : follows ? 'tn_follow' : 'tn_void',
          {suit: SUITS[lead]}), 14, 181, 18, mint);
      } else if (lead !== null) {
        label('prompt', text('tn_led', {suit: SUITS[lead]}), 14, 181, 18, mint);
      }
      const trickNumber = completed + (showingPrevious || over ? 0 : 1);
      label('trick', text(showingPrevious ? 'tn_previous' : 'table_trick', {n: trickNumber}), 14, 211, 18, mint);
      const shown = showingPrevious ? previous : current;
      shown.forEach(({p, c}, index) => {
        const x = 55 + index * 110;
        card(c, x, 277, {winner: showingPrevious && p === view.leader});
        label('played_' + p, name(p, 9), x - 33, 318, 15);
      });
      if (previous.length) {
        label('last_winner', text('tn_took', {name: name(view.leader), n: completed}), 14, 348, 18, gold);
      }
    }

    if (view.your_hand.length) {
      label('hand', text('table_hand'), 14, 382, 18, mint);
      const playable = new Map(options.filter(move => move.card !== undefined).map(move => [move.card, move]));
      view.your_hand.forEach((value, index) => {
        const row = Math.floor(index / 7);
        const count = Math.min(7, view.your_hand.length - row * 7);
        const x = 220 + (index % 7 - (count - 1) / 2) * 61;
        const move = playable.get(value);
        card(value, x, 441 + row * 78, {move, dimmed: active && !bidding && !choosing && !move});
      });
    }
    const move = message.event?.type === 'tap' ? moves.get(message.event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
