const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view;
    const viewer = state.acting_for_player_index ?? state.my_player_index;
    const over = state.status === 'over' || view.loser != null || view.draws >= 160;
    const active = state.status === 'ongoing' && !state.replay && !over && viewer === view.seat;
    const names = state.players.map(player => {
      const letters = Array.from(player.name);
      return letters.length > 12 ? letters.slice(0, 11).join('') + '…' : player.name;
    });
    const words = {...WORDS, ...state.strings};
    const t = (key, values = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const scene = {pieces: [], targets: [], labels: []};
    const muted = '#c0ddd3';
    const gold = '#ffe0a0';
    const label = (id, text, x, y, font_size, color = '#fff4df') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const card = (id, type, column, row, text) => {
      const position = {x: 39 + column * 56, y: row};
      scene.pieces.push({id, type, board: 'table', position, text, actions: []});
      return position;
    };

    label('title', t('title'), 17, 12, 26);
    label('progress', t('progress', {count: view.draws}), 271, 19, 15, muted);
    const status = over
      ? view.loser != null ? t('loser', {name: names[view.loser]}) : t('tie')
      : active ? t('your_turn') : t('turn', {name: names[view.seat]});
    label('status', status, 17, 50, 23, gold);

    view.counts.forEach((count, seat) => {
      const x = 17 + (seat % 3) * 132;
      const y = 92 + Math.floor(seat / 3) * 46;
      label('player_' + seat, names[seat], x, y, 17, !over && seat === view.seat ? gold : '#fff4df');
      label('count_' + seat, t('cards', {cards: count}), x, y + 22, 14, muted);
    });

    if (view.lastDraw) {
      const {seat, paired} = view.lastDraw;
      label('feedback', t(paired ? 'paired' : 'kept', {name: names[seat]}), 17, 191, 17, muted);
    } else if (view.draws === 0) {
      label('feedback', t('opening'), 17, 191, 17, muted);
    }

    const from = view.from;
    if (over) {
      label('result', t(view.loser != null ? 'last_queen' : 'draw_limit'), 17, 230, 19, gold);
    } else if (from >= 0 && view.counts[from]) {
      label('source', t('source', {name: names[from]}), 17, 220, 20, gold);
      if (active) label('prompt', t('pick'), 17, 247, 16);
      for (let index = 0; index < view.counts[from]; index++) {
        const position = card('back_' + index, active ? 'available' : 'back', index % 7,
          294 + Math.floor(index / 7) * 58, String(index + 1));
        if (active) scene.targets.push({
          id: 'draw_' + index, board: 'table', position, color: '#ffda8b88',
          aria_label: t('draw', {number: index + 1}),
          hit_area: {x: -26, y: -27, width: 52, height: 54},
        });
      }
    }

    if (viewer != null && viewer >= 0) {
      label('hand', t(view.hand.length ? 'your_cards' : 'empty_hand'), 17, 389, 19, gold);
      view.hand.forEach((value, index) => {
        const rank = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'][value % 13];
        const suit = Math.floor(value / 13);
        card('hand_' + index, suit === 1 || suit === 2 ? 'red' : 'face', index % 7,
          437 + Math.floor(index / 7) * 58, rank + ['♣', '♦', '♥', '♠'][suit]);
      });
    }

    const event = message.event;
    const selected = active && event?.type === 'tap' && scene.targets.find(target => target.id === event.id);
    return {scene, ...(selected ? {make_move: {index: Number(selected.id.slice(5))}} : {})};
  },
};
