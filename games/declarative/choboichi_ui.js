const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const over = view.done || state.status === 'over';
    const active = !over && !state.replay && state.status === 'ongoing' &&
      Number.isInteger(seat) && seat === turn;
    const actions = active ? view.actions || [] : [];
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const prior = previous?.moveCount === state.move_count && previous?.seat === seat ? previous : null;
    const stakes = [...new Set(actions.map(move => move.w))].sort((a, b) => a - b);
    const stake = stakes.find(value => event === `stake_${value}`) ??
      (stakes.includes(prior?.stake) ? prior.stake : stakes[0]);
    const guesses = actions.filter(move => move.w === stake);
    const bet = guesses.find(move => event === `face_${move.n + 1}`) ??
      guesses.find(move => move.n === prior?.number);

    const words = {...WORDS, ...state.strings};
    const text = (key, data = {}) =>
      words[key].replace(/\{(\w+)\}/g, (token, name) => data[name] ?? token);
    const player = index => {
      const name = state.players?.find(row => row.player_index === index)?.name ||
        state.players?.[index]?.name || text('seat_name', {n: index + 1});
      const chars = Array.from(name);
      return chars.length > 13 ? chars.slice(0, 12).join('') + '…' : name;
    };

    const scene = {labels: [], pieces: [], targets: []};
    const label = (id, content, x, y, font_size = 22, color = '#fff5df') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const button = (id, type, x, y, width, height, value, aria_label) => {
      scene.pieces.push({id: `${id}_tile`, type, board: 'table', position: {x, y}, text: String(value), actions: []});
      scene.targets.push({id, board: 'table', position: {x, y}, aria_label,
        hit_area: {x: -width / 2, y: -height / 2, width, height}, color: '#00000000'});
    };

    if (view.done) {
      label('status', Number.isInteger(view.winner) ? text('winner', {name: player(view.winner)}) : text('draw'), 16, 12, 29);
    } else if (over) {
      label('status', text('match_ended'), 16, 12, 29);
    } else if (state.replay) {
      label('status', text('replay'), 16, 12, 26);
    } else if (Number.isInteger(turn)) {
      label('status', text('seat_turn', {name: player(turn)}), 16, 12, 27);
    } else {
      label('status', text('waiting'), 16, 12, 25);
    }
    if (Number.isInteger(view.round)) {
      label('round', text(view.done ? 'final_scores' : 'round_progress', {n: view.round}), 16, 51, 22, '#ffda89');
    }
    (view.scores || []).forEach((score, index) => {
      const center = 16 + index * 224;
      label(`player_${index}`, player(index), center, 91, 23);
      label(`score_${index}`, text('points', {n: score}), center, 121, 26,
        !over && index === turn ? '#ffda89' : '#fff5df');
    });

    const lastFace = view.roll?.[0];
    const [lastGuess, lastStake] = view.choice || [];
    if (Number.isInteger(lastFace) && Number.isInteger(lastGuess)) {
      const net = view.net > 0 ? `+${view.net}` : String(view.net).replace('-', '−');
      label('last_player', player(1 - view.seat), 25, 173, 23);
      label('last_wager', text('guess_stake', {face: lastGuess + 1, n: lastStake}), 25, 205, 20);
      label('last_result', text(view.net > 0 ? 'matched' : 'missed', {net}), 25, 235, 22,
        view.net > 0 ? '#ffda89' : '#fff5df');
      scene.pieces.push({id: `roll_${state.move_count}`, type: 'die', board: 'table',
        position: {x: 368, y: 216}, die_value: lastFace, actions: [],
        aria_label: text('rolled_face', {n: lastFace})});
    } else {
      label('first_roll', text('first_roll'), 25, 203);
    }
    if (stakes.length) {
      label('stake_heading', text('choose_stake'), 16, 285);
      stakes.forEach((value, i) => {
        const selected = value === stake;
        button(`stake_${value}`, selected ? 'selected' : 'option', 80 + 144 * i, 336, 126, 48,
          selected ? `✓ ${value}` : value, text(selected ? 'selected_stake' : 'stake_amount', {n: value}));
      });
      label('face_heading', text('choose_face'), 16, 371);
      for (const guess of guesses) {
        const face = guess.n + 1;
        const selected = guess === bet;
        button(`face_${face}`, selected ? 'selected' : 'option',
          80 + 144 * (guess.n % 3), 420 + 56 * Math.floor(guess.n / 3), 126, 48,
          selected ? `✓ ${face}` : face, text(selected ? 'selected_face' : 'number', {n: face}));
      }
      if (bet) {
        const rollLabel = text('roll_bet', {face: bet.n + 1, n: stake});
        button('confirm_roll', 'confirm', 224, 540, 416, 58, rollLabel, rollLabel);
      } else {
        label('hint', text('payout_hint'), 16, 522, 21, '#ffda89');
      }
    }
    return {scene, local_state: {moveCount: state.move_count, seat: seat ?? null,
      stake: stake ?? null, number: bet?.n ?? null},
      ...(event === 'confirm_roll' && bet ? {make_move: bet} : {})};
  },
};
