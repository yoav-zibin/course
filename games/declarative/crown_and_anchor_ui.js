const FACES = ['♛', '⚓︎', '♥', '♦', '♣', '♠'];
const FACE_NAMES = ['crown', 'anchor', 'heart', 'diamond', 'club', 'spade'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const players = state.players || [];
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const over = view.done || state.status === 'over';
    const active = !over && state.status === 'ongoing' && !state.replay &&
      Number.isInteger(seat) && seat === turn;
    const actions = active ? view.actions || [] : [];
    const stakes = [...new Set(actions.map(move => move.w))].sort((a, b) => a - b);
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const priorStake = previous?.turn === state.move_count && previous?.seat === seat ? previous.stake : null;
    const stake = stakes.find(n => event === `stake_${n}`) ??
      (stakes.includes(priorStake) ? priorStake : stakes[0]);
    const local = {turn: state.move_count, seat, stake: stake ?? null};
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const faceName = face => text(FACE_NAMES[face]);
    const player = index => {
      const name = Array.from(players.find(player => player.player_index === index)?.name || text('seat_name', {n: index + 1}));
      return name.length > 14 ? name.slice(0, 13).join('') + '…' : name.join('');
    };

    const scene = {pieces: [], targets: [], labels: []};
    const label = (id, content, x, y, font_size = 22, color = '#f9f1e4') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const tile = (id, type, x, y, value) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, actions: [], text: value});
    const target = (id, x, y, width, height, content) =>
      scene.targets.push({id, board: 'table', position: {x, y},
        hit_area: {x: -width / 2, y: -height / 2, width, height},
        color: '#00000000', aria_label: content});

    if (view.done) {
      label('status', Number.isInteger(view.winner) ? text('winner', {name: player(view.winner)}) : text('draw'), 20, 13, 30);
    } else if (over) {
      label('status', text('match_ended'), 20, 13, 30);
    } else if (state.replay) {
      label('status', text('replay'), 20, 13, 26);
    } else if (Number.isInteger(turn)) {
      label('status', text('seat_turn', {name: player(turn)}), 20, 13, 28);
    }
    if (Number.isInteger(view.round)) {
      label('round', text('round_progress', {n: Math.min(view.round, 8)}), 20, 51, 19, '#efce91');
    }
    (view.scores || []).forEach((score, i) =>
      label(`score_${i}`, text('score', {name: player(i), n: score}), 20 + 230 * i, 80, 21));

    const [lastFace, lastStake] = view.choice || [];
    const roll = view.roll || [];
    if (roll.length && FACES[lastFace]) {
      // Each accepted wager flips the seat, including the final wager of round eight.
      const bettor = player(1 - view.seat);
      label('roll_heading', text('roll_summary', {name: bettor, face: faceName(lastFace), n: lastStake}), 24, 123, 19);
      roll.forEach((value, i) => {
        tile(`roll_${i}`, value === lastFace + 1 ? 'matching_die' : 'die', 154 + i * 86, 182, FACES[value - 1]);
      });
      const net = view.net > 0 ? '+' + view.net : String(view.net).replace('-', '−');
      const matches = roll.filter(value => value === lastFace + 1).length;
      label('net', text('roll_change', {matches, net}), 24, 222, 20);
    } else {
      label('first_roll', text('first_roll'), 24, 174, 22);
    }

    let makeMove;
    if (stakes.length) {
      label('stake_heading', text('choose_stake'), 20, 264);
      stakes.forEach((n, i) => {
        const x = 88 + 152 * i;
        tile(`chip_${n}`, n === stake ? 'chosen_stake' : 'stake', x, 317, n === stake ? `✓ ${n}` : String(n));
        target(`stake_${n}`, x, 317, 136, 48, text(n === stake ? 'selected_stake' : 'stake_amount', {n}));
      });

      label('symbol_heading', text('choose_symbol'), 20, 351);
      for (const move of actions.filter(move => move.w === stake)) {
        const face = move.n;
        const x = 88 + 152 * (face % 3);
        const y = 407 + 67 * Math.floor(face / 3);
        const id = `bet_${face}`;
        tile(`symbol_${face}`, 'symbol', x, y, `${FACES[face]} ${faceName(face)}`);
        target(id, x, y, 136, 56, text('bet_value', {label: faceName(face), n: stake}));
        if (event === id) makeMove = move;
      }
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
