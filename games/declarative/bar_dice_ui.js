// The server scores a group by its size first, then by its face.
function handScore(dice) {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const face of dice) counts[face]++;
  const aces = counts[1];
  if (!aces) return 0;
  return counts.reduce((best, count, face) =>
    face > 1 && count ? Math.max(best, 10 * (aces + count) + face) : best, 10 * aces + 1);
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const {dice, rolls, scores, seat} = state.view;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === seat;
    const ace = dice.includes(1);
    const canKeep = active && ace && rolls < 3;
    const key = state.move_count + ':' + seat;
    let mask = canKeep && key === previous?.key ? previous.mask : 0;
    const tappedDie = /^keep_([0-4])$/.exec(event);
    if (canKeep && tappedDie) mask ^= 1 << Number(tappedDie[1]);

    const strings = {...WORDS, ...state.strings};
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, arg) => args[arg] ?? '');
    const short = (name, limit) => {
      const chars = Array.from(name);
      return chars.length <= limit ? name : chars.slice(0, limit - 1).join('') + '…';
    };
    const names = scores.map((_, i) => state.players.find(player => player.player_index === i)?.name ||
      t('player', {n: i + 1}));
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f6eee2') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, x, y, extra = {}) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, actions: [], ...extra});

    const best = Math.max(...scores);
    const leaders = scores.flatMap((score, i) => score === best ? [i] : []);
    const finished = over && scores.every(score => score >= 0);
    const score = handScore(dice);
    const toRoll = dice.length ? dice.filter((_, i) => !(mask & (1 << i))).length : 5;
    let move;

    if (over) {
      const title = finished ? (leaders.length === 1 ?
        t('winner', {names: short(names[leaders[0]], 10)}) : t('draw')) : t('finished');
      label('status', title, 18, 104, 22);
      if (finished) label('result', t('top_score', {n: best}), 18, 140, 16, '#f7d99b');
    } else if (seat < scores.length) {
      label('status', t('active_turn', {name: short(names[seat], 10)}), 16, 17, 22);
      label('rolls', t('rolls_used', {n: rolls}), 16, 49, 16, '#b9d5cd');

      for (let i = 0; i < 5; i++) {
        const value = dice[i];
        const x = 48 + i * 66;
        const selected = Boolean(mask & (1 << i));
        const type = value === undefined ? 'empty_die' :
          selected ? 'held_die' : value === 1 ? 'ace' : 'dice';
        piece('die_' + i, type, x, 141, value === undefined ? {} : {die_value: value});
        if (selected) label('held_' + i, '✓', x + 14, 109, 18, '#fff6dd');
        if (canKeep) scene.targets.push({
          id: 'keep_' + i, board: 'table', position: {x, y: 141},
          hit_area: {x: -29, y: -29, width: 58, height: 58}, color: '#f6df8c44',
          aria_label: t(selected ? 'release_die' : 'keep', {n: i + 1, face: value}),
        });
      }

      const detail = rolls === 0 ? 'first_roll' : rolls === 3 ? 'last_roll' :
        toRoll === 0 ? 'all_held' : ace ? 'pick_dice' : 'need_ace';
      const hand = rolls ? t('hand_score', {n: score}) : t('aces_wild');
      label('hand', hand, 18, 87, 17, '#f7d99b');
      label('hint', t(detail), 18, 177, 16, '#d2e5dd');
    }

    label('scores', t('banked_scores'), 16, 221, 17, '#b9d5cd');
    scores.forEach((value, i) => {
      const x = 12 + (i % 2) * 170;
      const y = 249 + Math.floor(i / 2) * 29;
      const highlighted = finished ? leaders.includes(i) : !over && i === seat;
      piece('score_card_' + i, highlighted ? 'highlight' : 'score_card', x + 83, y + 13);
      label('score_name_' + i, short(names[i], 8), x + 8, y + 5, 15);
      label('score_' + i, value < 0 ? '—' : String(value), x + 131, y + 4, 16, '#f7d99b');
    });

    if (active && rolls < 3) {
      const text = rolls ? t('reroll', {n: toRoll}) : t('roll');
      scene.controls.push({id: 'roll', label: text, kind: 'button', disabled: toRoll === 0});
      if (event === 'roll' && toRoll > 0) move = {keep: mask};
    }
    if (active && rolls > 0) {
      scene.controls.push({id: 'bank', label: t('bank_value', {n: score}), kind: 'button'});
      if (event === 'bank') move = {bank: true};
    }
    return {scene, local_state: {key, mask}, ...(move ? {make_move: move} : {})};
  },
};
