const SUITS = ['♠', '♥', '♦', '♣'];
const SUIT_KEYS = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS = ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const suitOf = card => Math.floor(card / 9);
const faceOf = card => RANKS[card % 9] + SUITS[suitOf(card)];
const GOLD = '#f4d48c';
const MUTED = '#c0d8cb';

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && Number.isInteger(turn) &&
      state.acting_for_player_index === turn;
    const over = state.status === 'over';
    const options = active ? (view.options || []) : [];
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const player = (seat, limit = 12) => {
      const name = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const letters = Array.from(name);
      return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : name;
    };
    const scene = {pieces: [], labels: [], controls: []};
    const moves = new Map();
    const label = (id, content, x, y, font_size, color = '#fff5df') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const card = (value, x, y, {legal = false, winner = false, dim = false} = {}) => {
      const id = 'card_' + value;
      const position = {x, y};
      const face = faceOf(value);
      if (legal || winner) scene.pieces.push({
        id: 'halo_' + value, board: 'table', type: 'halo', position, z: -1,
      });
      scene.pieces.push({
        id, board: 'table', position, text: face, opacity: dim ? 0.55 : 1,
        type: suitOf(value) === 1 || suitOf(value) === 2 ? 'red_card' : 'black_card',
        actions: legal ? ['tap'] : [],
        aria_label: legal ? text('table_play', {card: face}) : face,
      });
    };

    if (over) {
      label('status', view.winner == null ? text('board_finished') :
        text('team_wins', {n: view.winner % 2 + 1}), 18, 14, 28, GOLD);
    } else if (Number.isInteger(turn)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: player(turn, 20)}),
        18, 14, 25, active ? GOLD : '#fff5df');
    }

    const teams = [0, 1];
    for (const team of teams) {
      const x = 18 + team * 207;
      const points = (view.scores?.[team] || 0) + (view.scores?.[team + 2] || 0);
      const color = (over ? view.winner != null && view.winner % 2 === team : turn % 2 === team) ? GOLD : '#fff5df';
      label('team_' + team, text('team_points', {n: team + 1, points}), x, 51, 20, color);
      if (state.players?.length > team + 2) {
        label('first_' + team, player(team), x, 76, 16, view.your_seat === team ? GOLD : MUTED);
        label('second_' + team, player(team + 2), x, 95, 16, view.your_seat === team + 2 ? GOLD : MUTED);
      }
    }

    const hand = view.your_hand || [];
    const legal = new Set(options.filter(move => move.card !== undefined).map(move => move.card));
    const current = view.trick || [];
    const completed = (view.tricks || []).reduce((total, count) => total + count, 0);
    const last = view.last_trick;
    const showingLast = !current.length && last;
    const displayed = showingLast ? last.cards : current;
    if (view.phase === 'pick') {
      label('pick', text(active ? 'choose_trump' : 'choosing_trump'), 18, 145, 23, GOLD);
      for (const move of options) {
        const {trump} = move;
        const id = 'trump_' + trump;
        scene.controls.push({id, label: SUITS[trump] + ' ' + text(SUIT_KEYS[trump]), kind: 'button'});
        moves.set(id, move);
      }
    } else if (view.trump >= 0) {
      const trump = view.trump;
      label('trump', text('table_trump', {suit: SUITS[trump]}), 18, 123, 20, GOLD);
      label('top_trumps', text('top_trumps', {
        first: faceOf(trump * 9 + 5), second: faceOf(trump * 9 + 3),
      }), 139, 125, 16, MUTED);
      label('trick', showingLast ? text('table_trick', {n: completed}) :
        text('table_trick', {n: Math.min(9, completed + 1)}), 18, 155, 21);
      if (last) {
        label('last_trick', text('trick_won', {name: player(last.winner), points: last.points}),
          18, showingLast ? 292 : 318, 17, GOLD);
      }
      displayed.forEach(({c, p}, index) => {
        const x = 215 + (index - (displayed.length - 1) / 2) * 88;
        card(c, x, 230, {winner: showingLast && p === last.winner});
        label('played_' + p, player(p, 7), x - 28, 273, 14);
      });
    }

    if (hand.length) {
      let hint = text('table_hand');
      if (active && view.phase !== 'pick') {
        hint = !current.length ? text('lead_card') : text('led_suit', {suit: SUITS[suitOf(current[0].c)]});
      }
      label('hand', hint, 18, 351, 20, active ? GOLD : MUTED);
      hand.forEach((value, index) => {
        const row = Math.floor(index / 5);
        const count = Math.min(5, hand.length - row * 5);
        card(value, 215 + (index % 5 - (count - 1) / 2) * 81, 410 + row * 81,
          {legal: legal.has(value), dim: legal.size > 0 && !legal.has(value)});
        if (legal.has(value)) moves.set('card_' + value, {card: value});
      });
    }
    const move = message.event?.type === 'tap' ? moves.get(message.event.id) : undefined;
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
