const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const words = {...WORDS, ...state.strings};
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, arg) => String(args[arg] ?? ''));
    const names = state.players.map(player => {
      const chars = Array.from(player.name);
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : player.name;
    });
    const ongoing = state.status === 'ongoing' && !view.over;
    const canSpin = ongoing && !state.replay && state.acting_for_player_index === view.seat &&
      view.options.some(option => option.go === true);
    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff6e2') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, actions: []});

    let status = t('cherry_turn', {name: names[view.seat]});
    if (view.winner != null) status = t('wins', {name: names[view.winner]});
    else if (view.draw) status = t('draw');
    else if (!ongoing) status = t('cherry_ended');
    else if (canSpin) status = t('cherry_your_turn', {name: names[view.seat]});
    label('status', status, 16, 12, 24, '#fff0a8');

    if (view.last_result) {
      const {seat, value, change} = view.last_result;
      let face = t('cherry_pick', {n: value});
      if (value === -1) face = t('cherry_bird');
      else if (value === -2) face = t('cherry_dog');
      else if (value === -99) face = t('cherry_spill');
      const delta = change > 0 ? '+' + change : change < 0 ? '−' + Math.abs(change) : '0';
      label('last', t('collection_last', {name: names[seat]}), 16, 49, 18, '#c2dece');
      label('result', t('cherry_result', {face, delta}), 16, 75, 22);
    } else {
      label('goal', t('cherry_goal'), 16, 55, 20);
    }
    label('buckets', t('cherry_buckets'), 16, 111, 17, '#c2dece');

    view.board.forEach((count, seat) => {
      const y = 135 + seat * 64;
      const highlighted = ongoing ? seat === view.seat : seat === view.winner;
      piece('bucket_' + seat, highlighted ? 'active_bucket' : 'bucket', 192, y + 29);
      label('name_' + seat, names[seat], 24, y + 5, 20);
      label('count_' + seat, count + ' / 10', 290, y + 5, 20);
      for (let slot = 0; slot < 10; slot++) {
        piece('cherry_' + seat + '_' + slot, slot < count ? 'filled' : 'blank', 33 + slot * 35, y + 40);
      }
    });

    if (canSpin) scene.controls.push({id: 'go', kind: 'button', label: t('go_word')});
    return {scene, ...(canSpin && event?.type === 'tap' && event.id === 'go'
      ? {make_move: {go: true}} : {})};
  },
};
