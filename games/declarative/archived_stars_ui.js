const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) =>
      words[key].replace(/\{(\w+)\}/g, (_, arg) => String(args[arg] ?? ''));
    const over = state.status === 'over';
    const turn = state.turn_of_player_indices?.[0];
    const active = !over && state.status === 'ongoing' && state.acting_for_player_index === turn && !state.replay;
    const names = state.players.map(player => Array.from(player.name).slice(0, 18).join(''));
    const capacity = GAME.total;
    const count = v.stars ?? v.count ?? v.score ?? v.total ?? v.n;
    const rising = v.stars === undefined;
    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff0d3') =>
      scene.labels.push({id, text, x, y, font_size, color});
    label('title', text('title'), 25, 18, 27);
    const winner = v.winnerId ?? v.winner;
    const winnerIndex = typeof winner === 'number' ? winner : winner ?
      state.players.findIndex(player => player.player_id === winner) : 0;
    label('status', over ? text('board_wins', {name: names[winnerIndex]}) :
      active ? text('board_turn') : text('board_wait', {name: names[turn]}), 25, 56, 18, '#b6dfd4');
    label('count', text(rising ? 'stars_progress' : 'stars_left', {count, total: capacity}), 25, 103, 20, '#f3cd86');
    for (let i = 0; i < capacity; i++) {
      const row = Math.floor(i / 5);
      const cols = Math.min(5, capacity - row * 5);
      const x = 260 + (i % 5 - (cols - 1) / 2) * 89;
      scene.pieces.push({id: 'star_' + i, type: i < count ? 'full' : 'empty', board: 'main',
        position: {x, y: 179 + row * 84}, text: '★', actions: []});
    }
    const choices = new Map();
    const action = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      choices.set(id, move);
    };
    if (active && GAME.mode === 'dragonimo') {
      for (const add of [1, 2]) action('add_' + add, text('stars_add_count', {n: add}), {add});
    } else if (active && rising) action('add', text('stars_add'), GAME.mode === 'tap' ? {action: 'tap'} : {add: 1});
    if (active && !rising) {
      for (let take = 1; take <= Math.min(count, GAME.maxTake); take++) {
        action('take_' + take, text('stars_take', {n: take}), {take});
      }
    }
    const move = active && event?.type === 'tap' ? choices.get(event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
