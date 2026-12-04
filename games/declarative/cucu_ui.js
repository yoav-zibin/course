const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g,
      (token, name) => args[name] ?? token);
    const playerName = seat => state.players?.[seat]?.name || text('table_player', {n: seat + 1});
    function shortName(seat) {
      const name = Array.from(playerName(seat));
      return name.length > 14 ? name.slice(0, 13).join('') + '…' : name.join('');
    }
    const ink = '#fff5df';
    const muted = '#d4e4db';
    const gold = '#ffda8f';
    const loss = '#ffb6a9';
    function label(id, value, x, y, font_size = 21, color = ink) {
      scene.labels.push({id, text: value, x, y, font_size, color});
    }
    function paragraph(id, value, y, color) {
      // Canvas labels do not wrap. Budget extra width for full-width scripts.
      const lines = [];
      let line = '';
      const width = value => Array.from(value, char => /[\u2e80-\uffef]/u.test(char) ? 2 : 1)
        .reduce((total, width) => total + width, 0);
      const words = value.includes(' ') ? value.split(/\s+/u) : Array.from(value);
      const separator = value.includes(' ') ? ' ' : '';
      for (const word of words) {
        const next = line ? line + separator + word : word;
        if (line && width(next) > 36) {
          lines.push(line);
          line = word;
        } else {
          line = next;
        }
      }
      if (line) lines.push(line);
      lines.forEach((line, index) => label(id + '_' + index, line, 20, y + index * 22, 19, color));
    }
    const suits = {S: '♠', H: '♥', D: '♦', C: '♣'};
    const face = value => value.slice(0, -1) + suits[value.slice(-1)];
    const seat = state.acting_for_player_index;
    const acting = state.turn_of_player_indices?.[0];
    const over = state.status === 'over' || view.phase === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay &&
      seat != null && seat === acting;

    if (view.round == null) {
      label('status', text('waiting_platform'), 20, 18, 27);
      return {scene};
    }

    const winner = view.winner;
    const heading = over ? (view.draw ? text('board_draw') :
        Number.isInteger(winner) ? text('board_wins', {name: shortName(winner)}) : text('board_finished')) :
      active ? text('board_turn') :
        Number.isInteger(acting) ? text('board_wait', {name: shortName(acting)}) : text('waiting_platform');
    label('status', heading, 20, 14, 30, gold);
    label('round', text('round_info', {round: view.round, dealer: shortName(view.dealer)}), 20, 52, 23);

    view.lives.forEach((count, index) => {
      const template = view.alive[index] ? 'player_line' : 'player_line_out';
      label('player_' + index, text(template, {name: shortName(index), count}),
        20, 94 + index * 31, 20, index === acting && !over ? gold : muted);
    });

    if (!over && view.my_card) {
      label('hand', text('your_card'), 322, 92, 18, muted);
      const value = view.my_card;
      const red = value.endsWith('H') || value.endsWith('D');
      scene.pieces.push({id: 'card_hand', board: 'table',
        type: red ? 'red_card' : 'black_card', position: {x: 381, y: 153},
        text: face(value), actions: [], aria_label: text('card_line', {name: text('your_card'), card: face(value)})});
    }

    const event = view.last_event;
    if (event) {
      paragraph('last_action', text('event_' + event.type, {
        name: shortName(event.seat),
        other: event.other == null ? '' : shortName(event.other)
      }), 216, ink);
    } else {
      paragraph('goal', text('lowest_loses'), 216, ink);
    }

    const reveal = view.last_round;
    if (reveal) {
      label('reveal', text('reveal_title', {round: reveal.round}), 20, 293, 23, gold);
      let row = 0;
      reveal.cards.forEach((value, index) => {
        if (!value) return;
        const lost = reveal.losers.includes(index);
        label('revealed_' + index, text(lost ? 'revealed_loser' : 'card_line',
          {name: shortName(index), card: face(value)}), 20, 326 + row * 26, 21, lost ? loss : ink);
        row += 1;
      });
      if (reveal.voided) paragraph('round_saved', text('round_saved'), 326 + row * 26, muted);
    } else {
      label('rank_hint', text('rank_hint'), 20, 293, 23, gold);
    }

    const choices = new Map();
    for (const move of active ? view.choices || [] : []) {
      const caption = move.action === 'keep' ? text('keep_button') :
        view.swap_target == null ? text('swap_stock_button') :
          text('swap_next_button', {name: shortName(view.swap_target)});
      scene.controls.push({id: move.action, kind: 'button', label: caption});
      choices.set(move.action, move);
    }
    const move = message.event?.type === 'tap' ? choices.get(message.event.id) : null;
    return move ? {scene, make_move: move} : {scene};
  }
};
