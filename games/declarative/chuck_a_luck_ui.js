const DICE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const over = view.done || state.status === 'over';
    const active = !over && !state.replay && state.status === 'ongoing' &&
      Number.isInteger(seat) && seat === turn;
    const actions = active ? view.actions || [] : [];
    const stakes = [...new Set(actions.map(move => move.w))].sort((a, b) => a - b);
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const prior = previous?.moveCount === state.move_count && previous?.seat === seat ? previous.stake : null;
    const stake = stakes.find(value => event === `stake_${value}`) ??
      (stakes.includes(prior) ? prior : stakes[0]);

    const words = {...WORDS, ...state.strings};
    const text = (key, data = {}) =>
      words[key].replace(/\{(\w+)\}/g, (token, name) => data[name] ?? token);
    const player = index => {
      const name = state.players?.find(row => row.player_index === index)?.name ||
        text('seat_name', {n: index + 1});
      const characters = Array.from(name);
      return characters.length > 14 ? characters.slice(0, 13).join('') + '…' : name;
    };

    const scene = {labels: [], pieces: [], targets: []};
    const label = (id, content, x, y, font_size = 22, color = '#f9f1e4') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const tile = (id, type, x, y, value, aria_label) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, text: String(value),
        actions: [], ...(aria_label ? {aria_label} : {})});
    const choice = (id, type, x, y, width, height, value, aria_label) => {
      tile(`${id}_tile`, type, x, y, value);
      scene.targets.push({id, board: 'table', position: {x, y}, aria_label,
        hit_area: {x: -width / 2, y: -height / 2, width, height}, color: '#00000000'});
    };

    if (view.done) {
      label('status', Number.isInteger(view.winner) ? text('winner', {name: player(view.winner)}) : text('draw'), 18, 12, 28);
    } else if (over) {
      label('status', text('match_ended'), 18, 12, 28);
    } else if (state.replay) {
      label('status', text('replay'), 18, 12, 24);
    } else if (actions.length) {
      label('status', text('your_turn'), 18, 12, 28);
    } else if (Number.isInteger(turn)) {
      label('status', text('seat_turn', {name: player(turn)}), 18, 12, 28);
    } else {
      label('status', text('waiting'), 18, 12, 24);
    }
    if (Number.isInteger(view.round)) {
      label('round', text('round_progress', {n: Math.min(8, view.round)}), 18, 49, 21, '#efce91');
    }
    (view.scores || []).forEach((score, i) =>
      label(`score_${i}`, text('score', {name: player(i), n: score}), 18, 78 + 26 * i, 20));

    const [lastNumber, lastStake] = view.choice || [];
    const roll = view.roll || [];
    if (roll.length && Number.isInteger(lastNumber)) {
      const face = lastNumber + 1;
      // The rules switch seats after every roll, including the final roll.
      label('roll_heading', text('roll_summary', {name: player(1 - view.seat), face, n: lastStake}), 23, 146, 19);
      roll.forEach((value, i) => {
        const match = value === face;
        tile(`roll_${i}`, match ? 'matching_die' : 'die', 150 + i * 90, 204, DICE[value - 1],
          text(match ? 'matching_face' : 'number', {n: value}));
      });
      const matches = roll.filter(value => value === face).length;
      const net = view.net > 0 ? `+${view.net}` : String(view.net).replace('-', '−');
      label('net', text('roll_change', {matches, net}), 23, 242, 21, '#efce91');
    } else {
      label('last_roll', text('roll_heading'), 23, 146, 21);
      label('first_roll', text('first_roll'), 23, 194);
    }

    let makeMove;
    if (stakes.length) {
      label('stake_heading', text('choose_stake'), 18, 274);
      stakes.forEach((value, i) => {
        const selected = value === stake;
        choice(`stake_${value}`, selected ? 'selected_stake' : 'choice', 82 + 158 * i, 328, 128, 52,
          selected ? `✓ ${value}` : value, text(selected ? 'selected_stake' : 'stake_amount', {n: value}));
      });
      label('number_heading', text('choose_number'), 18, 363);
      for (const move of actions.filter(move => move.w === stake)) {
        const face = move.n + 1;
        const id = `bet_${face}`;
        choice(id, 'choice', 82 + 158 * (move.n % 3), 418 + 64 * Math.floor(move.n / 3), 128, 54,
          face, text('roll_bet', {face, n: stake}));
        if (event === id) makeMove = move;
      }
    }
    return {scene, local_state: {moveCount: state.move_count, seat, stake: stake ?? null},
      ...(makeMove ? {make_move: makeMove} : {})};
  }
};
