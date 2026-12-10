const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const actor = state.turn_of_player_indices?.[0];
    const finished = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(actor) && actor === state.acting_for_player_index;
    const legal = new Set(active ? view.legal || [] : []);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = (seat, limit = 13) => {
      const letters = Array.from(state.players?.[seat]?.name || text('table_player', {n: seat + 1}));
      return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : letters.join('');
    };
    const symbols = ['♣', '♦', '♥', '♠'];
    const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
    const suitOf = value => Math.floor(value / 13);
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const white = '#f8f2e4';
    const gold = '#f4ce76';
    const label = (id, content, x, y, font_size = 19, color = white) =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const cardId = (round, value) => `card_${round}_${value}`;
    const card = (value, round, position, {marked = false, allowed = false, muted = false} = {}) => {
      const id = cardId(round, value);
      if (marked || allowed) scene.pieces.push({id: 'halo_' + id, board: 'table',
        type: 'halo', position, actions: []});
      const suit = suitOf(value);
      const face = ranks[value % 13] + symbols[suit];
      scene.pieces.push({id, board: 'table', type: suit === 1 || suit === 2 ? 'red_card' : 'black_card',
        position, text: face, opacity: muted ? 0.7 : 1, actions: allowed ? ['tap'] : [],
        aria_label: allowed ? text('table_play', {card: face}) : face});
    };

    const winners = view.winners || [];
    if (finished) {
      const result = winners.length === 1 ? text('board_wins', {name: name(winners[0], 16)}) :
        winners.length > 1 ? text('board_draw') : text('board_finished');
      label('status', result, 16, 14, 29, gold);
    } else if (state.replay) {
      label('status', text('maria_replay'), 16, 14, 29);
    } else if (Number.isInteger(actor)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: name(actor, 16)}),
        16, 14, 29);
    }

    label('scores', text('maria_goal'), 16, 52, 18, gold);
    (view.scores || []).forEach((points, seat) => {
      const marked = finished ? winners.includes(seat) : seat === actor;
      const marker = marked ? (finished ? '✓ ' : '▸ ') : '';
      label('score_' + seat, marker + name(seat) + ' · ' + points, 16, 79 + 26 * seat,
        20, marked ? gold : white);
    });

    const round = view.round ?? 0;
    const current = view.trick || [];
    const previous = view.last_trick;
    const led = current.length ? suitOf(current[0].card) : null;
    const showPrevious = current.length === 0 && !!previous;
    const tableRound = showPrevious ? previous.round : round;
    const table = showPrevious ? previous.cards : current;
    const trickNumber = showPrevious ? previous.number : previous?.round === round ? previous.number + 1 : 1;
    const header = showPrevious ? 'maria_previous' : 'maria_trick';
    label('table', text(header, {round: tableRound + 1, n: trickNumber}), 16, 169, 19);

    table.forEach((play, index) => {
      const x = 53 + index * 130;
      card(play.card, tableRound, {x, y: 236}, {marked: showPrevious && play.seat === previous.winner});
      label('played_' + index, name(play.seat, 9), x - 35, 274, 17);
    });
    if (previous) {
      label('last_result', text('maria_taken', {name: name(previous.winner), points: previous.points}),
        16, 309, 20, gold);
    } else {
      label('penalties', '♥ +1   Q♠ +13   K♠ +10   A♠ +7', 16, 309, 20, gold);
    }

    const hand = [...(view.hand || [])].sort((a, b) => a - b);
    if (active) {
      const hint = led === null ? 'maria_lead' :
        hand.some(value => suitOf(value) === led) ? 'maria_follow' : 'maria_any';
      label('hand', text(hint, {suit: symbols[led]}), 16, 346, 21);
    } else if (hand.length) {
      label('hand', text('table_hand'), 16, 346, 21);
    }

    let move;
    hand.forEach((value, index) => {
      const position = {x: 46 + (index % 5) * 82, y: 410 + Math.floor(index / 5) * 70};
      const allowed = legal.has(value);
      card(value, round, position, {allowed, muted: active && !allowed});
      if (allowed && message.event?.type === 'tap' && message.event.id === cardId(round, value)) {
        move = {card: value};
      }
    });
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
