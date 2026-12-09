const FACES = ['9', '10', 'J', 'Q', 'K', 'A'];
const HANDS = ['', 'high_card', 'one_pair', 'two_pair', 'three_kind',
  'straight', 'full_house', 'four_kind', 'five_kind'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const data = view.data;
    const strings = {...WORDS, ...state.strings};
    const text = (key, parts = {}) => strings[key].replace(/\{(\w+)\}/g, (_, field) => parts[field] ?? '');
    const scene = {pieces: [], labels: [], controls: [], paths: []};
    const label = (id, key, x, y, font_size, parts, color = '#f5ead8') =>
      scene.labels.push({id, text: text(key, parts), x, y, font_size, color});
    const divider = (id, y) => scene.paths.push({
      id, points: [{x: 22, y}, {x: 428, y}], color: '#667983', width: 1,
    });
    const player = index => state.players?.[index]?.name || text('seat_name', {n: index + 1});
    // Leave room for a long name in a translated status line.
    const nameSize = (key, name) => Math.min(27, 670 / [...text(key, {name})].length);
    const die = (id, value, x, y, type, i, action, selected = false) =>
      scene.pieces.push({
        id, type, board: 'table', position: {x, y}, text: value ? FACES[value - 1] : '–',
        ...(value ? {aria_label: text(action || 'dice_value', {n: i + 1, value: FACES[value - 1]})} : {}),
        actions: action ? ['tap'] : [],
        ...(action ? {selected} : {}),
      });

    if (!data) {
      label('status', 'waiting', 22, 24, 24);
      return {scene};
    }

    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const over = view.done || state.status === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay &&
      state.acting_for_player_index === turn;
    const options = active ? view.actions || [] : [];
    const roll = view.roll || [];
    const firstRoll = data.rolls === 0;
    const canRoll = options.some(move => move.a === 'roll');
    const canSelect = canRoll && !firstRoll;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const moveCount = state.move_count ?? 0;
    const sameRoll = previous?.moveCount === moveCount && previous?.turn === turn &&
      previous?.rolls === data.rolls;
    let mask = canSelect && sameRoll ? previous.mask : 0;
    const picked = /^die_([0-4])$/.exec(event);
    if (canSelect && picked) mask ^= 1 << Number(picked[1]);

    const name = player(over ? view.winner : turn);
    const status = view.done ? (view.winner == null ? 'draw' : 'winner') : over ? 'finished' : 'seat_turn';
    label('status', status, 22, 18, nameSize(status, name), {name});

    if (!over) {
      label('roll_count', 'roll_count', 22, 58, 21, {n: data.rolls, limit: data.limit});
      if (roll.length === 5) {
        label('current_rank', HANDS[Math.floor(pokerValue(roll) / 7 ** 5)], 22, 87, 20,
          undefined, '#f5cf75');
      }
      for (let i = 0; i < 5; i++) {
        const selected = Boolean(mask & (1 << i));
        die(`die_${i}`, roll[i], 57 + i * 84, selected ? 147 : 153,
          firstRoll ? 'empty' : selected ? 'picked' : 'die', i,
          canSelect ? selected ? 'unselect_die' : 'select_die' : null, selected);
      }

      if (state.replay) label('guide', 'replay', 22, 201, 19);
      else if (active) {
        const guide = firstRoll ? (turn === 0 ? 'opener_limit' : 'equal_limit')
          : canSelect ? 'select_dice' : 'lock_now';
        label('guide', guide, 22, 201, 19);
      }
    }

    for (const [index, hand] of data.hands.entries()) {
      const y = over ? 76 + index * 148 : 237 + index * 78;
      divider(`divider_${index}`, y);
      const handName = player(index);
      label(`hand_${index}`, 'hand_owner', 22, y + 10, Math.min(22, nameSize('hand_owner', handName)),
        {name: handName});
      if (hand.length) {
        const rank = HANDS[Math.floor(data.values[index] / 7 ** 5)];
        label(`rank_${index}`, rank, 22, y + 40, 19, undefined, '#f5cf75');
        hand.forEach((value, i) => die(`locked_${index}_${i}`, value,
          over ? 57 + i * 84 : 230 + i * 42, y + (over ? 101 : 40), over ? 'die' : 'small_die', i));
      } else {
        label(`rank_${index}`, 'not_locked', 22, y + 37, 18, undefined, '#c3d2d4');
      }
    }

    const rollMove = options.find(move => move.a === 'roll' && move.n === (firstRoll ? 31 : mask));
    const lockMove = options.find(move => move.a === 'bank');
    if (canRoll) {
      const count = roll.filter((_, i) => mask & (1 << i)).length;
      const key = firstRoll ? 'roll_five' : count ? 'reroll_count' : 'reroll';
      scene.controls.push({id: 'roll', kind: 'button', label: text(key, {n: count}), disabled: !rollMove});
    }
    if (lockMove) scene.controls.push({id: 'lock', kind: 'button', label: text('lock_hand')});
    const move = event === 'roll' ? rollMove : event === 'lock' ? lockMove : null;
    return {scene, local_state: {moveCount, turn, rolls: data.rolls, mask},
      ...(move ? {make_move: move} : {})};
  },
};
