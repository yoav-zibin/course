const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, params = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => params[name]);
    const name = seat => Array.from(state.players.find(player => player.player_index === seat)?.name || '')
      .slice(0, 18).join('');
    const over = state.status === 'over' || view.winner != null || view.draw;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.to_move;
    const scene = {labels: [], pieces: [], paths: []};
    const label = (id, text, x, y, font_size, color) => scene.labels.push({id, text, x, y, font_size, color});
    const point = ([x, y]) => ({x, y});
    const line = (id, a, b, color, width) => scene.paths.push({id, points: [point(a), point(b)], color, width});
    const along = (a, b, fraction) => a.map((value, axis) => value + (b[axis] - value) * fraction);

    // Only compare consecutive accepted positions. During replay a reducer can
    // also run with history from a later turn or without any local memory.
    const prior = (state.presentation_history || []).find(item =>
      item.move_count === state.move_count - 1 && item.view?.moves === view.moves - 1);
    const before = prior?.view.edges ||
      (previous?.moves === view.moves - 1 ? previous.edges : null);
    const removed = before ? view.edges.map((edge, i) => !edge && Boolean(before[i])) :
      previous?.moves === view.moves ? previous.removed : [];
    const removedCount = removed.filter(Boolean).length;

    const status = over
      ? view.winner != null ? t('wins', {name: name(view.winner)}) : t(view.draw ? 'draw' : 'finished')
      : state.status === 'ongoing' ? t('turn_of', {name: name(view.to_move)}) : t('waiting');
    label('status', status, 20, 12, 29, active || over ? '#ffdf95' : '#edf6ee');
    if (active) label('cut_hint', t('cut_hint'), 20, 47, 23, '#edf6ee');
    if (removedCount) label('last_removed', t('last_removed', {count: removedCount}),
      20, active ? 76 : 47, 22, '#f1b398');

    const ground = BOARD.points[0][1];
    line('ground', [20, ground], [532, ground], '#bf8e5d', 7);
    BOARD.points.forEach((position, i) => {
      if (position[1] === ground) {
        scene.pieces.push({id: 'root_' + i, board: 'main', position: point(position), type: 'root'});
      }
    });

    let move;
    const event = message.type === 'ui_event' && message.event.type === 'tap' ? message.event.id : null;
    for (const [i, alive] of view.edges.entries()) {
      const [a, b] = BOARD.edges[i].map(node => BOARD.points[node]);
      if (!alive) {
        if (removed[i]) line('fallen_' + i, along(a, b, .14), along(a, b, .86), '#a07567', 3);
        continue;
      }
      line('branch_' + i, a, b, '#8bd39e', 6);
      const id = 'cut_' + i;
      scene.pieces.push({
        id, board: 'main', type: active ? 'cuttable' : 'standing',
        position: point(along(a, b, BOARD.markers[i])),
        text: String(i + 1), aria_label: t(active ? 'cut_branch' : 'branch_number', {branch: i + 1}),
        actions: active ? ['tap'] : [],
      });
      if (active && event === id) move = {edge: i};
    }
    label('branches', t('branches_left', {count: view.edges.filter(Boolean).length}), 20, 365, 22, '#d3e6dc');
    label('moves', t('moves', {count: view.moves}), 347, 365, 22, '#d3e6dc');
    return {scene, local_state: {moves: view.moves, edges: view.edges, removed}, ...(move ? {make_move: move} : {})};
  },
};
