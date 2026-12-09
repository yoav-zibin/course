const SUITS = '♣♦♥♠';
const TABLE_PAGE_SIZE = 12;

function face(card) {
  const rank = '23456789TJQKA'[card % 13];
  return (rank === 'T' ? '10' : rank) + SUITS[Math.floor(card / 13)];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    const names = state.players.map(player => Array.from(player.name).slice(0, 16).join(''));
    const ended = state.status === 'over' || view.winners.length > 0;
    const live = state.status === 'ongoing' && !ended && !state.replay;
    const active = live && state.acting_for_player_index === view.seat;
    const maxPage = Math.max(0, Math.ceil(view.table.length / TABLE_PAGE_SIZE) - 1);
    const key = state.move_count + ':' + view.seat;
    let page = previous?.key === key ? Math.min(previous.page, maxPage) : 0;
    const tap = event?.type === 'tap' ? event.id : null;
    if (tap === 'table_next') page = Math.min(page + 1, maxPage);
    if (tap === 'table_prev') page = Math.max(0, page - 1);

    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, y, size = 22, color = '#fff1d8', x = 25) =>
      scene.labels.push({id, text, x, y, font_size: size, color});
    const card = (id, value, position, playable) => {
      const text = face(value);
      if (playable) scene.pieces.push({id: 'highlight_' + id, type: 'highlight', position, board: 'main', actions: []});
      scene.pieces.push({id: 'face_' + id, type: /[♦♥]$/.test(text) ? 'red' : 'dark',
        position, board: 'main', text, actions: []});
    };

    let status = t('board_wait', {name: names[view.seat]});
    if (active) status = t('board_turn');
    else if (view.winners.length === 1) status = t('board_wins', {name: names[view.winners[0]]});
    else if (view.winners.length > 1) status = t('board_draw');
    else if (ended) status = t('tab_ended');
    else if (state.replay) status = t('tab_replay');
    label('title', t('title'), 12, 28);
    label('status', status, 47, 24, '#f1cd80');
    view.counts.forEach((count, seat) => label('score_' + seat,
      t('tab_score', {name: names[seat], points: view.scores[seat], count}), 81 + seat * 26));

    const last = view.last_play;
    if (last) {
      const args = {name: names[last.seat], card: face(last.card), count: last.count, points: last.bonus};
      label('last', t('tab_played', args), 140);
      label('effect', t(last.bonus ? 'tab_swept' : last.count ? 'tab_took' : 'tab_placed', args), 166);
    }

    label('table', t('pile_table'), 206, 23, '#f1cd80');
    if (!view.table.length) label('empty', t('tab_empty'), 291);
    view.table.slice(page * TABLE_PAGE_SIZE, (page + 1) * TABLE_PAGE_SIZE).forEach((value, i) =>
      card('table_' + value, value, {x: 70 + i % 6 * 96, y: 278 + Math.floor(i / 6) * 83}, false));
    if (maxPage) label('page', (page + 1) + '/' + (maxPage + 1), 206, 22, '#fff1d8', 528);
    if (page > 0) scene.controls.push({id: 'table_prev', label: t('pile_table_prev'), kind: 'button'});
    if (page < maxPage) scene.controls.push({id: 'table_next', label: t('pile_table_next'), kind: 'button'});

    let move;
    if (view.hand.length && !ended) {
      label('hand', t('pile_hand'), 415, 23, '#f1cd80');
      if (active) label('hint', t('tab_hint'), 444, 20);
      view.hand.forEach((value, i) => {
        const id = 'card_' + value;
        const position = {x: 70 + i * 96, y: 518};
        card(id, value, position, active);
        if (!active) return;
        const count = view.captures[i];
        label('preview_' + value, count ? '+' + count : '–', 563, 22, '#fff1d8', position.x - 12);
        scene.targets.push({id, board: 'main', position, color: '#00000000',
          aria_label: t(count ? 'tab_play_capture' : 'tab_play_place', {card: face(value), count}),
          hit_area: {x: -43, y: -41, width: 86, height: 82}});
        if (tap === id) move = {card: value};
      });
    }
    return {scene, local_state: {key, page}, ...(move ? {make_move: move} : {})};
  },
};
