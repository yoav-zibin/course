const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const INK = '#fff5e2';
const GOLD = '#f8d386';
const MUTED = '#c1dfd3';
const suit = card => card.slice(-1);
const face = card => card.slice(0, -1) + SUITS[suit(card)];

const gameUI = {
  reduce(message, local) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const scene = {pieces: [], labels: [], targets: []};
    if (!view.phase) return {scene};

    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, key) => args[key] ?? token);
    const name = seat => {
      const value = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const chars = Array.from(value);
      return chars.length > 15 ? chars.slice(0, 14).join('') + '…' : value;
    };
    const label = (id, content, x, y, size, color = INK, width = 372) => {
      scene.labels.push({id, text: content, x, y, color,
        font_size: Math.min(size, width / (Math.max(1, Array.from(content).length) * 0.66))});
    };
    const piece = (id, type, position, extra) =>
      scene.pieces.push({id, board: 'table', type, position, actions: [], ...extra});
    const card = (value, position, opacity = 1) =>
      piece('card_' + value, 'HD'.includes(suit(value)) ? 'red_card' : 'black_card', position, {text: face(value), opacity});
    const target = (id, content, position, width, height) =>
      scene.targets.push({id, board: 'table', position, color: '#00000000', aria_label: content,
        hit_area: {x: -width / 2, y: -height / 2, width, height}});

    const over = state.status === 'over' || view.phase === 'over';
    const acting = state.turn_of_player_indices?.[0] ?? view.to_move;
    const active = !over && state.status === 'ongoing' && !state.replay && acting === state.acting_for_player_index;
    const hand = view.hand;
    const led = view.trick.cards[0];
    const last = view.last_trick;
    const choices = active ? view.choices || [] : [];
    const marriages = [...new Set(choices.map(move => move.marry).filter(Boolean))];
    const key = state.move_count + ':' + acting;
    let selected = local?.key === key && marriages.includes(local.selected) ? local.selected : null;
    const tap = active && message.event?.type === 'tap' ? message.event.id : '';
    const tappedSuit = marriages.find(value => tap === 'marry_' + value);
    if (tappedSuit) selected = selected === tappedSuit ? null : tappedSuit;
    const legal = new Map(choices.filter(move => (move.marry ?? null) === selected).map(move => [move.card, move]));

    const result = over ? (view.winner === -1 ? 'board_draw' : 'board_wins') : active ? 'board_turn' : 'seat_turn';
    label('status', text(result, {name: name(over ? view.winner : acting)}), 14, 12, 30, GOLD);

    const scores = view.final_scores || view.points.map((points, seat) => points + view.captured_points[seat]);
    scores.forEach((points, seat) => {
      const x = 14 + seat * 192;
      label('seat_' + seat, name(seat), x, 58, 22, (over ? view.winner : acting) === seat ? GOLD : INK, 176);
      label('score_' + seat, text(over ? 'seat_final_score' : 'seat_score', {points, tricks: view.tricks[seat]}), x, 87, 19, MUTED, 176);
      if (view.marriages[seat].length) {
        label('declared_' + seat, text('declared_suits', {suits: view.marriages[seat].map(value => SUITS[value]).join(' ')}),
          x, 112, 17, MUTED, 176);
      }
    });
    const trump = text('table_trump', {suit: SUITS[view.trump]});
    const stock = text('stock', {count: view.stock_count});
    const upcard = view.stock_count > 0 ? ' · ' + face(view.trump_card) : '';
    label('stock', trump + upcard + '    ' + stock, 14, 149, 24, GOLD);

    if (!over) {
      label('current', text('table_trick', {n: view.trick_number + 1}), 14, 192, 22);
      if (led) {
        card(led.card, {x: 45, y: 258});
        label('leader', name(led.player), 14, 299, 17, MUTED, 112);
      }
    }
    if (last) {
      const x = over ? 14 : 155;
      label('last', text('completed_trick', {n: view.trick_number}), x, 192, 22, INK, over ? 372 : 230);
      last.cards.forEach((entry, index) => {
        const position = {x: x + 31 + index * 73, y: 258};
        if (entry.player === last.winner) piece('winner_halo', 'halo', position);
        card(entry.card, position);
      });
      label('last_winner', text('trick_winner', {name: name(last.winner)}), x, 299, 17, GOLD, over ? 372 : 230);
    }

    if (active) {
      let hint = 'lead_hint';
      if (led) {
        const leadSuit = suit(led.card);
        const followers = hand.filter(value => suit(value) === leadSuit);
        if (view.stock_count > 0) hint = 'open_hint';
        else if (followers.length) hint = followers.some(value => !legal.has(value)) ? 'beat_hint' : 'follow_hint';
        else hint = hand.some(value => suit(value) === view.trump) ? 'trump_hint' : 'free_hint';
      }
      label('hint', text(hint, {suit: led && SUITS[suit(led.card)]}), 14, 335, 22, INK);
    }
    if (marriages.length) {
      label('marriage_hint', text(selected ? 'marriage_ready' : 'marriage_hint'), 14, 366, 18, MUTED);
      marriages.forEach((value, index) => {
        const points = value === view.trump ? 40 : 20;
        const position = {x: 67 + index * 112, y: 417};
        piece('marriage_' + value, selected === value ? 'marriage_selected' : 'marriage_option', position,
          {text: SUITS[value] + '  +' + points});
        target('marry_' + value, text(selected === value ? 'marriage_cancel' : 'marriage_choose',
          {suit: SUITS[value], points}), position, 104, 52);
      });
    }

    if (hand.length && !over) {
      if (!active) label('hand', text('hand_label'), 14, 365, 22, MUTED);
      hand.forEach((value, index) => {
        const position = {x: 200 + (index - (hand.length - 1) / 2) * 74, y: 486};
        const move = legal.get(value);
        if (move) piece('legal_' + value, 'halo', position);
        card(value, position, active && !move ? 0.56 : 1);
        if (move) target('play_' + value, text('play_card', {card: face(value)}), position, 70, 80);
      });
    }
    const move = tap.startsWith('play_') && legal.get(tap.slice(5));
    return {scene, local_state: {key, selected: move ? null : selected}, ...(move ? {make_move: move} : {})};
  }
};
