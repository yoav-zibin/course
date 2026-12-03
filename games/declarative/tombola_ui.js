const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === turn;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const cards = view.cards || [];
    const draws = view.drawn || [];
    const last = draws[draws.length - 1];
    const marked = new Set(draws);
    const winners = view.winners || [];
    const viewer = state.my_player_index ?? seat ?? turn ?? 0;
    let ticketSeat = winners[0] ?? (active && previous?.viewer === viewer ? previous.ticketSeat : viewer);
    if (active && cards.length) {
      if (event === 'next') ticketSeat = (ticketSeat + 1) % cards.length;
      if (event === 'previous') ticketSeat = (ticketSeat + cards.length - 1) % cards.length;
    }
    const scene = {pieces: [], labels: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f9f0dc') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, x, y, value, aria) => scene.pieces.push({
      id, type, board: 'table', position: {x, y}, actions: [],
      ...(value === undefined ? {} : {text: String(value)}),
      ...(aria ? {aria_label: aria} : {}),
    });
    const control = (id, key) => scene.controls.push({id, kind: 'button', label: text(key)});
    const name = (i, limit) => {
      const full = state.players?.[i]?.name || String(i + 1);
      const chars = Array.from(full);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : full;
    };

    if (winners.length > 1) label('status', text('shared_win'), 16, 15, 24);
    else if (winners.length) label('status', text('winner', {name: name(winners[0], 10)}), 16, 15, 22);
    else if (active) label('status', text('board_turn'), 16, 15, 24);
    else if (turn != null && state.status === 'ongoing') {
      label('status', text('board_wait', {name: name(turn, 8)}), 16, 15, 19);
    }
    label('goal', text('goal'), 16, 48, 17);
    piece('last_draw', 'ball', 48, 115, last ?? '—', last === undefined ? undefined : text('last_ball', {number: last}));
    label('draw_count', text('draw_count', {count: draws.length}), 92, 89, 16, '#f3d698');
    label('recent', text('drawn', {drawn: draws.slice(-5).join(' · ') || '—'}), 92, 114, 17);

    const ticket = cards[ticketSeat];
    if (ticket) {
      const winningTicket = winners.includes(ticketSeat);
      piece('ticket', winningTicket ? 'winning_ticket' : 'ticket', 192, 241);
      label('ticket_name', text('ticket', {seat: ticketSeat + 1, ticket: name(ticketSeat, 12)}),
        26, 161, 19, '#192f2b');
      for (const [r, row] of ticket.entries()) {
        const count = row.filter(number => marked.has(number)).length;
        const sorted = [...row].sort((a, b) => a - b);
        for (const [c, number] of sorted.entries()) {
          const type = number === last ? 'latest' : marked.has(number) ? 'hit' : 'number';
          piece(`number_${ticketSeat}_${r}_${number}`, type, 48 + c * 56, 205 + r * 45, number);
        }
        piece('row_' + r, count === row.length ? 'row_complete' : 'row_progress',
          330, 205 + r * 45, count + '/5', text('row_progress', {row: r + 1, count}));
      }
    }

    if (cards.length) label('overview', text(winners.length ? 'results' : 'best_rows'), 16, 334, 17);
    for (const [i, card] of cards.entries()) {
      const best = Math.max(...card.map(row => row.filter(number => marked.has(number)).length));
      const x = 16 + (i % 2) * 184;
      const y = 361 + Math.floor(i / 2) * 26;
      const lead = winners.includes(i) ? '✓' : i === turn ? '›' : ' ';
      label('seat_' + i, `${lead} ${i + 1} · ${name(i, 7)}`, x, y, 15,
        winners.includes(i) ? '#f3d698' : '#f9f0dc');
      label('best_' + i, best + '/5', x + 144, y, 15, '#f3d698');
    }

    if (active) {
      control('draw', 'draw');
      if (cards.length > 2) control('previous', 'ticket_prev');
      if (cards.length > 1) control('next', 'ticket_next');
    }
    return {scene, local_state: {ticketSeat, viewer}, ...(active && event === 'draw' ? {make_move: {draw: true}} : {})};
  }
};
