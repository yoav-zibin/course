const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const GOLD = '#f8d386';
const INK = '#fff5e2';
const MUTED = '#bcdcd0';
const face = card => card.slice(0, -1) + SUITS[card.slice(-1)];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const acting = state.turn_of_player_indices?.[0];
    const over = state.status === 'over' || view.phase === 'over';
    const exchange = view.phase === 'exchange';
    const active = !over && !state.replay && state.status === 'ongoing' &&
      Number.isInteger(acting) && acting === state.acting_for_player_index;
    const options = active ? view.choices || [] : [];
    const moves = new Map(options.map(move => [move.card ? 'play_' + move.card : move.action, move]));
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const name = seat => {
      const chars = Array.from(state.players?.[seat]?.name || text('table_player', {n: seat + 1}));
      return chars.length > 13 ? chars.slice(0, 12).join('') + '…' : chars.join('');
    };
    const scene = {labels: [], pieces: [], targets: []};
    const label = (id, content, x, y, size = 20, color = INK, width = 414) => {
      const chars = Math.max(1, Array.from(content).length);
      scene.labels.push({id, text: content, x, y, font_size: Math.min(size, width / (chars * 0.6)), color});
    };
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, board: 'table', position, actions: [], ...extra});
    const card = (id, value, position, {small = false, dim = false, aria} = {}) => {
      const color = /[HD]$/.test(value) ? 'red' : 'black';
      piece(id, color + (small ? '_small' : '_card'), position,
        {text: face(value), ...(dim ? {opacity: 0.62} : {}), ...(aria ? {aria_label: aria} : {})});
    };

    if (!Number.isInteger(view.deal_index)) return {scene};
    const deal = view.deal_index + 1;
    const current = view.trick.cards;
    const last = view.last_trick;
    const led = current[0]?.card.slice(-1);
    const hand = over ? [] : view.hand || [];
    const follow = led && hand.some(value => value.endsWith(led));
    const priorDeal = deal === 2 && !view.trick_number;
    const status = over ? (view.winner === -1 ? 'draw' : view.winner == null ? 'over' : 'wins') :
      state.replay ? 'replay' : active ? 'board_turn' : 'seat_turn';
    const replay = state.replay || {};
    const statusName = over && Number.isInteger(view.winner) && view.winner >= 0 ? name(view.winner) :
      Number.isInteger(acting) ? name(acting) : '';
    label('deal', text('deal_label', {deal}), 18, 14, 21, GOLD, 200);
    label('dealer', text('dealer_label', {name: name(view.dealer)}), 228, 14, 21, MUTED, 204);
    label('status', text(status, {name: statusName, index: replay.move_index ?? replay.index ?? state.move_count, total: replay.total_moves ?? replay.total ?? state.move_count}),
      18, 43, 28, GOLD);
    if (!over) {
      const guidance = exchange ? (active ? (moves.has('exchange') ? 'exchange_hint' : 'stock_empty') : 'exchange_phase') :
        active ? (!led ? 'lead_hint' : follow ? 'follow_hint' : 'void_hint') : 'play_phase';
      label('guidance', text(guidance, {suit: SUITS[led]}), 18, 80, 23);
    }
    for (let seat = 0; seat < 2; seat++) {
      const x = 18 + 210 * seat;
      label('seat_' + seat, name(seat), x, 116, 23, seat === acting && !over ? GOLD : INK, 196);
      label('total_' + seat, text('match_points', {n: view.totals[seat]}), x, 145, 21, INK, 196);
      if (!over && !exchange) {
        label('captured_' + seat, text('trick_points', {n: view.captured_points[seat]}), x, 171, 19, MUTED, 196);
        const combos = view.declared[seat].map(meld => text(meld.aces ? 'declared_aces' :
          meld.rank ? 'declared_own' : 'declared_figures', {count: meld.count, rank: meld.rank}));
        if (combos.length) label('declared_' + seat, combos.join(' · '), x, 194, 18, MUTED, 196);
      }
    }

    const trickCards = (entries, offset, playedDeal, kind, winner) => {
      entries.forEach((entry, index) => {
        const position = {x: offset + 70 * index, y: exchange ? 222 : 272};
        if (entry.player === winner) piece('won_' + kind, 'trick_halo', position);
        card('played_' + playedDeal + '_' + entry.card, entry.card, position,
          {small: true, aria: text('played_card', {name: name(entry.player), card: face(entry.card)})});
      });
    };
    const showLast = (x, playedDeal) => {
      label('last_trick', text(priorDeal ? 'previous_final' : 'last_trick_short'), x, exchange ? 177 : 223, 20, GOLD, 196);
      trickCards(last.cards, x + 33, playedDeal, 'last', last.winner);
      label('trick_winner', text('trick_winner', {name: name(last.winner)}), x, exchange ? 254 : 306, 18, INK, 196);
    };

    const dead = view.discarded || [];
    if (!over && dead.length) {
      const y = exchange ? 270 : 323;
      label('discards', text('face_up'), 18, y, 17, MUTED);
      for (let i = 0; i < dead.length; i += 9) {
        label('discard_' + i, dead.slice(i, i + 9).map(face).join('  '), 18, y + 18 + 17 * (i / 9), 18);
      }
    }
    if (exchange) {
      label('stock', text('stock', {count: view.stock_count}), 18, 177, 22, MUTED, 194);
      if (last) showLast(228, deal - 1);
      if (active) {
        for (const [index, action] of ['keep', 'exchange'].entries()) {
          const enabled = moves.has(action);
          const title = text(action + '_button');
          piece(action, enabled ? 'button' : 'button_disabled', {x: 117 + 216 * index, y: 347},
            {text: title, aria_label: title, actions: enabled ? ['tap'] : []});
        }
      }
    } else {
      if (!over) {
        label('current_trick', text('trick_progress', {n: view.trick_number + 1}), 18, 223, 21, GOLD, 196);
        trickCards(current, 51, deal, 'current');
        if (current.length) label('led_by', name(current[0].player), 18, 306, 18, INK, 196);
      }
      if (last) showLast(over ? 18 : 228, priorDeal ? deal - 1 : deal);
    }

    if (hand.length) {
      const melds = view.my_meld_points;
      label('hand', text(melds ? 'hand_with_melds' : 'hand_label', {n: melds}), 18, 379, 20, MUTED);
    }
    hand.forEach((value, index) => {
      const row = Math.floor(index / 5);
      const count = Math.min(5, hand.length - row * 5);
      const position = {x: 225 + (index % 5 - (count - 1) / 2) * 86, y: 435 + row * 78};
      const id = 'play_' + value;
      const legal = moves.has(id);
      if (legal) piece('halo_' + value, 'halo', position);
      card('hand_' + value, value, position, {dim: active && !exchange && !legal});
      if (legal) scene.targets.push({
        id, board: 'table', position, color: '#00000000',
        hit_area: {x: -41, y: -38, width: 82, height: 76},
        aria_label: text('play_card', {card: face(value)})
      });
    });
    if (view.last_deal) {
      const {cards, melds, bonuses, scores} = view.last_deal;
      const args = {c0: cards[0], c1: cards[1], m0: melds[0], m1: melds[1],
        b0: bonuses[0], b1: bonuses[1], s0: scores[0], s1: scores[1], deal: over ? deal : deal - 1};
      const y = over ? 363 : 555;
      label('deal_score', text('deal_score', args), 18, y, 21, GOLD);
      label('deal_breakdown', text('deal_breakdown', args), 18, y + 26, 19);
    }
    const move = message.event?.type === 'tap' && moves.get(message.event.id);
    return move ? {scene, make_move: move} : {scene};
  }
};
