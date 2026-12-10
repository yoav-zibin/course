const SUITS = ['♣', '♦', '♥', '♠'];
const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K', 'A'];
const ORDER = [3, 2, 'A', 'K', 'Q', 'J', 7, 6, 5, 4];
const suit = card => Math.floor(card / 13);
const rank = card => RANKS[card % 13];
const cardOrder = card => suit(card) * 13 + ORDER.indexOf(rank(card));
const points = thirds => {
  const whole = Math.floor(thirds / 3);
  return thirds % 3 ? (whole ? String(whole) : '') + ['', '⅓', '⅔'][thirds % 3] : String(whole);
};

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const players = state.players || [];
    const seat = state.acting_for_player_index;
    const acting = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay &&
      seat != null && state.turn_of_player_indices?.includes(seat);
    const discarding = view.phase === 0;
    const hand = [...(view.hand || [])].sort((a, b) => cardOrder(a) - cardOrder(b));
    const options = active ? (view.options || []) : [];
    const moves = new Map(options.map(move => [move.card ?? move.discard, move]));
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = (index, max = 8) => {
      const chars = Array.from(players[index]?.name || text('table_player', {n: index + 1}));
      return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : chars.join('');
    };
    const scene = {pieces: [], targets: [], labels: []};
    const label = (id, content, x, y, font_size = 22, color = '#fff5df') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const card = (id, value, position, move, winning = false) => {
      const face = '' + rank(value) + SUITS[suit(value)];
      const type = suit(value) === 1 || suit(value) === 2 ? 'red_card' : 'black_card';
      if (move || winning) scene.pieces.push({
        id: 'halo_' + id, board: 'table', type: 'halo', position, actions: [],
      });
      scene.pieces.push({id: 'card_' + id, board: 'table', type, position, text: face, actions: []});
      if (move) scene.targets.push({
        id: 'play_' + id, board: 'table', position, color: '#00000000',
        hit_area: {x: -45, y: -42, width: 90, height: 84},
        aria_label: text(discarding ? 'table_discard' : 'table_play', {card: face}),
      });
    };

    label('title', text('title'), 22, 14, 29);
    const winners = view.winners || [];
    if (over) {
      const result = winners.length === 1 ? text('board_wins', {name: name(winners[0], 14)})
        : winners.length === 2 ? text('defenders_win') : text('board_draw');
      label('status', result, 22, 54, 29, '#f7cf79');
    } else if (Number.isInteger(acting)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: name(acting, 14)}),
        22, 54, 28, '#f7cf79');
    }

    const scores = view.scores || [];
    if (scores.length === 3) {
      label('solo', text('solo_score', {points: points(scores[0])}), 28, 107, 22, '#f7cf79');
      label('defenders', text('defenders_score', {points: points(scores[1] + scores[2])}), 258, 107, 22, '#f7cf79');
      label('solo_name', name(0), 28, 143);
      label('defender_one', name(1), 258, 143);
      label('defender_two', name(2), 437, 143);
    }

    const current = view.trick || [];
    const last = view.last_trick;
    const trick = current.length ? current : (last?.cards || []);
    if (discarding) {
      const count = active ? hand.length - 12 : 4;
      label('phase', active ? text(count === 1 ? 'discard_last' : 'discard_left', {n: count})
        : text('discard_wait', {name: name(0)}), 28, 211, 25);
    } else if (last && !current.length) {
      label('phase', text('trick_won', {
        n: view.played, name: name(last.winner, 12), points: points(last.points),
      }), 28, 211, 22);
    } else if (current.length) {
      label('phase', text('trick_lead', {n: view.played + 1, suit: SUITS[suit(current[0].card)]}), 28, 211, 23);
    } else if (!over && Number.isInteger(view.played)) {
      label('phase', text('table_trick', {n: view.played + 1}), 28, 211, 23);
    }

    trick.forEach((entry, index) => {
      const x = 310 + (index - (trick.length - 1) / 2) * 184;
      card('trick_' + index, entry.card, {x, y: 289}, null, !current.length && entry.seat === last?.winner);
      label('played_' + index, name(entry.seat), x - 58, 340, 19);
    });

    if (hand.length) {
      const heading = !active ? 'table_hand' : discarding ? 'discard_hand'
        : !current.length ? 'lead_hand'
          : hand.some(value => suit(value) === suit(current[0].card)) ? 'follow_hand' : 'free_hand';
      label('hand', text(heading), 24, 383, 23, '#cce8db');
    }
    hand.forEach((value, index) => {
      const row = Math.floor(index / 6);
      const count = Math.min(6, hand.length - row * 6);
      const position = {x: 310 + (index % 6 - (count - 1) / 2) * 97, y: 454 + row * 91};
      card('hand_' + value, value, position, moves.get(value));
    });
    const tapped = message.event?.type === 'tap' ? /^play_hand_(\d+)$/.exec(message.event.id) : null;
    const move = tapped ? moves.get(Number(tapped[1])) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
