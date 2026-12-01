const TICKETS_PER_PAGE = 4;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const cards = view.cards || [];
    const draws = view.drawn || [];
    const last = draws[draws.length - 1];
    const winners = view.winners || [];
    const maxPage = Math.max(0, Math.ceil(cards.length / TICKETS_PER_PAGE) - 1);
    let page = previous?.seat === seat ? previous.page : Math.floor((seat || 0) / TICKETS_PER_PAGE);
    page = Math.max(0, Math.min(maxPage, page + Number(event === 'next') - Number(event === 'previous')));
    const scene = {pieces: [], labels: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f7e9d1') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, x, y, text) => scene.pieces.push({id, type, board: 'table', position: {x,y},
      ...(text === undefined ? {} : {text})});
    const control = (id, key) => scene.controls.push({id, kind: 'button', label: text(key)});
    const name = i => state.players?.[i]?.name;
    label('title', text('title'), 24, 14, 31);
    if (winners.length) label('status', text('winner', {name: winners.map(name).join(' · ')}), 25, 55, 21);
    else if (active) label('status', text('board_turn'), 25, 55, 21);
    else if (turn !== undefined) label('status', text('board_wait', {name: name(turn)}), 25, 55, 21);
    if (last !== undefined) {
      piece('last_draw', 'ball', 67, 129, String(last));
      label('recent', text('drawn', {drawn: draws.slice(-9).join(' · ')}), 119, 117, 20, '#edcf94');
    }
    for (const [slot, ticket] of cards.slice(page * TICKETS_PER_PAGE, (page + 1) * TICKETS_PER_PAGE).entries()) {
      const i = page * TICKETS_PER_PAGE + slot;
      const x = 159 + slot % 2 * 300;
      const y = 278 + Math.floor(slot / 2) * 212;
      piece('ticket_' + i, winners.includes(i) ? 'winning_ticket' : 'ticket', x, y);
      label('player_' + i, name(i), x - 120, y - 85, 18, winners.includes(i) ? '#6a432c' : '#293d39');
      for (const [r,row] of ticket.entries()) {
        for (const [c, value] of row.entries()) {
          piece(`number_${i}_${r}_${c}`, draws.includes(value) ? 'hit' : 'number',
            x + (c - 2) * 47, y - 32 + r * 49, String(value));
        }
      }
    }
    if (active) control('draw', 'draw');
    if (page > 0) control('previous', 'ticket_prev');
    if (page < maxPage) control('next', 'ticket_next');
    return {scene, local_state: {page, seat}, ...(active && event === 'draw' ? {make_move: {draw: true}} : {})};
  }
};
