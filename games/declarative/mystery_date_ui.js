const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view;
    const strings = state.strings;
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
    const names = Object.fromEntries(state.players.map((player, index) => [
      player.player_index ?? index, Array.from(player.name ?? player.display_name).slice(0, 14).join(''),
    ]));
    const dates = t('date_names').split('|');
    const over = state.status === 'over' || view.over;
    const playing = state.status === 'ongoing' && !over;
    const active = playing && !state.replay && state.acting_for_player_index === view.seat;
    const seat = state.turn_of_player_indices?.[0] ?? view.seat;
    const scene = { labels: [], pieces: [], controls: [] };
    const label = (id, text, x, y, font_size, color = '#f9ede5') =>
      scene.labels.push({ id, text, x, y, font_size, color });
    const mark = (id, type, x, y) =>
      scene.pieces.push({ id, type, board: 'table', position: { x, y }, actions: [] });

    const status = over
      ? view.winner != null ? t('wins', { name: names[view.winner] }) : t(view.draw ? 'draw' : 'ended')
      : playing ? t(active ? 'your_move' : 'waiting_for', { name: names[seat] }) : t('ready');
    label('status', status, 16, 10, 24);
    label('deck', t('deck_left', { n: view.deck_left }), 16, 45, 19, '#f4ce90');
    view.sizes.forEach((count, index) => {
      label('seat_' + index, t('cards_label', { name: names[index], n: count }),
        16 + (index % 2) * 202, 77 + Math.floor(index / 2) * 25, 15,
        playing && index === seat ? '#f4ce90' : '#dbc8d0');
    });

    if (view.your_seat >= 0) {
      label('hand', t('your_hand'), 16, 148, 22);
      label('goal', t('three_to_open'), 16, 177, 17, '#dbc8d0');
      dates.forEach((date, index) => {
        const y = 221 + index * 31;
        const count = view.hand.filter(card => card === index).length;
        const complete = count >= 3;
        mark('suit_' + index, 'suit_' + index, 28, y);
        label('date_name_' + index, date, 49, y - 11, 18);
        for (let slot = 0; slot < 3; slot++) {
          const type = slot < count ? 'suit_' + index : 'empty';
          mark('slot_' + index + '_' + slot, type, 284 + slot * 28, y);
        }
        label('count_' + index, count + '/3', 365, y - 11, 17, complete ? '#f4ce90' : '#dbc8d0');
      });
      const duds = view.hand.filter(card => card === 9).length;
      if (duds) label('dealt_duds', t('dealt_duds', { n: duds }), 16, 327, 16, '#dbc8d0');
    }

    const last = view.last;
    if (last) {
      const key = last.kind === 'draw' && last.date !== null ? 'draw_private' : last.kind + '_result';
      label('last_actor', t('last_turn', { name: names[last.seat] }), 16, 361, 17, '#dbc8d0');
      label('last_result', t(key, { date: dates[last.date] }), 16, 385, 18, '#f4ce90');
    }
    if (view.over && last?.kind !== 'match') {
      label('finish', t(view.deck_left === 0 ? 'deck_end' : 'turn_limit'), 16, 418, 17);
    }

    let move;
    for (const option of active ? view.options : []) {
      const id = option.go ? 'draw_card' : 'date_' + option.date;
      const title = option.go ? t('draw_word') : t('date_label', { thing: dates[option.date] });
      scene.controls.push({ id, kind: 'button', label: title });
      if (message.event?.type === 'tap' && message.event.id === id) {
        move = option;
      }
    }
    return move ? { scene, make_move: move } : { scene };
  },
};
