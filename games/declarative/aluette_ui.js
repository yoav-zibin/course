const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...SOURCE_STRINGS, ...state.strings};
    const t = (key, params = {}) => strings[key].replace(/\{(\w+)\}/g, (_, field) => String(params[field]));
    const scene = {pieces: [], targets: [], labels: []};
    const label = (id, text, x, y, font_size = 20, color = '#fff6e2') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const short = (value, size) => {
      const chars = Array.from(value);
      return chars.length > size ? chars.slice(0, size - 1).join('') + '…' : value;
    };
    const name = (seat, size = 15) => short(state.players[seat]?.name || String(seat + 1), size);
    const active = state.status === 'ongoing' && !state.replay && view.turn !== null &&
      state.acting_for_player_index === view.turn && (state.turn_of_player_indices || []).includes(view.turn);
    const legal = new Set(active ? view.legal : []);
    const over = view.turn === null && view.results.length === 9;
    const status = over
      ? view.leader === null ? t('draw') : t('win', {team: view.leader % 2 === 0 ? 'A' : 'B'})
      : active ? t('choose') : view.turn === null ? t('waiting') : t('turn', {name: name(view.turn)});
    label('status', status, 16, 12, 26, '#ffdb93');
    if (over && view.leader !== null) {
      label('reason', t(view.scores.filter(score => score === view.scores[view.leader]).length > 1 ? 'first' : 'most',
        {name: name(view.leader), count: view.scores[view.leader]}), 16, 49, 18);
    } else if (state.replay) {
      label('reason', t('replay'), 16, 49, 18);
    } else if (!over) {
      label('reason', t('any'), 16, 49, 18);
    }

    for (let seat = 0; seat < 4; seat++) {
      const column = seat % 2;
      const x = 24 + column * 210;
      const y = 91 + Math.floor(seat / 2) * 38;
      const isTurn = seat === view.turn;
      const isViewer = seat === (state.acting_for_player_index ?? state.my_player_index);
      const text = (isTurn ? '▸ ' : '') + name(seat, 11) + (isViewer ? ' · ' + t('you') : '');
      label('name_' + seat, short(text, 17), x, y, 17, isTurn ? '#ffdb93' : '#fff6e2');
      label('score_' + seat, String(view.scores[seat]), x + 166, y, 20);
    }
    label('team_a', t('team', {team: 'A'}), 24, 70, 16, '#b8eee2');
    label('team_b', t('team', {team: 'B'}), 234, 70, 16, '#ffcdba');
    label('score_title', t('tricks_won'), 16, 157, 16, '#c1ded6');

    const current = view.current.length > 0;
    const showPrevious = !current && view.previous.length > 0;
    const plays = showPrevious ? view.previous : view.current;
    const trick = showPrevious ? view.results.length : view.results.length + 1;
    label('trick_title', t(showPrevious ? 'completed' : 'trick', {number: trick}), 16, 187, 23);
    const addCard = (card, x, y, playable = false) => {
      const title = t('suit_' + card.slice(-1), {rank: card.slice(0, -1)});
      scene.pieces.push({
        id: 'card_' + card, type: 'card', asset: 'face_' + card,
        board: 'table', position: {x, y}, actions: playable ? ['tap'] : [],
        aria_label: playable ? t('play', {card: title}) : title,
      });
    };
    plays.forEach(({card, seat}, i) => {
      const x = 70 + i * 100;
      addCard(card, x, 266);
      label('played_' + i, name(seat, 9), x - 36, 308, 16);
    });
    if (view.results.length) {
      const winner = view.results[view.results.length - 1];
      label('previous', winner === null ? t('spoiled') : t('took', {name: name(winner)}), 16, 337, 20);
    } else if (!plays.length) {
      label('empty_trick', t('lead', {name: name(view.turn ?? 0)}), 16, 251, 21);
    }

    if (view.hand.length) label('hand_title', t('hand'), 16, 370, 22);
    view.hand.forEach((card, i) => {
      const row = Math.floor(i / 5);
      const count = Math.min(5, view.hand.length - row * 5);
      const x = 220 - (count - 1) * 42 + (i % 5) * 84;
      addCard(card, x, 434 + row * 88, legal.has(card));
    });

    const out = {scene};
    if (event?.type === 'tap' && event.id?.startsWith('card_')) {
      const card = event.id.slice(5);
      if (legal.has(card)) out.make_move = {card};
    }
    return out;
  },
};
