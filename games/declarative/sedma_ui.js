const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const rankOf = card => card.slice(0, -1);

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over' || view.phase === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay &&
      Number.isInteger(turn) && turn === state.acting_for_player_index;
    const hand = view.hand || [];
    const options = new Map((active ? view.options || [] : []).map(move => [move.card, move]));
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const shortName = seat => {
      const name = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const characters = Array.from(name);
      return characters.length > 14 ? characters.slice(0, 13).join('') + '…' : name;
    };
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const gold = '#f5ce7a';
    const muted = '#c5ded2';
    const label = (id, content, x, y, font_size = 19, color = '#fff5df') => {
      scene.labels.push({id, text: content, x, y, font_size, color});
    };
    const face = card => rankOf(card) + SUITS[card.slice(-1)];
    const card = (id, value, position, scale = 1) => {
      const type = /[HD]$/.test(value) ? 'red_card' : 'black_card';
      scene.pieces.push({id: 'card_' + id, board: 'table', type, position, text: face(value), scale});
    };

    if (!view.deal_number) return {scene};
    if (over) {
      const result = Number.isInteger(view.winner) ? text('board_wins', {name: shortName(view.winner)}) :
        text(view.draw ? 'board_draw' : 'board_finished');
      label('status', result, 18, 12, 25, gold);
    } else if (Number.isInteger(turn)) {
      const status = active ? text('sedma_turn', {name: shortName(turn)}) : text('board_wait', {name: shortName(turn)});
      label('status', status, 18, 12, 25, active ? gold : muted);
    }
    if (!over) {
      label('stock', text('sedma_stock', {n: view.stock_count}), 284, 47, 17, muted);
    }
    label('deal', text('sedma_deal', {n: view.deal_number}), 18, 47, 18, muted);

    for (const seat of [0, 1]) {
      const x = 18 + seat * 202;
      const total = view.scores[seat] + (view.phase === 'over' ? 0 : view.deal_points[seat]);
      label('player_' + seat, shortName(seat), x, 76, 20, turn === seat && !over ? gold : '#fff5df');
      label('deal_points_' + seat, text('sedma_deal_points', {n: view.deal_points[seat]}), x, 103, 17, muted);
      label('total_' + seat, text(over ? 'sedma_final' : 'sedma_total', {n: total}), x, 125, 20);
    }

    const led = view.trick?.cards[0];
    const completedDeal = view.last_deal && view.trick_number === 0;
    const last = view.last_trick;
    if (!over) {
      label('trick', text('table_trick', {n: view.trick_number + 1}), 18, 167, 19, gold);
      if (led) {
        card('current', led.card, {x: 57, y: 234}, 0.86);
        label('leader', shortName(led.player), 18, 273, 15);
      } else {
        label('empty_trick', text('sedma_empty'), 18, 212, 17, muted);
      }
    }
    if (last) {
      const x = over ? 18 : 219;
      label('previous', text(completedDeal || view.phase === 'over' ? 'sedma_deal_trick' : 'sedma_previous'), x, 167, 19);
      last.cards.forEach((entry, i) => {
        card('last_' + i, entry.card, {x: x + 39 + i * 80, y: 234}, 0.86);
      });
      const points = last.cards.filter(entry => ['A', '10'].includes(rankOf(entry.card))).length * 10 +
        (completedDeal || view.phase === 'over' ? 10 : 0);
      label('captured_by', text('sedma_capture', {name: shortName(last.winner), n: points}), x, 273, 15, gold);
    }
    if (completedDeal || view.phase === 'over') {
      label('last_deal', text('sedma_deal_result', {
        n: view.phase === 'over' ? view.deal_number : view.deal_number - 1,
        a: view.last_deal.points[0], b: view.last_deal.points[1]
      }), 18, 302, 17, muted);
    }
    if (hand.length && !over) {
      const prompt = active ? (led ? 'sedma_reply' : 'sedma_lead') : 'table_hand';
      label('hand', text(prompt), 18, 334, 19);
    }
    const moves = new Map();
    if (!over) hand.forEach((value, i) => {
      const position = {x: 208 + (i - (hand.length - 1) / 2) * 97, y: 404};
      const move = options.get(value);
      const takes = led && [rankOf(led.card), '7'].includes(rankOf(value));
      if (move) {
        scene.pieces.push({id: 'halo_' + i, board: 'table', type: takes ? 'take_halo' : 'halo', position});
        if (takes) label('take_' + i, '✓', position.x + 24, position.y - 42, 17, '#c5ffdd');
      }
      card('hand_' + i, value, position);
      if (move) {
        const id = 'play_' + value;
        scene.targets.push({id, board: 'table', position, color: '#00000000',
          hit_area: {x: 0, y: 0, width: 90, height: 90},
          aria_label: text(takes ? 'sedma_take' : 'table_play', {card: face(value)})});
        moves.set(id, move);
      }
    });
    const move = message.event?.type === 'tap' ? moves.get(message.event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
