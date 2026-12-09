const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const t = (key, values = {}) => (state.strings?.[key] ?? key)
      .replace(/\{(\w+)\}/g, (token, arg) => String(values[arg] ?? token));
    const shortName = (name, limit) => {
      let result = '';
      let width = 0;
      for (const letter of name) {
        width += /[\u2e80-\uffff]/u.test(letter) ? 2 : 1;
        if (width > limit) return result + '…';
        result += letter;
      }
      return result;
    };
    const players = state.players.map(player => shortName(player.name, 14));
    const scene = {pieces: [], targets: [], labels: [], paths: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#f2f1f6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const line = (id, y) => scene.paths.push({
      id, points: [{x: 18, y}, {x: 422, y}], width: 2, color: '#656e93',
    });
    const done = view.over || state.status === 'over';
    const active = !done && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.cur && state.turn_of_player_indices?.includes(view.cur);
    const table = view.panels.find(panel => panel.id === 'dice');
    const recap = view.panels.find(panel => panel.id === 'recap');
    const moves = new Map();
    for (const entry of active ? view.legal : []) {
      const id = entry.k;
      scene.controls.push({id, label: t(id), kind: 'button'});
      moves.set(id, entry.move);
    }

    label('title', t('title'), 18, 12, 29, '#fff3d9');
    label('round', done ? t('final_scores') : t('round_number', {round: table.round}), 18, 51, 22, '#f3cd8e');
    if (state.replay) label('replay', t('replay', state.replay), 18, 80, 17);
    else if (!done) {
      label('turn', active && state.my_player_index === view.cur ? t('turn_you') :
        t('turn_player', {name: players[view.cur]}), 18, 80, 21);
    }
    line('top_rule', 112);

    label('points_heading', t('points_short'), 170, 121, 16, '#c8d2e8');
    if (!done) label('dice_heading', t('duel_title'), 236, 121, 16, '#c8d2e8');
    table.items.forEach((hand, seat) => {
      const y = 141 + seat * 58;
      const current = !done && seat === view.cur;
      const color = current || (done && view.winners.includes(seat)) ? '#f3cd8e' : '#f2f1f6';
      const name = state.my_player_index === seat ? t('player_you', {name: shortName(players[seat], 8)}) : players[seat];
      label('player_' + seat, name, 18, y + 14, 17, color);
      label('score_' + seat, String(view.scores[seat]), 181, y + 12, 22, color);
      if (done) return;
      const reroll = current && moves.has('reroll_low') ? hand.dice.indexOf(Math.min(...hand.dice)) : -1;
      for (let i = 0; i < 3; i++) {
        const die = hand.dice[i];
        const id = 'die_' + seat + '_' + i;
        const x = 260 + i * 62;
        scene.pieces.push({
          id, type: i === reroll ? 'lowest' : die ? 'die' : 'empty',
          board: 'table', position: {x, y: y + 26},
          actions: [], die_value: die, aria_label: die ? String(die) : t('unrolled'),
        });
        if (i === reroll) {
          scene.targets.push({id: 'reroll_die', board: 'table', position: {x, y: y + 26},
            aria_label: t('reroll_low'), color: '#f3cd8e',
            hit_area: {x: -23, y: -23, width: 46, height: 46}});
          moves.set('reroll_die', moves.get('reroll_low'));
        }
      }
    });

    const footer = 148 + table.items.length * 58;
    line('result_rule', footer);
    if (done && !state.replay) {
      const won = view.winners.length === 1;
      const names = view.winners.map(seat => players[seat]).join(', ');
      label('outcome', won ? t('over_wins', {name: names}) : t('match_draw'), 18, footer + 9, 23, '#f3cd8e');
    }
    if (recap) {
      const y = footer + (done && !state.replay ? 45 : 10);
      label('recap', recap.winner === null ? t('round_tied', {round: recap.round}) :
        t('round_winner', {round: recap.round, name: players[recap.winner]}), 18, y, 18, '#c8d2e8');
      recap.items.forEach((hand, seat) => {
        const row = y + 28 + seat * 27;
        const color = seat === recap.winner ? '#f3cd8e' : '#f2f1f6';
        label('recap_player_' + seat, players[seat], 18, row, 17, color);
        label('recap_dice_' + seat, hand.dice.join('  '), 175, row, 17, color);
        label('recap_rank_' + seat, t(hand.k, hand.p), 260, row, 17, color);
      });
    }

    const move = event?.type === 'tap' ? moves.get(event.id) : null;
    return {scene, local_state: null, ...(move ? {make_move: move} : {})};
  },
};
