function face(card) {
  if (card >= 104) return '★';
  const rank = '23456789TJQKA'[card % 13];
  return (rank === 'T' ? '10' : rank) + '♣♦♥♠'[Math.floor(card % 52 / 13)];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const {view} = state;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg] ?? ''));
    const names = state.players.map(player => {
      const name = Array.from(player.name);
      return name.length > 12 ? name.slice(0, 11).join('') + '…' : player.name;
    });
    const over = view.phase === 2 || state.status === 'over';
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.seat;
    const choices = active ? view.choices : [];
    const triples = choices.filter(move => move.cards);
    const discards = new Map(choices.filter(move => move.discard !== undefined).map(move => [move.discard, move]));
    const extensions = choices.filter(move => move.append);
    const hand = [...view.hand].sort((a, b) => (a % 52) - (b % 52) || a - b);
    const rows = view.melds.flatMap((groups, player) =>
      groups.map((group, index) => ({group, player, index})));
    const pageCount = Math.max(1, Math.ceil(hand.length / 14));
    const tableCount = Math.max(1, Math.ceil(rows.length / 4));
    const key = view.turns + ':' + state.my_player_index + ':' + active;
    const local = previous?.key === key ? previous : {picked: [], page: 0, table: 0};
    let page = Math.min(local.page, pageCount - 1);
    let table = Math.min(local.table, tableCount - 1);
    let picked = active ? local.picked : [];
    const usable = new Set([...discards.keys(), ...triples.flatMap(move => move.cards),
      ...extensions.map(move => move.append[1])]);

    if (event?.type === 'tap') {
      if (event.id === 'rummy_next') page = Math.min(page + 1, pageCount - 1);
      if (event.id === 'rummy_prev') page = Math.max(0, page - 1);
      if (event.id === 'melds_next') table = Math.min(table + 1, tableCount - 1);
      if (event.id === 'melds_prev') table = Math.max(0, table - 1);
      if (event.id === 'rummy_reset') picked = [];
      const tapped = /^pick_(\d+)$/.exec(event.id);
      if (tapped && hand.slice(page * 14, (page + 1) * 14).includes(Number(tapped[1]))) {
        const card = Number(tapped[1]);
        if (picked.includes(card)) picked = picked.filter(value => value !== card);
        else if (usable.has(card) && (!picked.length ||
          triples.some(move => [...picked, card].every(value => move.cards.includes(value))))) {
          picked = [...picked, card];
        }
      }
    }

    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const commands = new Map();
    const label = (id, text, x, y, font_size, color = '#fff2d6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    const target = (id, aria_label, x, y, width, height, move) => {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label,
        color: '#00000000', hit_area: {x: 0, y: 0, width, height}});
      if (move) commands.set(id, move);
    };
    const button = (id, text, move) => {
      scene.controls.push({id, label: text, kind: 'button'});
      if (move) commands.set(id, move);
    };
    const card = (id, value, x, y, emphasis) => {
      if (emphasis) piece('frame_' + id, emphasis, x, y);
      if (value === -1) piece(id, 'empty', x, y);
      else {
        const text = face(value);
        piece(id, /[♥♦]$/.test(text) ? 'red' : 'dark', x, y, text);
      }
    };

    const result = view.end === 'out' ? t('winners', {names: names[view.winners[0]]}) :
      view.end ? t('end_' + view.end) : view.winners.length ?
        t('winners', {names: names[view.winners[0]]}) : t('game_over');
    const status = over ? result : active ? t(view.phase ? 'play_phase' : 'draw_phase') :
      t('turn', {name: names[view.seat]});
    label('turn', status, 22, 16, 26, '#b0e0c8');
    view.counts.forEach((count, seat) => {
      label('player_' + seat, t(view.reserves[seat] ? 'seat_reserve' : 'seat_used',
        {name: names[seat], count}), 22 + seat * 302, 54, 16);
    });
    const last = view.last;
    if (last && view.end !== 'stock') {
      const text = t('last_' + last.kind, {name: names[last.seat], count: last.count,
        card: last.card === null ? '' : face(last.card)});
      label('last', text, 22, 81, 18, '#efd19a');
      if (last.reserve) label('reserve', t('last_reserve', {name: names[last.seat]}), 22, 108, 17);
    }

    const stockMove = choices.find(move => move.draw === 0);
    const pileMove = choices.find(move => move.draw === 1);
    const discard = picked.length === 1 ? discards.get(picked[0]) : undefined;
    const pileAction = pileMove || discard;
    const stockText = t(view.stock_count ? 'stock' : 'end_empty');
    label('stock_count', t('stock_count', {count: view.stock_count}), 22, 142, 17);
    label('pile_count', t('pile_count', {count: view.pile_count}), 130, 142, 17);
    if (stockMove) piece('stock_frame', 'available', 58, 218);
    piece('stock', view.stock_count ? 'back' : 'empty', 58, 218);
    card('pile', view.top, 166, 218, pileAction ? 'available' : null);
    if (stockMove) {
      target('stock_tap', stockText, 58, 218, 76, 90, stockMove);
      button('stock_button', stockText, stockMove);
    }
    if (pileAction) {
      const text = pileMove ? t('take') : t('discard', {card: face(picked[0])});
      target('pile_tap', text, 166, 218, 76, 90, pileAction);
      button('pile_button', text, pileAction);
    }

    label('table_title', t('rummy_melds'), 219, 142, 18);
    rows.slice(table * 4, (table + 1) * 4).forEach(({group, player, index}, row) => {
      const y = 173 + row * 33;
      const add = active && player === view.seat && picked.length === 1 &&
        extensions.find(move => move.append[0] === index && move.append[1] === picked[0]);
      if (add) piece('meld_frame_' + index, 'meld_frame', 414, y + 10);
      label('meld_owner_' + row, t('meld_owner', {name: names[player], number: index + 1}),
        219, y, 14, group.length >= 7 ? '#f6ce77' : '#b0e0c8');
      label('meld_cards_' + row, group.slice(0, 7).map(face).join(' '), 356, y, 15);
      if (group.length > 7) label('meld_more_' + row, group.slice(7).map(face).join(' '), 356, y + 15, 15);
      if (add) target('meld_add_' + index, t('append', {card: face(picked[0]), number: index + 1}),
        414, y + 10, 390, 32, add);
    });
    if (table > 0) button('melds_prev', t('rummy_melds_prev'));
    if (table + 1 < tableCount) button('melds_next', t('rummy_melds_next'));

    if (hand.length) {
      label('hand', t('hand_page', {page: page + 1, pages: pageCount}), 22, 314, 19, '#b0e0c8');
      const exact = triples.find(move => picked.length === 3 && picked.every(value => move.cards.includes(value)));
      const help = picked.length ? (exact ? 'ready_meld' : picked.length === 2 ? 'select_third' : 'selected_card') :
        'select_card';
      if (active && view.phase === 1) label('hand_help', t(help), 22, 341, 18);
      for (const [i, value] of hand.slice(page * 14, (page + 1) * 14).entries()) {
        const selected = picked.includes(value);
        const available = usable.has(value) && (!picked.length || selected ||
          triples.some(move => [...picked, value].every(card => move.cards.includes(card))));
        const x = 59 + (i % 7) * 83;
        const y = 416 + Math.floor(i / 7) * 95;
        card('card_' + value, value, x, y, selected ? 'halo' : available ? 'available' : null);
        if (available) target('pick_' + value, t('rummy_select', {card: face(value)}), x, y, 76, 90);
      }
      if (exact) button('make_meld', t('meld', {cards: exact.cards.map(face).join(' ')}), exact);
    }
    if (page > 0) button('rummy_prev', t('rummy_hand_prev'));
    if (page + 1 < pageCount) button('rummy_next', t('rummy_hand_next'));
    if (picked.length) button('rummy_reset', t('rummy_reset'));

    const move = active && event?.type === 'tap' ? commands.get(event.id) : undefined;
    return {scene, local_state: {key, picked: move ? [] : picked, page, table},
      ...(move ? {make_move: move} : {})};
  },
};
