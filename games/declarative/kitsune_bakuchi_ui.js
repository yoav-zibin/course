const DICE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const ROUNDS = 8;

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over' || view.done;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      Number.isInteger(turn) && state.acting_for_player_index === turn;
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const player = index => {
      const name = (state.players || []).find(seat => seat.player_index === index)?.name ||
        text('seat_name', {n: index + 1});
      const characters = Array.from(name);
      return characters.length > 10 ? characters.slice(0, 9).join('') + '…' : name;
    };

    const scene = {pieces: [], labels: []};
    const label = (id, content, x, y, font_size, color = '#fff3dd') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const tile = (id, type, x, y, content, aria_label, actions = []) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, text: content, aria_label, actions});

    const gold = '#f4cf83';
    let status = text('waiting');
    if (view.done) {
      status = Number.isInteger(view.winner) ? text('winner', {name: player(view.winner)}) : text('draw');
    } else if (over) {
      status = text('match_ended');
    } else if (state.replay) {
      status = text('replay');
    } else if (Number.isInteger(turn)) {
      status = text('seat_turn', {name: player(turn)});
    }
    label('status', status, 16, 12, 23);
    if (Number.isInteger(view.round)) {
      label('round', text('round_progress', {n: Math.min(view.round, ROUNDS)}), 16, 45, 17, gold);
    }
    (view.scores || []).forEach((score, i) => {
      const x = 23 + i * 172;
      label(`name_${i}`, player(i), x, 80, 18, !over && i === turn ? gold : '#fff3dd');
      label(`score_${i}`, text('points', {n: score}), x, 107, 17);
    });

    const roll = view.roll || [];
    const triple = roll.length === 3 && roll.every(value => value === roll[0]);
    if (roll.length) {
      // Every wager flips the seat, including the last wager of the match.
      label('roll_heading', text('last_wager', {name: player(1 - view.seat), n: view.choice[1]}), 23, 157, 17);
      const net = view.net > 0 ? `+${view.net}` : String(view.net).replace('-', '−');
      label('net', text(triple ? 'triple_result' : 'miss_result', {net}), 23, 252, 19, triple ? gold : '#fff3dd');
    } else {
      label('roll_heading', text('first_roll'), 23, 157, 17);
    }
    for (let i = 0; i < 3; i++) {
      const value = roll[i];
      tile(`die_${i}`, triple ? 'triple_die' : value ? 'die' : 'unrolled_die',
        100 + 80 * i, 213, value ? DICE[value - 1] : '–',
        value ? text('die_face', {n: i + 1, value}) : text('unrolled', {n: i + 1}));
    }
    label('payout', text('payout'), 16, 295, 16);

    let makeMove;
    const actions = active ? view.actions || [] : [];
    if (actions.length) {
      label('roll_prompt', text('roll_prompt'), 16, 329, 18);
      for (const move of actions) {
        const id = `roll_stake_${move.w}`;
        tile(id, 'wager', 64 + 116 * (move.w - 1), 385, text('roll_wager', {n: move.w}),
          text('roll_wager_accessible', {n: move.w}), ['tap']);
        if (message.event?.type === 'tap' && message.event.id === id) makeMove = move;
      }
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
