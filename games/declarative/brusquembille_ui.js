const SUITS = ['♣', '♦', '♥', '♠'];
const RANKS = {11: 'J', 12: 'Q', 13: 'K', 14: 'A'};
const suitOf = card => SUITS[Math.floor(card / 13)];
const faceOf = card => (RANKS[card % 13 + 2] ?? (card % 13 + 2)) + suitOf(card);

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const acting = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(acting) && acting === state.acting_for_player_index;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const nameOf = seat => {
      const name = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const letters = Array.from(name);
      return letters.length > 14 ? letters.slice(0, 13).join('') + '…' : name;
    };
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const label = (id, content, x, y, font_size = 20, color = '#f5eedc') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const card = (id, value, x, y) => {
      const type = ['♥', '♦'].includes(suitOf(value)) ? 'red_card' : 'black_card';
      scene.pieces.push({id, board: 'table', type, position: {x, y}, text: faceOf(value), actions: []});
    };

    const winners = view.winners || [];
    if (over) {
      const outcome = winners.length === 1 ? text('board_wins', {name: nameOf(winners[0])})
        : winners.length > 1 ? text('board_draw') : text('board_finished');
      label('status', outcome, 16, 13, 25);
    } else if (Number.isInteger(acting)) {
      const key = active ? (view.trick?.length ? 'respond' : 'lead') : 'board_wait';
      label('status', text(key, {name: nameOf(acting)}), 16, 13, 25);
    }
    (view.scores || []).forEach((points, seat) => {
      label('player_' + seat, nameOf(seat), 16 + 200 * seat, 52, 19);
      label('score_' + seat, text('score', {points}), 16 + 200 * seat, 76, 18, '#f3d183');
    });
    if (Number.isInteger(view.up) && view.up >= 0) {
      const showFace = view.remaining > 0;
      const key = showFace ? 'trump_upcard' : 'table_trump';
      label('trump', text(key, {suit: showFace ? faceOf(view.up) : suitOf(view.up)}), 16, 108, 20, '#f3d183');
      label('stock', over ? text('deal_complete') : text('stock', {n: view.remaining}), 216, 108, 18);
    }

    const current = view.trick || [];
    const previous = view.lastTrick;
    const shown = current.length ? current : previous?.cards || [];
    const heading = current.length ? 'current_trick' : previous ? 'previous_trick' : 'first_trick';
    label('trick_title', text(heading), 16, 152, 20);
    shown.forEach(({seat, card: value}, i) => {
      const x = 105 + 190 * i;
      card('trick_' + value, value, x, 220);
      label('played_' + i, nameOf(seat), x - 76, 266, 17);
    });

    if (previous) label('trick_result', text('trick_result', {
      name: nameOf(previous.winner), points: previous.points,
    }), 16, 300, 19, '#f3d183');

    const playable = new Map();
    const hand = view.hand || [];
    if (hand.length && !over) label('hand', text(active ? 'play_prompt' : 'table_hand'), 16, 337, 21);
    hand.forEach((value, i) => {
      if (over) return;
      const position = {x: 200 + (i - (hand.length - 1) / 2) * 104, y: 411};
      const id = 'play_' + value;
      const canPlay = active && view.legal?.includes(value);
      if (canPlay) scene.pieces.push({id: 'halo_' + value, board: 'table', type: 'halo', position, actions: []});
      card('hand_' + value, value, position.x, position.y);
      if (canPlay) {
        scene.targets.push({id, board: 'table', position,
          hit_area: {x: -42, y: -46, width: 84, height: 92}, color: '#00000000',
          aria_label: text('table_play', {card: faceOf(value)})});
        playable.set(id, value);
      }
    });
    const value = message.event?.type === 'tap' ? playable.get(message.event.id) : undefined;
    return {scene, ...(value !== undefined ? {make_move: {card: value}} : {})};
  },
};
