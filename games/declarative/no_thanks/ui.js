const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const {players, view} = state;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = players.map(({name}) => {
      const letters = Array.from(name);
      return letters.length > 12 ? letters.slice(0, 11).join('') + '…' : name;
    });
    const over = state.status === 'over' || view.left === 0;
    const ongoing = state.status === 'ongoing' && !over;
    const active = ongoing && !state.replay && state.acting_for_player_index === view.seat;
    const canPass = active && view.chips[view.seat] > 0;
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const ink = '#f7ead5';
    const mint = '#bce0c9';
    const gold = '#ffdb94';
    const label = (id, text, x, y, font_size, color = ink) =>
      scene.labels.push({id, text, x, y, font_size, color});

    let status = t('waiting');
    if (over) {
      if (view.winners.length > 1) status = t('shared_win');
      else if (view.winners.length === 1) status = t('winner', {names: names[view.winners[0]]});
      else status = t('match_ended');
    } else if (ongoing) {
      status = active ? t('your_turn') : t('activity_turn', {name: names[view.seat]});
    }
    label('turn_status', status, 14, 10, 24, gold);

    if (view.card) {
      scene.pieces.push({id: 'lot', type: 'lot_card', board: 'table', position: {x: 47, y: 72},
        text: String(view.card), actions: []});
      label('lot_offer', t('chips_on_card', {n: view.offer}), 93, 42, 19);
      label('reserve', t('deck_left', {n: view.left}), 93, 64, 17, mint);
      if (active) label('turn_help', t(canPass ? 'take_again' : 'must_take'), 93, 86, 16, gold);
    } else if (over) {
      label('scoring', t('lowest_score'), 14, 56, 18, mint);
    }

    if (view.last) {
      const {seat, choice, card, offer} = view.last;
      const key = choice === 'pass' ? 'last_pass' : offer ? 'last_take_chips' : 'last_take';
      label('last_move', t(key, {name: names[seat], card, n: offer}), 14, 118, 17, mint);
    }

    view.cards.forEach((cards, seat) => {
      const y = 147 + seat * 49;
      const winner = over && view.winners.includes(seat);
      const current = ongoing && view.seat === seat;
      const chips = view.chips[seat];
      const cardPoints = cards.reduce((total, card) => total + (cards.includes(card - 1) ? 0 : card), 0);
      label('player_' + seat, (winner ? '★ ' : current ? '▸ ' : '') + names[seat],
        14, y, 17, winner || current ? gold : ink);
      if (!over || chips >= 0) {
        label('points_' + seat, t(over ? 'final_score' : 'card_points', {n: over ? cardPoints - chips : cardPoints}),
          190, y, 16, winner ? gold : ink);
      }
      if (chips >= 0) label('chips_' + seat, t('chips', {n: chips}), 312, y, 16, mint);
      label('cards_' + seat, cards.slice(0, 12).join('  ') || '—', 14, y + 17, 16);
      if (cards.length > 12) label('more_cards_' + seat, cards.slice(12).join('  '), 14, y + 32, 16);
    });

    if (active) {
      scene.controls.push({id: 'take', kind: 'button', label: t('take')});
      scene.controls.push({id: 'pass', kind: 'button', label: t('skip'), disabled: !canPass});
    }
    const tap = message.event?.type === 'tap' && message.event.id;
    const choice = active && tap === 'take' ? 'take' : canPass && tap === 'pass' ? 'pass' : null;
    return {scene, ...(choice ? {make_move: {choice}} : {})};
  },
};
