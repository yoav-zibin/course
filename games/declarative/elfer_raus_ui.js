const COLORS = {
  R: {name: 'row_red', mark: '◆'},
  Y: {name: 'row_yellow', mark: '▲'},
  G: {name: 'row_green', mark: '✚'},
  B: {name: 'row_blue', mark: '●'},
};

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 16).join(''));
    const seat = state.acting_for_player_index;
    const turn = view.to_move;
    const over = view.phase === 'over' || state.status === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay &&
      state.turn_of_player_indices?.includes(seat);
    const legal = new Set(active ? view.legal : []);
    const ongoing = !over && state.status === 'ongoing';

    // There are at most eight legal cards. Keep all of them on the first page.
    const hand = [...view.hand.filter(card => legal.has(card)), ...view.hand.filter(card => !legal.has(card))];
    const pageSize = 12;
    const maxPage = Math.max(0, Math.ceil(hand.length / pageSize) - 1);
    const key = state.move_count + ':' + seat + ':' + active;
    let page = previous?.key === key ? previous.page : 0;
    const tap = event?.type === 'tap' ? event.id : '';
    if (tap === 'cards_back') page -= 1;
    if (tap === 'cards_more') page += 1;
    page = Math.max(0, Math.min(maxPage, page));

    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const moves = new Map();
    const label = (id, text, x, y, font_size, color = '#f7efdb') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    const button = (id, text, enabled, move) => {
      scene.controls.push({id, label: text, kind: 'button', disabled: !enabled});
      if (enabled && move) moves.set(id, move);
    };

    let status;
    if (over) {
      status = view.winner != null ? t('wins', {name: names[view.winner]}) :
        view.drawn_game ? t('draw_game') : t('over');
    } else {
      status = active ? t('fast_move') : t('fast_wait', {name: names[turn]});
    }
    label('status', status, 14, 9, 27, '#ffe19c');

    const action = view.last_action;
    let feedback = '';
    if (over && view.drawn_game) {
      feedback = t('result_tie');
    } else if (over && view.winner != null) {
      const winner = view.winner;
      const count = view.hand_counts[winner];
      feedback = count === 0 ? t('result_empty') :
        count === view.hand_counts[1 - winner] ? t('result_pips') : t('result_count');
    } else if (action) {
      const name = names[action.seat];
      feedback = action.type === 'play'
        ? t('played_card', {name, color: t(COLORS[action.card[0]].name), number: action.card.slice(1)})
        : t(action.type === 'draw' ? 'drew_card' : 'ended_turn', {name});
    } else if (!ongoing && !state.replay) {
      feedback = t('over');
    }
    if (feedback) label('feedback', feedback, 14, 46, 16, '#bde1d6');

    view.hand_counts.forEach((count, index) => {
      label('count_' + index, names[index] + ' · ' + count, 14 + index * 204, 72, 17,
        ongoing && index === turn ? '#ffe19c' : '#f7efdb');
    });

    Object.entries(COLORS).forEach(([color, {name, mark}], index) => {
      const y = 119 + index * 38;
      label('row_name_' + color, mark + ' ' + t(name), 19, y - 11, 17);
      const row = view.rows[color];
      if (!row) {
        piece('next_' + color + '11', 'next', 251, y, '11');
        return;
      }
      const [low, high] = row;
      const rackCard = (rank, x) => {
        const card = color + rank;
        if (action?.card === card) piece('recent_' + card, 'recent', x, y);
        piece('card_' + card, 'row_' + color, x, y, String(rank));
      };
      rackCard(11, 251);
      if (low < 11) rackCard(low, 194);
      if (high > 11) rackCard(high, 308);
      if (low > 1) piece('next_' + color + (low - 1), 'next', 137, y, '‹ ' + (low - 1));
      if (high < 20) piece('next_' + color + (high + 1), 'next', 365, y, (high + 1) + ' ›');
    });

    label('stock', t('stock_count', {count: view.stock_count}), 14, 262, 16);
    if (ongoing) label('draws', t('draws_used', {count: view.turn_draws}), 209, 262, 15);
    if (active) {
      const required = view.legal.find(card => card.slice(1) === '11');
      const opening = required && Object.values(view.rows).every(row => row === null);
      const hint = opening ? t('open_with', {color: t(COLORS[required[0]].name)}) :
        required ? t('play_elevens') :
        legal.size ? t('play_highlighted') :
        view.can_draw ? t('draw_next') : t('end_button');
      label('hint', hint, 14, 290, 17, '#ffe19c');
    } else if (state.replay) {
      label('hint', t('replay', {index: state.replay.index, total: state.replay.total}), 14, 290, 17);
    }

    if (hand.length) {
      const suffix = maxPage ? ' · ' + (page + 1) + '/' + (maxPage + 1) : '';
      label('hand', t('hand_label') + suffix, 14, 320, 18, '#bde1d6');
    }
    hand.slice(page * pageSize, (page + 1) * pageSize).forEach((card, index) => {
      const id = 'hand_' + card;
      const x = 43 + (index % 6) * 66;
      const y = 373 + Math.floor(index / 6) * 63;
      const {name, mark} = COLORS[card[0]];
      const rank = card.slice(1);
      if (legal.has(card)) {
        piece('legal_' + card, 'legal', x, y);
        scene.targets.push({id, board: 'main', position: {x, y}, color: '#00000000',
          aria_label: t('play_card', {color: t(name), number: rank}),
          hit_area: {x: -31, y: -29, width: 62, height: 58}});
        moves.set(id, {type: 'play', card});
      }
      piece('card_' + card, 'hand_' + card[0], x, y, mark + ' ' + rank);
    });
    if (active) {
      button('draw', t('draw_button'), view.can_draw, {type: 'draw'});
      button('end', t('end_button'), view.can_end, {type: 'end'});
    }
    if (maxPage) {
      button('cards_back', t('fast_back'), page > 0);
      button('cards_more', t('fast_more'), page < maxPage);
    }
    const move = moves.get(tap);
    return {scene, local_state: {key, page}, ...(move ? {make_move: move} : {})};
  },
};
