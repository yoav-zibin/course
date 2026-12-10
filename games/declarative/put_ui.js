const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const players = state.players || [];
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && seat === turn && Number.isInteger(seat);
    const choices = active ? view.choices || [] : [];
    const over = state.status === 'over' || view.phase === 'over';
    const words = {...WORDS, ...state.strings};
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const actions = new Map();
    const gold = '#ffdc91';
    const mint = '#c1e8db';
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, field) => args[field] ?? token);
    const name = index => {
      const value = players[index]?.name || text('table_player', {n: index + 1});
      const chars = Array.from(value);
      return chars.length > 13 ? chars.slice(0, 12).join('') + '…' : value;
    };
    const face = card => card.slice(0, -1) + {S: '♠', H: '♥', D: '♦', C: '♣'}[card.slice(-1)];
    const label = (id, value, x, y, size = 15, color = '#fcf4e3') => {
      scene.labels.push({id, text: value, x, y, font_size: size, color});
    };
    const card = (id, value, x, y, move) => {
      const position = {x, y};
      const display = face(value);
      const type = /[HD]$/.test(value) ? 'red_card' : 'black_card';
      if (move) scene.pieces.push({id: 'rim_' + id, board: 'table', type: 'halo', position, actions: []});
      scene.pieces.push({id, board: 'table', type, position, text: display, actions: []});
      if (!move) return;
      const target = 'play_' + value;
      scene.targets.push({id: target, board: 'table', position, color: '#ffffff00',
        hit_area: {x: -40, y: -47, width: 80, height: 94}, aria_label: text('play_card', {card: display})});
      actions.set(target, move);
    };

    if (!Array.isArray(view.scores)) {
      label('status', text('waiting_platform'), 16, 16);
      return {scene};
    }

    let status = text('spectating');
    if (over) status = Number.isInteger(view.winner) && view.winner >= 0
      ? text('board_wins', {name: name(view.winner)}) : text('board_finished');
    else if (state.replay) status = text('replay', {index: state.replay.index, total: state.replay.total});
    else if (active) status = text('your_move', {name: name(seat)});
    else if (Number.isInteger(turn)) status = text('board_wait', {name: name(turn)});
    label('status', status, 16, 11, 22, gold);

    view.scores.forEach((points, index) => {
      const x = 16 + index * 169;
      const color = !over && turn === index ? gold : mint;
      label('player_' + index, name(index), x, 47, 16, color);
      label('score_' + index, text('points_tricks', {points, tricks: view.tricks[index]}), x, 68, 14);
    });
    label('hand_info', text('hand_info', {number: view.hand_number, dealer: name(view.dealer)}), 16, 93, 14, mint);
    label('rank_order', text('rank_order'), 16, 115, 15, mint);

    const current = view.trick?.cards || [];
    const last = view.last_trick;
    const finished = current.length === 2 || (!current.length && last);
    const showing = current.length ? current : last?.cards || [];
    if (!over || showing.length) label('trick_title', finished ? text('completed_trick') : text('table_trick', {n: view.trick_number + 1}),
      16, 148, 16, gold);
    showing.forEach(({card: value, player}) => {
      const x = 98 + player * 164;
      card('table_' + player, value, x, 206);
      label('played_' + player, name(player), x - 38, 248, 13);
    });
    if (last) {
      const key = last.winner === -1 ? 'trick_tied' : 'trick_won';
      label('trick_result', text(key, {name: last.winner >= 0 ? name(last.winner) : undefined,
        first: face(last.cards[0].card), second: face(last.cards[1].card)}), 16, 273, 14, mint);
    }
    if (view.last_hand) {
      const {winner, reason} = view.last_hand;
      const key = {draw: 'hand_draw', put: 'hand_put', fold: 'hand_fold',
        put_fold: 'hand_put_fold', tricks: 'hand_won'}[reason];
      label('hand_result', text(key, {name: name(winner), folder: name(1 - winner)}), 16, 295, 15);
    }

    const hasCards = choices.some(choice => choice.card);
    const responding = !over && view.phase === 'put_response';
    if (responding) {
      label('prompt', text('challenge_by', {name: name(view.put_by)}), 16, 322, 17, gold);
      label('consequence', text('challenge_terms'), 16, 346, 14);
    } else if (!over && view.put_seen) {
      label('prompt', text('deciding_hand'), 16, 322, 16, gold);
    } else if (choices.some(choice => choice.action === 'put')) {
      label('prompt', text('call_put_hint'), 16, 322, 15, mint);
    }
    if (!over && view.hand?.length) {
      label('hand_label', text(hasCards ? 'tap_card' : 'hand_label'), 16, 366, 15, mint);
      view.hand.forEach((value, index) =>
        card('hand_' + value, value, 180 + (index - (view.hand.length - 1) / 2) * 99, 422,
          choices.find(choice => choice.card === value)));
    }

    for (const move of choices) {
      if (!move.action) continue;
      const id = move.action;
      const key = id === 'see' ? 'accept_put' : id === 'fold' ? 'fold_point' : 'put_button';
      scene.controls.push({id, label: text(key), kind: 'button'});
      actions.set(id, move);
    }

    const move = message.event?.type === 'tap' ? actions.get(message.event.id) : undefined;
    return move ? {scene, make_move: move} : {scene};
  }
};
