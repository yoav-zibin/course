const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const BOARD = 'table';

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const seat = state.acting_for_player_index;
    const actor = state.turn_of_player_indices?.[0];
    const over = state.status === 'over' || view.phase === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay &&
      Number.isInteger(seat) && state.turn_of_player_indices?.includes(seat);
    const choices = active ? view.choices || [] : [];
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const name = index => {
      const value = state.players?.[index]?.name || t('table_player', {n: index + 1});
      const letters = Array.from(value);
      return letters.length <= 14 ? value : letters.slice(0, 13).join('') + '…';
    };
    const face = card => card.slice(0, -1) + SUITS[card.slice(-1)];
    const melds = [...new Set(choices.flatMap(move => move.meld ? [move.meld] : []))];
    const rob = choices.find(move => move.type === 'rob');
    const stamp = state.move_count + ':' + seat;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    let selected = previous?.stamp === stamp && melds.includes(previous.selected) ? previous.selected : null;
    if (event === 'meld_none') selected = null;
    for (const meld of melds) {
      if (event === 'meld_' + meld) selected = selected === meld ? null : meld;
    }
    const plays = new Map(choices.filter(move => move.card && (move.meld ?? null) === selected)
      .map(move => [move.card, move]));
    const scene = {pieces: [], labels: [], controls: []};
    const label = (id, content, x, y, font_size = 18, color = '#faf0dc') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const control = (id, content) => scene.controls.push({id, kind: 'button', label: content});
    const card = (value, x, y, inHand = false) => {
      const legal = inHand && plays.has(value);
      const isRed = value.endsWith('H') || value.endsWith('D');
      if (legal) scene.pieces.push({id: 'halo_' + value, type: 'halo', board: BOARD, position: {x, y}, actions: []});
      scene.pieces.push({id: 'card_' + value, board: BOARD, position: {x, y},
        type: (isRed ? 'red' : 'black') + (legal || !inHand || !active ? '_card' : '_dim'),
        text: face(value), actions: legal ? ['tap'] : [],
        ...(legal ? {aria_label: t('play_card', {card: face(value)})} : {}),
      });
    };

    let status = t('waiting_platform');
    if (over) {
      status = view.winner === -1 ? t('board_draw') : Number.isInteger(view.winner) ?
        t('board_wins', {name: name(view.winner)}) : t('board_finished');
    } else if (active) {
      status = t(view.trick?.cards.length ? 'mariage_follow' : 'mariage_lead');
    } else if (Number.isInteger(actor)) {
      status = t('board_wait', {name: name(actor)});
    }
    label('status', status, 16, 12, 24, '#ffe0a0');
    label('goal', state.replay ? t('replay', state.replay) : t(over ? 'mariage_final' : 'mariage_goal'), 16, 44, 17, '#c5e5d8');

    (view.captured_points || []).forEach((points, index) => {
      const y = 73 + index * 25;
      const total = view.final_scores?.[index] ?? (points + view.points[index]);
      const declared = (view.marriages?.[index] || []).map(meld => SUITS[meld]);
      if (view.amour?.[index]) declared.unshift(t('declare_amour'));
      const highlighted = over ? view.winner === index : actor === index;
      label('player_' + index, name(index), 16, y, 18, highlighted ? '#ffe0a0' : '#faf0dc');
      label('score_' + index, String(total), 195, y, 18);
      if (declared.length) label('melds_' + index, declared.join(' · '), 249, y, 16, '#c5e5d8');
    });

    if (view.trump) label('trump', view.turnup ?
      t('mariage_trump_up', {suit: SUITS[view.trump], card: face(view.turnup)}) :
      t('trump', {suit: SUITS[view.trump]}), 16, 131, 18, '#ffe0a0');
    if (Number.isInteger(view.stock_count)) label('stock', t('stock', {count: view.stock_count}), 252, 131, 18);

    const current = view.trick?.cards || [];
    const last = view.last_trick;
    const tableCards = current.length ? current : last?.cards || [];
    if (current.length) {
      label('trick', t('table_trick', {n: view.trick_number + 1}), 25, 166, 19);
    } else if (last) {
      label('trick', t('mariage_trick_won', {name: name(last.winner)}), 25, 166, 19);
    } else {
      label('trick', t('table_trick', {n: 1}), 25, 166, 19);
    }
    tableCards.forEach((entry, index) => {
      const x = tableCards.length === 1 ? 220 : 159 + index * 122;
      card(entry.card, x, 227);
      label('played_by_' + index, name(entry.player), x - 42, 271, 14, '#c5e5d8');
    });
    if (current.length && last) {
      label('previous', t('mariage_previous', {
        name: name(last.winner), first: face(last.cards[0].card), second: face(last.cards[1].card),
      }), 16, 303, 16, '#c5e5d8');
    }

    const hand = view.hand || [];
    let hint = hand.length ? t('hand_label') : '';
    if (active) {
      const led = current[0]?.card.slice(-1);
      if (selected) {
        hint = t('mariage_meld_ready', {meld: selected === 'amour' ? t('declare_amour') : SUITS[selected]});
      } else if (led && view.stock_count === 0 && hand.some(value => value.endsWith(led))) {
        hint = t('mariage_match_suit', {suit: SUITS[led]});
      } else if (led && view.stock_count === 0 && hand.some(value => value.endsWith(view.trump))) {
        hint = t('mariage_play_trump', {suit: SUITS[view.trump]});
      } else {
        hint = t('mariage_pick');
      }
    }
    if (hint) label('hand', hint, 16, 334, 18, '#c5e5d8');
    hand.forEach((value, index) => {
      card(value, 220 + (index - (hand.length - 1) / 2) * 69, 397, true);
    });

    if (rob) control('rob', t('mariage_exchange', {
      seven: '7' + SUITS[view.trump], card: face(view.turnup),
    }));
    for (const meld of melds) {
      const points = meld === 'amour' || meld === view.trump ? 40 : 20;
      const declaration = meld === 'amour' ? t('declare_amour') : t('declare_marriage', {suit: SUITS[meld]});
      control('meld_' + meld, t(meld === selected ? 'mariage_selected' : 'mariage_offer', {meld: declaration, points}));
    }
    if (selected) control('meld_none', t('no_meld'));

    const move = event === 'rob' ? rob : event.startsWith('card_') ? plays.get(event.slice(5)) : undefined;
    return {scene, local_state: {stamp, selected}, ...(move ? {make_move: move} : {})};
  }
};
