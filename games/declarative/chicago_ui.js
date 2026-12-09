const SUITS = ['♣', '♦', '♥', '♠'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const seat = state.acting_for_player_index;
    const actor = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === actor;
    const exchange = view.phase < 3;
    const hand = view.hand ?? [];
    const key = [state.move_count, seat, view.phase].join(':');
    let selected = active && exchange && previous?.key === key
      ? previous.selected.filter(card => hand.includes(card)) : [];
    const event = active && message.event?.type === 'tap' ? message.event.id : null;
    const text = (id, args = {}) => (state.strings?.[id] ?? WORDS[id])
      .replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = index => {
      const value = Array.from(state.players?.[index]?.name || text('table_player', {n: index + 1}));
      return value.length > 13 ? value.slice(0, 12).join('') + '…' : value.join('');
    };
    const suit = card => SUITS[Math.floor(card / 13)];
    const face = card => RANKS[card % 13] + suit(card);
    const scene = {pieces: [], controls: [], labels: []};
    const label = (id, content, x, y, font_size, color = '#f5eedc') =>
      scene.labels.push({id, text: content, x, y, font_size, color});

    const tapped = hand.find(card => event === 'card_' + card);
    if (exchange && tapped !== undefined) {
      selected = selected.includes(tapped) ? selected.filter(card => card !== tapped) : [...selected, tapped];
    }

    const winners = view.winners ?? [];
    if (over) {
      const result = winners.length === 1 ? text('board_wins', {name: name(winners[0])})
        : text(winners.length > 1 ? 'board_draw' : 'board_finished');
      label('status', result, 16, 12, 29);
    } else if (Number.isInteger(actor)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: name(actor)}), 16, 12, 29);
    }
    (view.scores ?? []).forEach((score, i) =>
      label('score_' + i, (actor === i && !over ? '▸ ' : '') + name(i) + ' · ' + score,
        16 + (i % 2) * 214, 53 + Math.floor(i / 2) * 25, 20,
        actor === i && !over ? '#f5cf86' : '#f5eedc'));

    const trick = view.trick ?? [];
    const last = view.lastTrick;
    const shown = trick.length ? trick : last?.cards ?? [];
    const lead = trick.length ? suit(trick[0].card) : null;
    const legal = active && !exchange ? (view.legal ?? []) : [];
    const step = exchange ? text('exchange_round', {n: view.phase + 1})
      : over ? text('final_trick') : text('trick_round', {n: Math.min(5, (view.tricksCompleted ?? 0) + 1)});
    label('phase', step, 16, 113, 25, '#f5cf86');
    if (exchange && active) {
      label('instruction', text('select_cards'), 16, 148, 21);
    } else if (!over && !exchange) {
      const hint = !lead ? 'lead_card' : active && !legal.some(card => suit(card) === lead)
        ? 'void_suit' : 'follow_suit';
      label('instruction', text(hint, {suit: lead}), 16, 148, 21);
    }

    if (last) {
      label('trick_result', text(over ? 'last_trick_points' : 'trick_won', {name: name(last.winner)}),
        16, 181, 20, '#f5cf86');
    } else if (view.lastExchange) {
      const {seat: exchanger, count} = view.lastExchange;
      label('exchange_result', text(count === 0 ? 'kept_hand' : 'exchanged',
        {name: name(exchanger), n: count}), 16, 181, 20, '#f5cf86');
    }
    const award = view.pokerAward;
    if (award) {
      label('poker_result', award.points ? text('poker_points', {name: name(award.seat), n: award.points})
        : text('poker_no_points'), 16, 210, 20, '#e1ece4');
    }

    const cardPiece = (value, position, mode, action = null) => {
      const ink = suit(value) === '♥' || suit(value) === '♦' ? 'red' : 'black';
      scene.pieces.push({
        id: 'card_' + value, board: 'table', type: mode + '_' + ink, position, text: face(value),
        ...(action ? {actions: ['tap'], aria_label: text(action, {card: face(value)})} : {actions: []}),
      });
    };
    shown.forEach(({card, seat: owner}, index) => {
      const x = 48 + index * 109;
      const won = !trick.length && last?.winner === owner;
      cardPiece(card, {x, y: 277}, won ? 'won' : 'table');
      const shortOwner = Array.from(name(owner));
      label('played_' + owner, shortOwner.length > 10 ? shortOwner.slice(0, 9).join('') + '…' : name(owner),
        x - 30, 315, 16, won ? '#f5cf86' : '#e1ece4');
    });

    if (hand.length) label('hand', text('table_hand'), 16, 363, 20, '#e1ece4');
    hand.forEach((card, index) => {
      const position = {x: 46 + index * 83, y: 432};
      const picked = selected.includes(card);
      const canPlay = legal.includes(card);
      const mode = picked ? 'selected' : canPlay ? 'legal' : active && !exchange ? 'blocked' : 'hand';
      const action = exchange && active ? (picked ? 'keep_card' : 'select_card')
        : canPlay ? 'table_play' : null;
      cardPiece(card, position, mode, action);
    });

    let move;
    if (exchange && active) {
      scene.controls.push({id: 'discard_selection', kind: 'button',
        label: selected.length ? text('exchange_selected', {n: selected.length}) : text('keep_hand')});
      if (event === 'discard_selection') move = {discard: hand.filter(card => selected.includes(card))};
    } else if (legal.includes(tapped)) {
      move = {card: tapped};
    }
    return {scene, local_state: {key, selected}, ...(move ? {make_move: move} : {})};
  },
};
