const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A', 'J', 'Q', 'K'];
const INK = '#fff5e2';
const GOLD = '#f8d386';
const MUTED = '#c1dfd3';
const suit = card => card.slice(-1);
const face = card => card.slice(0, -1) + SUITS[suit(card)];
const rank = card => RANKS.indexOf(card.slice(0, -1));

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const scene = {pieces: [], labels: [], targets: []};
    if (!view.phase) return {scene};

    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, key) => args[key] ?? token);
    const name = seat => {
      const chars = Array.from(state.players?.[seat]?.name || text('table_player', {n: seat + 1}));
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : chars.join('');
    };
    const label = (id, content, x, y, size, color = INK, width = 388) =>
      scene.labels.push({id, text: content, x, y, font_size: Math.min(size, width / (Math.max(1, Array.from(content).length) * 0.62)), color});
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, board: 'table', type, position, actions: [], ...extra});
    const card = (id, value, position, extra = {}) =>
      piece(id, 'HD'.includes(suit(value)) ? 'red_card' : 'black_card', position, {text: face(value), ...extra});
    const actions = new Map();
    const target = (id, content, position, width, height, move) => {
      scene.targets.push({id, board: 'table', position, color: '#00000000', aria_label: content,
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
      actions.set(id, move);
    };

    const over = view.phase === 'over' || state.status === 'over';
    const acting = state.turn_of_player_indices?.[0] ?? view.to_move;
    const active = !over && state.status === 'ongoing' && !state.replay && acting === state.acting_for_player_index;
    const robbing = view.phase === 'rob';
    const hand = view.hand || [];
    const choices = active ? view.choices || [] : [];
    const legal = new Map(choices.map(move => [robbing ? move.rob : move.card, move]));
    const current = view.trick.cards;
    const last = view.last_trick;
    const lastHand = view.last_hand;
    const led = current[0]?.card;
    const leader = current.length === 0;

    const status = over
      ? (view.winner === -1 ? 'board_draw' : Number.isInteger(view.winner) ? 'board_wins' : 'board_finished')
      : active ? 'board_turn' : 'seat_turn';
    label('status', text(status, {name: name(over ? view.winner : acting)}), 16, 14, 31, GOLD);
    let hint = 'match_target';
    if (!over && robbing) hint = active ? 'swap_hint' : 'robbing';
    else if (active) {
      if (leader) hint = 'lead_hint';
      else if (suit(led) === view.trump && hand.some(value => suit(value) === view.trump && rank(value) > rank(led))) hint = 'overtrump_hint';
      else if (hand.some(value => suit(value) === suit(led))) hint = 'follow_hint';
      else if (hand.some(value => suit(value) === view.trump)) hint = 'trump_hint';
      else hint = 'any_hint';
    }
    label('hint', text(hint, {name: name(acting), suit: led && SUITS[suit(led)]}), 16, 52, 23);
    view.scores.forEach((score, seat) => {
      const x = 16 + seat * 200;
      label('seat_' + seat, name(seat), x, 91, 23, (over ? view.winner : acting) === seat ? GOLD : INK, 184);
      label('score_' + seat, text('seat_score', {points: score, tricks: view.tricks[seat]}), x, 119, 21, MUTED, 184);
    });
    label('deal', text('deal_trump', {n: view.hand_number, suit: SUITS[view.trump]}), 16, 154, 25, GOLD);
    const stock = text('stock_count', {count: view.stock_count});
    const faceUp = view.exposed == null ? '' : text('upcard', {card: face(view.exposed)}) + '  ·  ';
    label('stock', faceUp + stock, 16, 185, 21, MUTED);
    if (lastHand) {
      label('last_hand', text(lastHand.points[lastHand.winner] === 5 ? 'hand_won_vole' : 'hand_won',
        {name: name(lastHand.winner), points: lastHand.points[lastHand.winner]}), 16, 215, 21, GOLD);
    }

    const showLast = leader && last;
    const entries = showLast ? last.cards : current;
    if (entries.length) {
      const previousHand = showLast && view.trick_number === 0;
      const heading = previousHand ? 'previous_hand_trick' : showLast ? 'completed_trick' : 'trick_progress';
      label('trick', text(heading, {n: showLast ? view.trick_number : view.trick_number + 1}), 16, 252, 21);
      entries.forEach((entry, index) => {
        const position = {x: 55 + index * 102, y: 317};
        if (showLast && last.winner === entry.player) piece('trick_winner', 'halo', position);
        card('trick_' + entry.card, entry.card, position);
        label('played_by_' + index, name(entry.player), position.x - 35, 357, 17, INK, 92);
      });
    }
    if (last) label('last_trick_winner', text('trick_winner', {name: name(last.winner)}), 16, 383, 21, GOLD);

    if (legal.has(null)) {
      const position = {x: 305, y: 318};
      const content = text('rob_keep');
      piece('keep', 'keep_button', position, {text: content});
      target('keep_hand', content, position, 174, 59, legal.get(null));
    }
    if (view.rob_discards.length) {
      const cards = view.rob_discards.map(face).join(' ');
      label('discards', text('swapped_out', {cards}), 16, 410, 20, MUTED);
    }

    if (!over && hand.length) {
      label('hand', text('hand_label'), 16, 440, 21, MUTED);
      hand.forEach((value, index) => {
        const position = {x: 210 + (index - (hand.length - 1) / 2) * 80, y: 505};
        const move = legal.get(value);
        if (move) piece('legal_' + value, 'halo', position);
        card('hand_' + value, value, position, {opacity: active && !move ? 0.55 : 1});
        if (move) target('play_' + value, text(robbing ? 'rob_swap' : 'play_card', {card: face(value)}), position, 76, 78, move);
      });
    }
    const move = message.event?.type === 'tap' && actions.get(message.event.id);
    return move ? {scene, make_move: move} : {scene};
  }
};
