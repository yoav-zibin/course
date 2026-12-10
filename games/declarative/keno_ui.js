// WORDS is supplied by the declarative dice package builder.
const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, parts = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (_, name) => parts[name] ?? '');
    const scene = {pieces: [], labels: [], controls: []};
    const label = (id, content, x, y, fontSize, color = '#f6f8fb', width = 426) => {
      const length = Array.from(content).reduce((sum, char) =>
        sum + (/[\p{Script=Han}\p{Extended_Pictographic}]/u.test(char) ? 1 : 0.64), 0);
      scene.labels.push({id, text: content, x, y, font_size: Math.min(fontSize, width / Math.max(1, length)), color});
    };
    if (!view.scores) {
      label('status', text('waiting'), 18, 18, 24);
      return {scene};
    }

    const player = i => state.players?.[i]?.name || text('seat_name', {n: i + 1});
    const over = view.done || state.status === 'over';
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const seat = state.acting_for_player_index;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.turn_of_player_indices?.includes(seat) && view.actions?.length > 0;
    const status = over
      ? view.done ? Number.isInteger(view.winner) ? text('winner', {name: player(view.winner)}) : text('draw') : text('finished')
      : state.replay ? text('replay')
      : active ? text('your_turn') : text('seat_turn', {name: player(turn)});
    label('status', status, 18, 14, 26, '#f6f8fb', 292);
    label('round', text('round_progress', {n: Math.min(view.round, 8)}), 326, 18, 19, '#c3d5e4', 118);
    for (const [i, score] of view.scores.entries()) {
      const color = (over ? view.winner === i : turn === i) ? '#ffe096' : '#d8e6f0';
      label('score_' + i, text('score', {name: player(i), n: score}), 18, 50 + i * 24, 20, color);
    }

    const draw = view.roll || [];
    if (draw.length) {
      const ticket = view.choice;
      const hits = ticket.filter(n => draw.includes(n)).length;
      const delta = view.net > 0 ? '+' + view.net : '−' + Math.abs(view.net);
      // The rules advance the seat immediately after every ticket, including the last.
      label('last_ticket', text('last_ticket', {name: player(1 - view.seat), numbers: ticket.join(' · ')}), 18, 110, 21);
      label('result', text('ticket_result', {n: hits, delta}), 18, 136, 20, view.net > 0 ? '#ffe096' : '#ffbfb3');
      label('draw_heading', text('draw_heading'), 18, 161, 17, '#c3d5e4');
      draw.forEach((n, i) => {
        const hit = ticket.includes(n);
        scene.pieces.push({
          id: 'draw_' + i, type: hit ? 'hit' : 'drawn', board: 'table',
          position: {x: 28 + (i % 10) * 45, y: 190 + Math.floor(i / 10) * 26},
          text: (hit ? '✓' : '') + n,
          aria_label: text(hit ? 'matched_number' : 'number', {n}),
          animation: {kind: 'pulse', key: 'draw-' + state.move_count},
        });
      });
    } else {
      label('first_draw', text('first_draw'), 18, 114, 21, '#c3d5e4');
    }

    const sameTurn = active && previous?.turn === state.move_count && previous?.seat === seat;
    let ticket = sameTurn ? [...previous.ticket] : [];
    const presets = active ? view.actions.map(move => move.list) : [];
    let makeMove;
    if (active) {
      const event = message.event;
      const num = event?.type === 'tap' && /^ticket_(\d+)$/.exec(event.id);
      if (num) {
        const n = Number(num[1]);
        if (ticket.includes(n)) ticket = ticket.filter(value => value !== n);
        else if (n >= 1 && n <= 80 && ticket.length < 3) ticket.push(n);
      }
      if (event?.type === 'change' && event.id === 'preset') {
        const preset = presets.findIndex((_, i) => event.value === 'preset_' + i);
        if (preset >= 0) ticket = [...presets[preset]];
        else if (event.value === 'custom') ticket = [];
      }
      ticket.sort((a, b) => a - b);
      if (event?.type === 'tap' && event.id === 'submit_ticket' && ticket.length === 3) {
        makeMove = {a: 'bet', list: ticket};
      }
      const preset = presets.findIndex(list => list.every((n, i) => n === ticket[i]));
      scene.controls.push({
        id: 'preset', kind: 'choice', label: text('choose_preset'),
        value: preset < 0 ? 'custom' : 'preset_' + preset,
        options: [{value: 'custom', label: text('custom')}, ...presets.map((list, i) => ({
          value: 'preset_' + i, label: list.join(' · '),
        }))],
      });
      scene.controls.push({
        id: 'submit_ticket', kind: 'button', label: text('submit_draw'), disabled: ticket.length !== 3,
      });
    }

    if (active) {
      const hint = ticket.length === 3
        ? text('ready', {numbers: ticket.join(' · ')})
        : text('pick_progress', {n: ticket.length});
      label('ticket_hint', hint, 18, 241, 21, '#a8e8fd');
    }
    for (let n = 1; n <= 80; n++) {
      const position = {x: 28 + ((n - 1) % 10) * 45, y: 282 + Math.floor((n - 1) / 10) * 44};
      const selected = ticket.includes(n);
      const actionable = active && (selected || ticket.length < 3);
      const shownInDraw = !active && draw.includes(n);
      const matched = shownInDraw && view.choice.includes(n);
      const type = selected ? 'picked' : actionable ? 'number' :
        matched ? 'board_hit' : shownInDraw ? 'board_drawn' : 'unavailable';
      scene.pieces.push({
        id: 'ticket_' + n, type, board: 'table', position, text: String(n),
        ...(actionable ? {
          actions: ['tap'], selected, aria_label: text(selected ? 'remove_number' : 'pick_number', {n}),
        } : {}),
      });
    }
    return {scene, local_state: {turn: state.move_count, seat, ticket}, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
