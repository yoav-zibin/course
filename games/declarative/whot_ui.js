const SHAPES = '●△✚□★';
const PAGE_SIZE = 8;
const rank = card => card >= 100 ? 20 : card % 20;
const face = card => card >= 100 ? '20✦' : rank(card) + SHAPES[Math.floor(card / 20)];

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    const names = state.players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const over = state.status === 'over' || v.winners.length > 0;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === v.seat;
    const legal = new Set(active ? v.legal : []);
    const key = [state.move_count, state.my_player_index, v.seat, active, Boolean(state.replay)].join(':');
    const same = previous?.key === key;
    const tap = event?.type === 'tap' ? event.id : null;
    const maxPage = Math.max(0, Math.ceil(v.hand.length / PAGE_SIZE) - 1);
    const firstLegal = v.hand.findIndex(card => legal.has(card));
    let page = same ? Math.min(previous.page, maxPage) : Math.max(0, Math.floor(firstLegal / PAGE_SIZE));
    let wild = same && legal.has(previous.wild) ? previous.wild : null;
    if (tap === 'wild_cancel') wild = null;
    if (wild === null && tap === 'hand_next') page = Math.min(page + 1, maxPage);
    if (wild === null && tap === 'hand_prev') page = Math.max(page - 1, 0);

    const cards = v.hand.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    const selected = wild === null ? cards.find(card => legal.has(card) && tap === 'card_' + card) : undefined;
    let move;
    if (selected !== undefined) {
      if (rank(selected) === 20) wild = selected;
      else move = {card: selected};
    }

    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, text, x, y, size, color = '#fff1d8', width = 416 - x - 12) => {
      const font_size = Math.min(size, Math.floor(width / Math.max(1, Array.from(text).length * 0.64)));
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const control = (id, label, intent) => {
      scene.controls.push({id, label, kind: 'button'});
      if (tap === id && intent) move = intent;
    };
    const card = (id, value, x, y, enabled, selected = false) => {
      const position = {x, y};
      if (enabled || selected) scene.pieces.push({id: 'border_' + id, board: 'main', position,
        type: selected ? 'selected' : 'highlight', actions: []});
      const text = face(value);
      scene.pieces.push({id, board: 'main', position, text,
        type: rank(value) === 20 ? 'red' : 'dark', actions: enabled ? ['tap'] : [],
        ...(enabled ? {aria_label: t(rank(value) === 20 ? 'whot_select' : 'pile_play', {card: text})} : {})});
    };

    const status = over
      ? v.winners.length === 1 ? t('board_wins', {name: names[v.winners[0]]})
        : t(v.winners.length ? 'whot_tie' : 'last_ended')
      : active ? t('board_turn') : t('board_wait', {name: names[v.seat]});
    label('status', status, 14, 12, 25, '#f6d68e');
    v.counts.forEach((count, seat) => {
      const marked = over ? v.winners.includes(seat) : seat === v.seat;
      const name = Array.from(names[seat]).slice(0, 10).join('');
      const value = v.scores ? t('whot_points', {number: v.scores[seat]}) : String(count);
      label('count_' + seat, (marked ? '› ' : '') + name + ' · ' + value,
        14 + seat % 3 * 132, 53 + Math.floor(seat / 3) * 24, 17,
        marked ? '#f6d68e' : '#e0eee9', 128);
    });

    if (v.top !== null) {
      label('discard_label', t('pile_discard'), 22, 118, 14, '#e0eee9', 102);
      card('card_' + v.top, v.top, 63, 181, false);
    }
    const symbol = SHAPES[v.shape];
    const matching = v.top === null ? t('whot_open')
      : rank(v.top) === 20 ? t('pile_matching', {symbol})
        : t('last_match', {rank: rank(v.top), symbol});
    const drawCount = Math.min(v.debt || 1, v.drawable);
    if (over) {
      if (v.winners.length) label('ending',
        t(v.scores ? 'last_turn_limit' : 'last_empty_hand'), 121, 140, 21, '#f6d68e');
    } else {
      label('matching', v.debt ? t('last_debt', {number: v.debt}) : matching, 121, 138, 22);
      if (wild !== null) {
        label('hint', t('whot_choose'), 121, 175, 20, '#f6d68e');
        Array.from(SHAPES).forEach((symbol, shape) =>
          control('wild_' + shape, t('pile_choose', {symbol}), {card: wild, shape}));
        control('wild_cancel', t('pile_cancel'));
      } else if (active) {
        const hint = v.debt && legal.size ? t(drawCount ? 'last_stack' : 'whot_stack_pass', {rank: rank(v.top)})
          : legal.size ? t('last_highlight') : t(drawCount ? 'last_draw_hint' : 'one_empty_stock');
        label('hint', hint, 121, 175, 18);
        control('draw', drawCount ? t('draw', {number: drawCount}) : t('one_pass'), {draw: true});
      }
    }

    if (v.last) {
      const {seat, card: played, drawn, market} = v.last;
      const name = names[seat];
      const card = played === null ? '' : face(played);
      let feedback;
      if (played === null) feedback = drawn ? t('last_drew', {name, number: drawn}) : t('last_stock_empty', {name});
      else if (rank(played) === 20) feedback = t('last_changed', {name, card, symbol});
      else if (rank(played) === 1 && !over) feedback = t('whot_again', {name, card});
      else if (rank(played) === 8 && !over) feedback = t('whot_skip', {name, card,
        number: Math.min(v.counts.length - 1, played === 88 ? 2 : 1)});
      else if (rank(played) === 14) feedback = t('whot_market', {name, card, number: market});
      else feedback = t('last_played', {name, card});
      label('feedback', feedback, 22, 222, 18, '#e0eee9');
    }

    if (v.hand.length) {
      label('hand', t('pile_hand'), 14, 267, 21);
      if (maxPage) label('page', (page + 1) + ' / ' + (maxPage + 1), 350, 269, 17);
    }
    cards.forEach((value, i) =>
      card('card_' + value, value, 55 + i % 4 * 102, 326 + Math.floor(i / 4) * 71,
        wild === null && legal.has(value), wild === value));
    if (wild === null) {
      if (page > 0) control('hand_prev', t('pile_cards_prev'));
      if (page < maxPage) control('hand_next', t('pile_cards_next'));
    }
    return {scene, local_state: {key, page, wild}, ...(move ? {make_move: move} : {})};
  },
};
