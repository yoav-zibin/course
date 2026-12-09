const FACES = ['🎃', '🦀', '🐟', '🦌', '🐓', '🦐'];
const FACE_KEYS = ['gourd', 'crab', 'fish', 'deer', 'rooster', 'prawn'];
const ROUND_LIMIT = 8;
const STAKE_LIMIT = 6;
const FACE_LIMIT = 3;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !view.done && !state.replay &&
      Number.isInteger(seat) && seat === turn && Boolean(view.actions?.length);
    const sameTurn = previous?.turn === state.move_count && previous?.seat === seat;
    const bet = active && sameTurn ? previous.bet.slice() : FACES.map(() => 0);
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const sum = () => bet.reduce((total, count) => total + count, 0);
    const canAdd = face => bet[face] < FACE_LIMIT && sum() < STAKE_LIMIT;
    const edit = /^(wager_add|wager_remove)_([0-5])$/.exec(event);
    if (edit) {
      const face = Number(edit[2]);
      if (edit[1] === 'wager_add' && canAdd(face)) bet[face]++;
      if (edit[1] === 'wager_remove' && bet[face]) bet[face]--;
    }

    const strings = {...WORDS, ...state.strings};
    const text = (key, parts = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => parts[name] ?? token);
    const player = index => {
      const name = state.players?.find((item, i) => (item.player_index ?? i) === index)?.name;
      const letters = Array.from(name || text('seat_name', {n: index + 1}));
      return letters.length > 12 ? letters.slice(0, 11).join('') + '…' : letters.join('');
    };
    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#fff1dc') =>
      scene.labels.push({id, text: value, x, y, color, font_size});
    const tile = (id, type, x, y, value) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, text: String(value), actions: []});
    const button = (id, x, y, enabled, value, aria_label) => {
      tile(id + '_art', enabled ? 'button' : 'disabled', x, y, value);
      if (enabled) scene.targets.push({id, board: 'table', position: {x, y},
        hit_area: {x: -25, y: -25, width: 50, height: 50}, color: '#00000000', aria_label});
    };
    const signed = n => n < 0 ? '−' + (-n) : n > 0 ? '+' + n : '0';

    let status = text('waiting');
    if (view.done) status = Number.isInteger(view.winner) ? text('winner', {name: player(view.winner)}) : text('draw');
    else if (state.status === 'over') status = text('match_ended');
    else if (state.replay) status = text('replay');
    else if (Number.isInteger(turn)) status = active ? text('your_turn') : text('seat_turn', {name: player(turn)});
    label('status', status, 14, 11, 25);
    if (Number.isInteger(view.round)) {
      label('round', text('round_progress', {n: Math.min(view.round, ROUND_LIMIT)}), 14, 45, 17, '#ffd793');
    }
    (view.scores || []).forEach((score, i) =>
      label('score_' + i, text('score', {name: player(i), n: score}), 14 + 178 * i, 73, 19,
        !view.done && turn === i ? '#ffd793' : '#fff1dc'));

    const roll = view.roll || [];
    if (roll.length) {
      // The rules flip the seat after each roll, including the last one.
      label('roll_heading', text('last_result', {name: player(1 - view.seat), net: signed(view.net)}), 16, 114, 19);
      const stakes = view.choice || [];
      roll.forEach((value, i) =>
        tile('roll_' + i, stakes[value - 1] ? 'matched_die' : 'die', 116 + i * 64, 170, FACES[value - 1]));
      let item = 0;
      stakes.forEach((count, face) => {
        if (!count) return;
        const hits = roll.filter(value => value === face + 1).length;
        label('roll_points_' + face, FACES[face] + ' ' + signed(count * (hits || -1)), 16 + 58 * item++, 202, 16);
      });
    } else {
      label('first_roll', text('first_roll'), 16, 157, 19);
    }

    if (active) {
      label('edit_hint', text('edit_hint'), 14, 238, 18);
      label('draft_total', text('draft_total', {n: sum()}), 14, 263, 17, '#ffd793');
      bet.forEach((count, face) => {
        const x = 64 + 116 * (face % 3);
        const y = 311 + 97 * Math.floor(face / 3);
        const faceName = text(FACE_KEYS[face]);
        tile('draft_' + face, count ? 'selection' : 'animal', x, y, FACES[face] + '  × ' + count);
        button('wager_remove_' + face, x - 27, y + 43, count > 0, '−', text('dice_remove', {face: faceName}));
        button('wager_add_' + face, x + 27, y + 43, canAdd(face), '+', text('dice_add', {face: faceName}));
      });
      scene.controls.push({id: 'submit_wager', kind: 'button', label: text('roll_stakes'), disabled: sum() === 0});
    }
    const makeMove = event === 'submit_wager' && sum() > 0 ? {a: 'bet', list: bet.slice()} : null;
    return {scene, local_state: {turn: state.move_count, seat, bet}, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
