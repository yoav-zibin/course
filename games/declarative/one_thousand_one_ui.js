const SUITS = {C: '♣', S: '♠', H: '♥', D: '♦'};
const MARRIAGE_POINTS = {C: 100, S: 80, H: 60, D: 40};
const suitOf = card => card.slice(-1);
const faceOf = card => card.slice(0, -1) + SUITS[suitOf(card)];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const acting = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const finished = state.status === 'over' || view.phase === 'over';
    const active = state.status === 'ongoing' && !finished && !state.replay &&
      Number.isInteger(acting) && acting === turn;
    const choices = active ? view.choices || [] : [];
    const text = (key, values = {}) => (state.strings?.[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const name = seat => {
      const full = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const letters = Array.from(full);
      return letters.length > 13 ? letters.slice(0, 12).join('') + '…' : full;
    };
    const scene = {pieces: [], labels: []};
    const label = (id, content, x, y, font_size = 17, color = '#f7eed9') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const piece = (id, type, content, x, y, action) =>
      scene.pieces.push({id, board: 'table', type, position: {x, y}, text: content,
        actions: action ? ['tap'] : [], ...(action ? {aria_label: action} : {})});
    const cardType = card => ['H', 'D'].includes(suitOf(card)) ? 'red' : 'black';
    const event = message.event?.type === 'tap' ? message.event.id : null;
    const pairs = [...new Set(choices.filter(move => move.declare).map(move => suitOf(move.card)))];
    const key = state.move_count + ':' + acting;
    let selected = previous?.key === key && pairs.includes(previous.selected) ? previous.selected : null;
    const toggled = pairs.find(suit => event === 'marriage_' + suit);
    if (toggled) selected = selected === toggled ? null : toggled;
    const available = new Map(choices.filter(move => selected
      ? move.declare && suitOf(move.card) === selected
      : !move.declare).map(move => [move.card, move]));

    const status = finished
      ? Number.isInteger(view.winner) && view.winner >= 0 ? text('board_wins', {name: name(view.winner)})
        : view.winner === -1 ? text('board_draw') : text('board_finished')
      : state.replay ? text('replay', state.replay)
        : Number.isInteger(turn) ? text('turn_name', {name: name(turn)}) : text('waiting_platform');
    label('status', status, 16, 11, 24);
    if (!view.deal) return {scene};
    label('deal', text('deal_info', {deal: view.deal, name: name(view.dealer)}), 16, 44);
    label('stock', text('stock', {count: view.stock_count}), 16, 70);
    label('trump', view.trump ? text('trump', {suit: SUITS[view.trump]}) : text('no_trump'),
      195, 70, 17, '#ffdb88');

    label('deal_heading', text('deal_heading'), 150, 100, 15);
    if (view.last_deal_scores && !finished) label('prior_heading', text('prior_heading'), 225, 100, 15);
    label('match_heading', text(finished ? 'final_heading' : 'match_heading'), 315, 100, 15);
    for (const seat of [0, 1]) {
      const y = 123 + seat * 24;
      const deal = view.captured_points[seat] + (view.tricks[seat] ? view.marriage_points[seat] : 0);
      label('seat_' + seat, name(seat), 16, y, 16, !finished && turn === seat ? '#ffdb88' : '#f7eed9');
      label('deal_score_' + seat, String(deal), 151, y, 17);
      if (view.last_deal_scores && !finished) label('prior_score_' + seat, String(view.last_deal_scores[seat]), 226, y, 17);
      label('total_' + seat, String((view.final_scores || view.scores)[seat]), 316, y, 17);
    }

    const current = view.trick?.cards || [];
    if (!finished) {
      label('current_trick', text('table_trick', {n: view.trick_number + 1}), 16, 184, 17);
      if (!current.length) label('lead', text('leads', {name: name(view.trick.leader)}), 16, 217, 15);
    }
    const last = view.last_trick;
    const lastFromPriorDeal = view.trick_number === 0;
    if (last) {
      const x = finished ? 16 : 207;
      label('last_trick', text(lastFromPriorDeal ? 'last_from_prior_deal' : 'previous_trick'), x, 184, 16);
      label('trick_winner', text('takes_trick', {name: name(last.winner)}), x, 268, 15, '#ffdb88');
      for (const [index, entry] of last.cards.entries()) {
        const deal = lastFromPriorDeal ? view.deal - 1 : view.deal;
        piece('card_' + deal + '_' + entry.card, 'table_' + cardType(entry.card),
          faceOf(entry.card), x + 29 + index * 66, 235);
      }
    }
    for (const entry of current) {
      piece('card_' + view.deal + '_' + entry.card, 'table_' + cardType(entry.card), faceOf(entry.card), 45, 235);
      label('lead_player', name(entry.player), 16, 268, 15);
    }

    if (active) {
      const lead = current[0]?.card;
      let hint = text('play_highlighted');
      if (selected) hint = text('play_pair', {suit: SUITS[selected]});
      else if (lead && !view.stock_count) {
        const ledSuit = suitOf(lead);
        if (view.hand.some(card => suitOf(card) === ledSuit)) hint = text('follow_hint', {suit: SUITS[ledSuit]});
        else if (view.trump && view.hand.some(card => suitOf(card) === view.trump)) {
          hint = text('trump_hint', {suit: SUITS[view.trump]});
        }
      }
      label('action_hint', hint, 16, 300, 19, '#ffdb88');
    }
    if (pairs.length) {
      label('pair_hint', text('pair_hint'), 16, 325, 15);
      for (const [index, suit] of pairs.entries()) {
        const chosen = selected === suit;
        piece('marriage_' + suit, chosen ? 'pair_selected' : 'pair', SUITS[suit] + ' +' + MARRIAGE_POINTS[suit],
          56 + index * 96, 370, text(chosen ? 'cancel_pair' : 'choose_pair', {suit: SUITS[suit], points: MARRIAGE_POINTS[suit]}));
      }
    }

    const hand = view.hand || [];
    const handTop = pairs.length ? 446 : 374;
    if (hand.length) label('hand', text('hand_label'), 16, handTop - 49, 16);
    let move;
    for (const [index, card] of hand.entries()) {
      const option = available.get(card);
      const face = faceOf(card);
      const id = 'card_' + view.deal + '_' + card;
      const type = 'hand_' + (option ? 'legal_' : 'idle_') + cardType(card);
      piece(id, type, face, 55 + (index % 4) * 96, handTop + Math.floor(index / 4) * 70,
        option && text(option.declare ? 'declare_with_card' : 'play_card', {card: face}));
      if (option && event === id) move = option;
    }
    return {scene, local_state: {key, selected: move ? null : selected}, ...(move ? {make_move: move} : {})};
  }
};
