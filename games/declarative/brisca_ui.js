const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const POINTS = {A: 11, '3': 10, K: 4, Q: 3, J: 2};

function cardFace(card) {
  return card[0] + SUITS[card[1]];
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const acting = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(acting) && acting === state.acting_for_player_index;
    const over = state.status === 'over' || view.phase === 'over';
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const playerName = seat => {
      const name = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const characters = Array.from(name);
      return characters.length > 12 ? characters.slice(0, 11).join('') + '…' : name;
    };
    const scene = {pieces: [], targets: [], labels: []};
    const label = (id, content, x, y, font_size = 20, color = '#f5eedc') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const playable = new Map();
    const permitted = new Map((active && !over ? view.options || [] : []).map(move => [move.card, move]));
    const card = (value, x, y, scale = 1, move = null) => {
      const position = {x, y};
      const id = 'card_' + value;
      const face = cardFace(value);
      const type = value[1] === 'H' || value[1] === 'D' ? 'red_card' : 'black_card';
      if (move) scene.pieces.push({id: 'halo_' + value, board: 'table', type: 'halo', position, z: 0});
      scene.pieces.push({id, board: 'table', type, position, text: face, scale, z: 1,
        aria_label: face, actions: []});
      if (move) {
        const target = 'play_' + value;
        scene.targets.push({id: target, board: 'table', position,
          hit_area: {x: -40, y: -50, width: 80, height: 100}, color: '#00000000',
          aria_label: text('table_play', {card: face})});
        playable.set(target, move);
      }
    };

    label('title', text('title'), 18, 14, 29);
    if (over) {
      const outcome = view.winner === -1 ? text('board_draw') :
        Number.isInteger(view.winner) ? text('board_wins', {name: playerName(view.winner)}) : text('board_finished');
      label('status', outcome, 18, 54, 23, '#ffda8a');
    } else if (Number.isInteger(acting)) {
      label('status', text('brisca_turn', {name: playerName(acting)}), 18, 54, 23, '#ffda8a');
    }
    view.points?.forEach((points, seat) =>
      label('score_' + seat, text('brisca_score', {name: playerName(seat), points}), 18 + seat * 193, 98, 16));

    if (view.trump) {
      label('trump', text('table_trump', {suit: SUITS[view.trump]}), 18, 146, 20, '#ffda8a');
      label('stock', text('brisca_stock', {n: view.stock_count}), 185, 146, 17);
      if (view.stock_count > 0 && view.trump_card) card(view.trump_card, 352, 153, 0.64);
    }

    const current = view.trick?.cards || [];
    const previous = view.last_trick;
    const reviewing = !current.length && previous;
    const shown = reviewing ? previous.cards : current;
    const trickNumber = (view.trick_number ?? 0) + (reviewing ? 0 : 1);
    if (!over || reviewing) {
      label('trick', text(reviewing ? 'brisca_last' : 'table_trick', {n: trickNumber}), 24, 208, 19);
    }
    shown.forEach((entry, i) => {
      const x = 120 + i * 157;
      card(entry.card, x, 281);
      label('played_' + i, playerName(entry.player), x - 48, 330, 15);
    });
    if (previous) {
      const points = previous.cards.reduce((sum, entry) => sum + (POINTS[entry.card[0]] || 0), 0);
      label('feedback', text('brisca_taken', {name: playerName(previous.winner), points}),
        18, 367, 18, '#ffda8a');
    }
    const hand = view.hand || [];
    if (hand.length) {
      label('hand', text(active && !over ? 'brisca_play' : 'table_hand'), 18, 410, 20, '#e0f6ec');
    }
    hand.forEach((value, i) =>
      card(value, 200 + (i - (hand.length - 1) / 2) * 97, 488, 1, permitted.get(value)));

    const move = message.event?.type === 'tap' ? playable.get(message.event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
