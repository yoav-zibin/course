const CATEGORIES = [
  'ones', 'twos', 'threes', 'fours', 'fives', 'sixes', 'three_of_a_kind',
  'four_of_a_kind', 'full_house', 'small_straight', 'large_straight', 'yahtzee', 'chance',
];

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = { ...WORDS, ...state.strings };
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const turn = view.current_player_index;
    const names = state.players.map(player => {
      const letters = Array.from(player.name);
      return letters.length > 11 ? letters.slice(0, 10).join('') + '…' : player.name;
    });
    const active = state.status === 'ongoing' && !view.finished && !state.replay &&
      state.acting_for_player_index === turn;
    const rolled = view.phase === 'decide';
    const canHold = active && rolled && view.rolls_left > 0;
    const key = state.move_count + ':' + turn;
    const holds = (canHold && previous?.key === key ? previous.holds : view.holds).slice();
    const tap = event?.type === 'tap' ? event.id : '';
    const die = /^die_([0-4])$/.exec(tap);
    if (canHold && die) holds[Number(die[1])] = !holds[Number(die[1])];

    const scene = { labels: [], pieces: [], controls: [] };
    const label = (id, text, x, y, font_size = 21, color = '#f7efdf') =>
      scene.labels.push({ id, text, x, y, font_size, color });
    const piece = (id, type, x, y, properties = {}) =>
      scene.pieces.push({ id, type, board: 'main', position: { x, y }, actions: [], ...properties });

    const best = Math.max(...view.totals);
    const winners = view.totals.flatMap((score, i) => score === best ? [i] : []);
    const status = view.finished
      ? (winners.length === 1 ? t('sheet_wins', { name: names[winners[0]], score: best }) : t('tie_line', { total: best }))
      : (active ? t('playing', { name: names[turn] }) : t('sheet_wait', { name: names[turn] }));
    label('status', status, 22, 12, 28, '#ffe3a4');
    label('round', view.finished ? t('scorecard', { name: names[turn] }) :
      t('sheet_round', { n: view.round, rolls: view.rolls_left }), 22, 49);
    view.totals.forEach((score, i) => {
      const highlighted = view.finished ? winners.includes(i) : i === turn;
      label('total_' + i, names[i] + ' · ' + score, 22 + (i % 3) * 198,
        81 + Math.floor(i / 3) * 27, 18, highlighted ? '#ffe3a4' : '#f7efdf');
    });

    if (view.last_score) {
      const { player, category, points } = view.last_score;
      label('last_score', t('scored', { name: names[player], category: t('cat_' + category), points }),
        22, 132, 20);
    }

    view.dice.forEach((value, i) => {
      const x = 60 + i * 125;
      const held = holds[i] && view.rolls_left > 0 && !view.finished;
      if (held) piece('held_' + i, 'held', x, 197);
      piece('die_' + i, value ? 'die' : 'empty_die', x, 197, value ? {
        die_value: value,
        aria_label: t(held ? 'release_die' : canHold ? 'hold_die' : 'sheet_die', { n: i + 1, value }),
        actions: canHold ? ['tap'] : [],
      } : {});
      if (held) label('held_mark_' + i, '✓', x - 10, 234, 20, '#ffe3a4');
    });

    let move;
    const canRoll = active && view.rolls_left > 0 && !holds.every(Boolean);
    if (canRoll) {
      const text = t(rolled ? 'reroll' : 'roll');
      piece('roll', 'roll_button', 500, 269, { text, aria_label: text, actions: ['tap'] });
      if (tap === 'roll') {
        move = { action: 'roll' };
        if (holds.some((held, i) => held !== view.holds[i])) move.dice = holds;
      }
    }
    if (active && rolled) label('hint', t(canHold ? 'hold_or_score' : 'score_now'), 22, 255, 18);

    const upper = view.active_scores.slice(0, 6).reduce((sum, points) => sum + (points ?? 0), 0);
    label('upper', t(upper >= 63 ? 'upper_earned' : 'upper_progress', { points: upper }), 22, 305, 19, '#ffe3a4');
    label('lower', t('lower_section'), 321, 305, 19, '#ffe3a4');
    CATEGORIES.forEach((category, i) => {
      const stored = view.active_scores[i];
      const preview = view.preview?.[i];
      const legal = active && rolled && stored === null;
      const name = t('cat_' + category);
      const text = name + ' · ' + (stored ?? preview ?? '–');
      const id = 'score_' + category;
      piece(id, legal ? 'open_score' : stored === null ? 'empty_score' : 'filled_score',
        i < 6 ? 158 : 462, 354 + (i < 6 ? i : i - 6) * 49, {
          text,
          aria_label: legal ? t('score_pick', { category: name, points: preview }) : text,
          actions: legal ? ['tap'] : [],
        });
      if (legal && tap === id) move = { action: 'score', category };
    });

    return { scene, local_state: { key, holds }, ...(move ? { make_move: move } : {}) };
  },
};
