const SUITS = ['♣', '♦', '♥', '♠'];
const RANKS = ['10', 'J', 'Q', 'K', 'A'];
const suit = card => Math.floor(card / 13);

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const acting = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(acting) && acting === state.acting_for_player_index;
    const over = state.status === 'over';
    const bidding = view.phase === 0;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const playerName = (seat, limit = 14) => {
      const name = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const chars = Array.from(name);
      return chars.length <= limit ? name : chars.slice(0, limit - 1).join('') + '…';
    };

    const scene = {pieces: [], controls: [], labels: []};
    const moves = new Map();
    const options = active ? view.options || [] : [];
    const legal = new Map(options.filter(move => move.card !== undefined).map(move => [move.card, move]));
    const gold = '#ffda8a';
    const label = (id, content, x, y, font_size = 20, color = '#f5eedc') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const card = (value, x, y, scale, move) => {
      const id = 'card_' + value;
      const position = {x, y};
      const face = RANKS[value % 13 - 8] + SUITS[suit(value)];
      if (move) {
        scene.pieces.push({id: 'halo_' + value, board: 'table', type: 'halo', position, actions: []});
        moves.set(id, move);
      }
      scene.pieces.push({id, board: 'table', type: suit(value) === 0 || suit(value) === 3 ? 'black_card' : 'red_card',
        position, scale, text: face, z: 1, actions: move ? ['tap'] : [],
        aria_label: move ? text('table_play', {card: face}) : face});
    };

    if (over) {
      const winners = view.winners || [];
      const status = winners.includes(view.solo) ? text('board_wins', {name: playerName(view.solo)}) :
        winners.length ? text('zwik_defenders') : text('board_finished');
      label('status', status, 18, 13, 25, gold);
    } else if (Number.isInteger(acting)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: playerName(acting)}),
        18, 13, 25, gold);
    }

    const tricks = view.tricks || [];
    const completed = tricks.reduce((total, count) => total + count, 0);
    const current = view.table || [];
    const last = view.last_trick;
    if (bidding) {
      label('phase', view.bid ? text('zwik_high_bid', {name: playerName(view.solo), n: view.bid}) : text('zwik_no_bid'),
        18, 51);
    } else if (view.bid) {
      label('phase', text('zwik_contract', {name: playerName(view.solo), won: tricks[view.solo], n: view.bid}), 18, 51);
      if (completed === 0 && view.passes === tricks.length) {
        label('forced', text('zwik_all_pass'), 18, 77, 17);
      }
    }
    if (Number.isInteger(view.trump)) {
      label('trump', text('table_trump', {suit: SUITS[view.trump]}), 18, 104, 21, gold);
      if (view.up >= 0) card(view.up, 451, 64, 0.84);
    }

    if (tricks.length) {
      label('tricks_won', text('zwik_tricks_won'), 18, 142, 18, '#c7e3d6');
      tricks.forEach((count, seat) => {
        const x = 18 + (seat % 3) * 162;
        const y = 169 + Math.floor(seat / 3) * 24;
        label('score_' + seat, `${playerName(seat, 10)} · ${count}`, x, y, 17, acting === seat ? gold : undefined);
      });
    }

    const reviewing = !current.length && last;
    const shown = reviewing ? last.cards : current;
    if (!bidding && (!over || reviewing)) {
      label('trick', text(reviewing ? 'zwik_last_trick' : 'table_trick',
        {n: reviewing ? completed : completed + 1}), 20, 231, 19);
    }
    if (bidding && active) label('bid_hint', text('zwik_bid_hint'), 20, 231, 18);
    shown.forEach((entry, index) => {
      const x = 250 + (index - (shown.length - 1) / 2) * 94;
      card(entry.card, x, 307, 0.9);
      label('played_' + entry.seat, playerName(entry.seat, 8), x - 34, 353, 15,
        reviewing && entry.seat === last.winner ? gold : undefined);
    });
    if (last) {
      label('feedback', text('zwik_took_trick', {name: playerName(last.winner), n: completed}),
        18, 389, 19, gold);
    }

    const hand = view.hand || [];
    if (hand.length) {
      let hint = text('table_hand');
      if (active && !bidding) {
        const lead = current.length ? suit(current[0].card) : null;
        const canFollow = hand.some(value => suit(value) === lead);
        const canTrump = hand.some(value => suit(value) === view.trump);
        const highTrump = Math.max(-1, ...current.filter(entry => suit(entry.card) === view.trump)
          .map(entry => entry.card));
        hint = lead === null ? text('zwik_lead') :
          canFollow ? text('zwik_follow', {suit: SUITS[lead]}) :
          canTrump ? text(highTrump >= 0 && [...legal.keys()].every(value => value > highTrump)
            ? 'zwik_overtrump' : 'zwik_play_trump', {suit: SUITS[view.trump]}) : text('zwik_discard');
      }
      label('hand', hint, 18, 427, 20, '#d8f0e6');
      hand.forEach((value, index) => card(value, 250 + (index - (hand.length - 1) / 2) * 106,
        500, 1, legal.get(value)));
    }

    if (bidding) {
      for (const move of options) {
        const id = move.pass ? 'pass' : 'bid_' + move.bid;
        const label = move.pass ? text('table_pass') : text('table_bid', {n: move.bid});
        scene.controls.push({id, label, kind: 'button'});
        moves.set(id, move);
      }
    }

    const move = message.event?.type === 'tap' ? moves.get(message.event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
