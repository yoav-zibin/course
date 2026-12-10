const SUITS = ['♣', '♦', '♥', '♠'];
const RANKS = '23456789TJQKA';
const CONTRACTS = ['Brändl', 'Brand', 'Bettel', 'Mord', 'Herrenmord'];
const TRICK_TARGETS = [3, 4, 0, 7, 7];
const GOLD = '#f6d187';
const MUTED = '#c7e3d6';

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const players = state.players || [];
    const acting = state.turn_of_player_indices?.[0];
    const over = state.status === 'over' || !!view.winners?.length;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      Number.isInteger(acting) && acting === state.acting_for_player_index;
    const options = active ? view.options || [] : [];
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const name = (seat, limit = 14) => {
      const chars = Array.from(players[seat]?.name || text('table_player', {n: seat + 1}));
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : chars.join('');
    };
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const moves = new Map();
    const label = (id, value, x, y, font_size = 20, color = '#f8f1e0') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position, props = {}) =>
      scene.pieces.push({id, type, board: 'table', position, actions: [], ...props});
    const contract = bid => {
      const n = TRICK_TARGETS[bid - 1];
      const key = bid < 3 ? 'brandeln_minimum' : bid === 4 ? 'brandeln_exact' : 'brandeln_no_trump';
      return CONTRACTS[bid - 1] + ' · ' + text(key, {n});
    };
    const legal = new Map(options.filter(move => move.card !== undefined).map(move => [move.card, move]));
    const card = (value, x, y, {playable, dimmed} = {}) => {
      const suit = Math.floor(value / 13);
      const rank = RANKS[value % 13];
      const face = (rank === 'T' ? '10' : rank) + SUITS[suit];
      const position = {x, y};
      if (playable) piece('halo_' + value, 'halo', position);
      piece('card_' + value, suit === 1 || suit === 2 ? 'red_card' : 'black_card', position,
        {text: face, opacity: dimmed ? 0.63 : 1});
      if (playable) {
        const id = 'play_' + value;
        scene.targets.push({id, board: 'table', position,
          hit_area: {x: -43, y: -37, width: 86, height: 74},
          color: '#00000000', aria_label: text('table_play', {card: face})});
        moves.set(id, legal.get(value));
      }
    };

    const solo = view.solo;
    const bidding = view.phase === 0;
    const choosingTrump = view.phase === 1;
    if (over) {
      const key = view.winners?.includes(solo) ? 'brandeln_made' : 'brandeln_defenders';
      label('status', view.winners?.length ? text(key, {name: name(solo)}) : text('board_finished'), 16, 12, 24, GOLD);
    } else if (Number.isInteger(acting)) {
      const key = !active ? 'board_wait' : bidding ? 'brandeln_bid' :
        choosingTrump ? 'brandeln_choose_trump' : 'brandeln_play';
      label('status', text(key, {name: name(acting)}), 16, 12, 24, GOLD);
    }

    if (view.bid > 0) {
      label('contract', contract(view.bid), 16, 48, 22);
      const role = bidding ? 'brandeln_high_bidder' : 'brandeln_soloist';
      label('soloist', text(role, {name: name(solo)}), 16, 78, 19, MUTED);
    } else if (bidding) {
      label('opening', text('brandeln_opening'), 16, 48, 20);
    }
    if (view.phase === 2) {
      const trump = view.trump >= 0 ? text('table_trump', {suit: SUITS[view.trump]}) : text('table_no_trump');
      label('trump', trump, 300, 78, 19, GOLD);
    }
    if (!bidding) {
      players.forEach((_, seat) => {
        const color = over ? view.winners?.includes(seat) : seat === acting;
        label('score_' + seat, name(seat, 12) + ' · ' + (view.scores?.[seat] ?? 0),
          16 + (seat % 2) * 207, 108 + Math.floor(seat / 2) * 26, 20, color ? GOLD : MUTED);
      });
    }

    const current = view.trick || [];
    const last = view.last_trick;
    const completed = (view.scores || []).reduce((sum, n) => sum + n, 0);
    const showLast = !current.length && last;
    if (view.phase === 2) {
      label('trick', showLast ? text('brandeln_last', {name: name(last.winner)}) :
        over ? text('board_finished') : text('table_trick', {n: completed + 1}), 24, 179, 20, GOLD);
    }
    const table = showLast ? last.cards : current;
    table.forEach((entry, i) => {
      const x = 67 + i * 102;
      card(entry.card, x, 243);
      label('played_' + entry.seat, name(entry.seat, 8), x - 38, 282, 17);
    });
    if (current.length && last) {
      label('last_trick', text('brandeln_last', {name: name(last.winner)}), 16, 307, 18, MUTED);
    }

    const hand = view.hand || [];
    if (hand.length) label('hand', text('table_hand'), 16, 333, 20, MUTED);
    hand.forEach((value, index) => {
      const row = Math.floor(index / 4);
      const count = Math.min(4, hand.length - row * 4);
      const playable = legal.has(value);
      card(value, 220 + (index % 4 - (count - 1) / 2) * 98, 395 + row * 80,
        {playable, dimmed: active && view.phase === 2 && !playable});
    });

    for (const move of options) {
      if (move.card !== undefined) continue;
      const id = move.pass ? 'pass' : move.bid ? 'bid_' + move.bid : 'trump_' + move.trump;
      const title = move.pass ? text('table_pass') : move.bid ? contract(move.bid) :
        text('table_trump', {suit: SUITS[move.trump]});
      scene.controls.push({id, label: title, kind: 'button'});
      moves.set(id, move);
    }
    const move = message.event?.type === 'tap' && moves.get(message.event.id);
    return move ? {scene, make_move: move} : {scene};
  }
};
