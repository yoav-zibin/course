const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const CARD_POINTS = {A: 11, '3': 10, K: 4, Q: 3, J: 2};

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const actor = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      actor != null && actor === state.acting_for_player_index;
    const over = state.status === 'over';
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, field) => values[field] ?? token);
    const name = (seat, limit = 14) => {
      const value = state.players?.[seat]?.name || t('table_player', {n: seat + 1});
      const letters = Array.from(value);
      return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : value;
    };

    const scene = {pieces: [], labels: [], controls: []};
    const actions = new Map();
    const ivory = '#fff4e3';
    const gold = '#ffdc98';
    const label = (id, text, x, y, font_size, color = ivory) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const face = value => value[0] + SUITS[value[1]];
    const card = (id, value, x, y, size, move) => {
      const red = value[1] === 'H' || value[1] === 'D';
      const text = face(value);
      const type = size + (red ? '_red' : '_dark') + (move ? '_legal' : '');
      scene.pieces.push({id, board: 'table', type, position: {x, y}, text,
        actions: move ? ['tap'] : [], aria_label: move ? t('play_card', {card: text}) : text});
      if (move) actions.set(id, move);
    };
    const control = (id, key, args, move) => {
      scene.controls.push({id, kind: 'button', label: t(key, args)});
      actions.set(id, move);
    };

    const status = over ? (view.tute != null ? t('tute_wins', {name: name(view.tute)}) :
      view.winner === -1 ? t('draw') : view.winner != null ? t('wins', {name: name(view.winner)}) : t('over'))
      : actor != null ? t(active ? 'your_move' : 'waiting_for', {name: name(actor), names: name(actor)})
        : t('waiting_platform');
    label('status', status, 12, 8, 23, gold);

    for (const [seat, bonus] of (view.points || []).entries()) {
      const x = 12 + seat * 178;
      const highlighted = over ? view.winner === seat : actor === seat;
      const points = view.final_scores?.[seat] ?? view.captured_points[seat] + bonus;
      const facts = {points, tricks: view.tricks[seat]};
      label('player_' + seat, name(seat), x, 42, 19, highlighted ? gold : ivory);
      label('score_' + seat, t('tute_stats', facts), x, 66, 15);
      if (!over) label('cards_' + seat, t('tute_cards', {count: view.hand_counts[seat]}), x, 87, 14);
      const marriages = view.marriages[seat];
      if (marriages.length) {
        label('marriages_' + seat, t('tute_sang', {suits: marriages.map(suit => SUITS[suit]).join(' ')}),
          over ? x : x + 78, 87, 14, gold);
      }
    }

    if (view.trump) {
      label('trump', t('trump', {suit: SUITS[view.trump]}), 12, 119, 19, gold);
      label('stock', t('stock', {count: view.stock_count}), 143, 119, 18);
      if (view.stock_count > 0) card('upcard', view.trump_card, 321, 130, 'table');
    }

    const current = view.trick?.cards || [];
    const last = view.last_trick;
    const completed = view.trick_number ?? 0;
    if (!over && view.trick) {
      label('current', t('table_trick', {n: completed + 1}), 12, 178, 19, gold);
      for (const entry of current) {
        const x = 45 + entry.player * 77;
        card('current_' + entry.player, entry.card, x, 239, 'table');
        label('current_player_' + entry.player, name(entry.player, 8), x - 27, 273, 13);
      }
    }
    if (last) {
      const start = over ? 12 : 190;
      label('previous', t('tute_last', {n: completed}), start, 178, 19, gold);
      for (const entry of last.cards) {
        const x = start + 33 + entry.player * 77;
        card('previous_' + entry.player, entry.card, x, 239, 'table');
        label('previous_player_' + entry.player, name(entry.player, 8), x - 27, 273, 13);
      }
      label('trick_winner', t('tute_takes', {name: name(last.winner, 9)}), start, 294, 15);
      if (view.final_scores) label('last_bonus', t('tute_last_bonus'), start, 315, 15, gold);
    }

    const hand = view.hand || [];
    const options = active ? view.choices || [] : [];
    const legal = new Map(options.filter(option => option.card).map(option => [option.card, option]));
    if (active && view.phase === 'declare') {
      label('prompt', t('tute_declare'), 12, 324, 17, gold);
    } else if (active && legal.size) {
      const ledSuit = current[0]?.card[1];
      const follows = ledSuit && hand.some(value => value[1] === ledSuit);
      const mustTrump = ledSuit && !follows && hand.some(value => value[1] === view.trump);
      const prompt = !ledSuit ? 'tute_lead' : follows ? 'tute_follow' : mustTrump ? 'tute_play_trump' : 'tute_any';
      label('prompt', t(prompt), 12, 324, 18, gold);
    } else if (hand.length) {
      label('hand', t('hand_label'), 12, 324, 18);
    }

    const fortyOffered = options.some(option => option.sing === 'cuarenta');
    if (fortyOffered && options.some(option => option.sing === 'veinte')) {
      label('forty_first', t('tute_forty_first'), 12, 347, 15);
    }
    for (const [index, value] of hand.entries()) {
      card('hand_' + value, value, 48 + (index % 4) * 88, 408 + Math.floor(index / 4) * 84,
        legal.has(value) ? 'hand' : 'idle', legal.get(value));
    }

    for (const option of options) {
      if (option.sing === 'tute') control('sing_tute', 'sing_tute', {}, option);
      if (option.sing === 'cuarenta') control('sing_forty', 'sing_forty', {}, option);
      if (option.sing === 'veinte') {
        control('sing_' + option.suit, 'sing_twenty', {suit: SUITS[option.suit]}, option);
      }
      if (option.exchange) {
        const give = (CARD_POINTS[view.trump_card[0]] ? '7' : '2') + view.trump;
        control('exchange', 'tute_swap', {give: face(give), take: face(view.trump_card)}, option);
      }
    }
    const done = options.find(option => option.done);
    if (done) control('done', 'no_declare', {}, done);

    const move = message.event?.type === 'tap' ? actions.get(message.event.id) : undefined;
    return move ? {scene, make_move: move} : {scene};
  }
};
