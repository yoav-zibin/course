// WORDS is supplied by the declarative dice package builder.
const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {main, chance, losses, trials, lastRoll} = view.data || {};
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const scene = {pieces: [], labels: []};
    const ink = '#f9f1e3', muted = '#cfdee2', gold = '#f9d18a', green = '#b9efbd';
    const label = (id, text, x, y, font_size = 21, color = ink) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, extra = {}) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, text: String(text), ...extra});
    const player = seat => {
      const name = state.players?.[seat]?.name;
      if (!name) return t('seat_name', {n: seat + 1});
      const chars = Array.from(name);
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : name;
    };

    if (!view.scores) {
      label('status', t('waiting'), 16, 20);
      return {scene, local_state: {}};
    }

    const done = state.status === 'over' || view.done;
    const seat = state.turn_of_player_indices?.[0] ?? view.seat;
    const active = !done && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === seat;
    const status = done ? (Number.isInteger(view.winner) ? t('winner', {name: player(view.winner)}) : t('draw'))
      : state.replay ? t('replay') : t('caster', {name: player(seat)});
    label('status', status, 16, 14, 27, done ? gold : ink);
    label('progress', t('progress', {n: trials}), 16, 51, 19, muted);

    for (const [i, score] of view.scores.entries()) {
      label('score_' + i, t('score', {name: player(i), n: score}), 16, 82 + i * 25, 21,
        i === (done ? view.winner : seat) ? green : ink);
    }

    const options = active ? view.actions || [] : [];
    let makeMove;
    if (!done) {
      if (!main) {
        label('phase', t('choose_main'), 16, 147, 23, gold);
      } else if (chance) {
        label('phase', t('chance_targets', {chance, main}), 16, 147, 18, gold);
      } else {
        const win = main === 7 ? [main, 11] : main === 6 || main === 8 ? [main, 12] : [main];
        const lose = [2, 3, ...[11, 12].filter(n => !win.includes(n))];
        label('phase', t('first_win', {main, totals: win.join(', ')}), 16, 141, 21, gold);
        label('first-loss', t('first_loss', {totals: lose.join(', ')}), 16, 168, 21, muted);
      }
      for (const move of options) {
        const isMain = move.a === 'main';
        const id = isMain ? 'main_' + move.n : 'roll';
        piece(id, isMain ? 'main_choice' : 'roll_button', isMain ? 50 + (move.n - 5) * 80 : 210,
          isMain ? 209 : 224, isMain ? move.n : t('roll'),
          {actions: ['tap'], aria_label: isMain ? t('main', {n: move.n}) : t('roll')});
        if (message.event?.type === 'tap' && message.event.id === id) makeMove = move;
      }
      if (losses) label('loss-streak', t('loss_streak', {n: losses}), 16, 376, 18, muted);
    }

    if (view.roll?.length === 2) {
      const [a, b] = view.roll;
      // A retained roll keeps the same IDs when the next Main is chosen.
      piece('die_0', 'die', 46, 316, '⚀⚁⚂⚃⚄⚅'[a - 1], {aria_label: t('dice_value', {n: 1, value: a})});
      piece('die_1', 'die', 113, 316, '⚀⚁⚂⚃⚄⚅'[b - 1], {aria_label: t('dice_value', {n: 2, value: b})});
      label('total', t('total', {n: a + b}), 156, 282, 24);
      if (lastRoll) {
        const {seat: caster, result} = lastRoll;
        if (result === 'win' || result === 'loss') {
          label('effect', t(result === 'win' ? 'trial_win' : 'trial_loss'), 156, 313, 20, gold);
          const scorer = result === 'win' ? caster : 1 - caster;
          label('point', t('point', {name: player(scorer)}), 16, 351, 20, green);
        } else {
          label('effect', t(result === 'chance' ? 'chance_set' : 'try_again'), 156, 313, 20, gold);
        }
      }
    }
    return {scene, local_state: {}, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
