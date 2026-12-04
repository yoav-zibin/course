const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const face = card => card.slice(0, -1) + SUITS[card.slice(-1)];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g,
      (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: []};
    const ink = '#fff5df';
    const muted = '#d3e7d9';
    const gold = '#ffda91';
    const label = (id, text, x, y, font_size = 20, color = ink) =>
      scene.labels.push({id, text, x, y, font_size, color});
    function name(seat) {
      const chars = Array.from(state.players?.[seat]?.name || text('table_player', {n: seat + 1}));
      return chars.length > 10 ? chars.slice(0, 9).join('') + '…' : chars.join('');
    }
    if (view.deal == null) {
      label('status', text('title'), 16, 16, 28, gold);
      return {scene};
    }

    const turn = state.turn_of_player_indices?.[0];
    const over = view.phase === 'over' || state.status === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay &&
      turn != null && turn === state.acting_for_player_index;
    const playable = new Set(active ? (view.options || []).map(move => move.card) : []);
    const actions = new Map();
    function card(value, deal, x, y, {legal = false, dimmed = false, owner = ''} = {}) {
      const id = 'card_' + deal + '_' + value;
      const red = value.endsWith('H') || value.endsWith('D');
      scene.pieces.push({id, board: 'table', type: red ? 'red_card' : 'black_card',
        position: {x, y}, text: face(value), opacity: dimmed ? 0.62 : 1,
        aria_label: legal ? text('table_play', {card: face(value)}) : [owner, face(value)].filter(Boolean).join(' · '),
        actions: legal ? ['tap'] : []});
      if (legal) actions.set(id, {card: value});
    }

    const heading = state.replay ? text('replay') :
      over ? (view.winner === -1 ? text('board_draw') : text('board_wins', {name: name(view.winner)})) :
      active ? text('your_turn', {name: name(turn)}) :
      turn != null ? text('board_wait', {name: name(turn)}) : text('title');
    label('status', heading, 16, 12, 27, gold);
    label('deal_trick', text('deal_trick', {deal: view.deal + 1, trick: view.trick_number + 1}), 16, 48);
    label('penalties', text('penalties'), 16, 76, 17, muted);
    view.scores.forEach((score, seat) => {
      const marker = !over && seat === turn ? '▸ ' : '';
      label('score_' + seat, marker + name(seat) + ' · ' + score,
        16 + seat * 194, 98, 19, marker ? gold : ink);
    });

    const current = view.trick.cards;
    const previous = view.last_trick;
    const tableCards = current.length ? current : previous?.cards || [];
    const newDeal = !over && view.trick_number === 0 && previous && view.last_deal;
    const prior = !current.length && previous;
    const result = prior && !newDeal
      ? text('trick_taken', {name: name(previous.winner)}) : text('penalty_trick');
    label('table_caption', current.length ? text('led_card') : result, 16, 136, 19, muted);

    tableCards.forEach((entry, i) => {
      const x = 84 + 186 * entry.player;
      const owner = name(entry.player);
      card(entry.card, view.deal - (prior && newDeal ? 1 : 0), x, 200, {owner});
      label('played_' + i, owner, x - 35, 245, 17,
        prior && entry.player === previous.winner ? gold : muted);
    });
    if (view.last_deal) {
      const {loser, points, card: losingCard} = view.last_deal;
      label('last_penalty', text('last_penalty', {name: name(loser), points, card: face(losingCard)}),
        16, 274, 19, gold);
    }

    if (active) {
      const prompt = view.hand.length === 1 ? 'last_card' : !current.length ? 'lead' :
        current[0].card.startsWith('A') ? 'lowest' : 'follow';
      label('prompt', text(prompt), 16, 306, 19, ink);
    } else if (over) {
      label('prompt', text('low_score'), 16, 306, 19, muted);
    } else if (view.hand.length && !state.replay) {
      label('prompt', text('table_hand'), 16, 306, 19, muted);
    }
    view.hand.forEach((value, index) => {
      const legal = playable.has(value);
      const x = 58 + (index % 4) * 94;
      const y = 376 + Math.floor(index / 4) * 86;
      card(value, view.deal, x, y, {legal, dimmed: active && !legal});
    });

    const move = message.event?.type === 'tap' ? actions.get(message.event.id) : undefined;
    return move ? {scene, make_move: move} : {scene};
  }
};
