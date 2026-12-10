const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    const over = state.status === 'over' || view.winner !== null || view.draw;
    const active = !over && state.status === 'ongoing' && state.acting_for_player_index === view.to_move && !state.replay;
    const options = active ? view.options : [];
    const moving = options.filter(move => move.from !== undefined);
    const sources = new Set(moving.map(move => move.from));
    const names = state.players.map(player => Array.from(player.name).slice(0, 15).join(''));
    const key = (state.move_count ?? view.moves) + ':' + view.to_move;
    let origin = active && previous?.key === key && sources.has(previous.origin) ? previous.origin : null;
    if (active && event?.type === 'tap') {
      const from = /^from_0_(\d+)$/.exec(event.id);
      if (from && sources.has(Number(from[1]))) origin = origin === Number(from[1]) ? null : Number(from[1]);
      if (event.id === 'release') origin = null;
    }
    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const commands = new Map();
    const label = (id, text, x, y, font_size, color = '#f5ead3') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const at = point => {
      const [x, y] = BOARD.points[point];
      return {x: BOARD.margin + x * BOARD.unit, y: BOARD.margin + y * BOARD.unit};
    };
    const coord = point => {
      const [x, y] = BOARD.points[point];
      return String.fromCharCode(65 + x) + (y + 1);
    };
    const piece = (id, type, point) =>
      scene.pieces.push({id, type, board: 'board', position: at(point), actions: []});
    const addTarget = (id, point, key, tint, move) => {
      scene.targets.push({id, board: 'board', position: at(point), color: tint, aria_label: t(key, {square: coord(point)}),
        hit_area: {x: 0, y: 0, width: 57, height: 57}});
      if (move) commands.set(id, move);
    };
    label('title', t('title'), 23, 15, 27);
    const taking = options.some(move => move.take !== undefined);
    const status = over ? view.winner == null ? t(view.draw ? 'board_draw' : 'board_finished') :
      t('board_wins', {name: names[view.winner]}) : active && taking ? t('morris_take_prompt') :
      active && origin !== null ? t('morris_move_prompt') : active ? t('board_turn') :
      t('board_wait', {name: names[view.to_move]});
    label('status', status, 23, 56, 18, '#c5ddcf');
    if (view.freeing && active) label('rule', t('morris_free'), 23, 83, 15, '#efca86');
    const reserves = view.reserve || view.in_hand || view.hand ||
      (view.placed ? view.placed.map(count => Math.max(0, 12 - count)) : null);
    if (reserves) names.forEach((name, seat) => label('reserve_' + seat,
      t('morris_reserve', {name, n: reserves[seat]}), 28 + seat * 282, 622, 17,
      seat ? '#a6d9ca' : '#f1ce8e'));
    BOARD.links.forEach(([from, to], i) => scene.paths.push({id: 'line_' + i,
      points: [from, to].map(point => {
        const p = at(point);
        return {x: p.x + BOARD.x, y: p.y + BOARD.y};
      }), color: '#9f8066', width: 4}));
    view.board.forEach((value, point) => {
      if (BOARD.grid && [14, 15, 20, 21].includes(point)) piece('center_' + point, 'center', point);
      piece('mark_' + point, 'mark', point);
      if (value) piece('man_' + point, value === 1 ? 'first' : 'second', point);
      if (point === origin) piece('focus_' + point, 'selected', point);
      if (sources.has(point)) addTarget('from_0_' + point, point, 'morris_from', '#74cfb555');
    });
    for (const move of options) {
      if (move.take !== undefined) addTarget('take_' + move.take, move.take, 'morris_take', '#e79078', move);
      else if (origin === null && move.from === undefined) addTarget('place_' + move.to, move.to, 'morris_place', '#f5d395', move);
      else if (origin !== null && move.from === origin) addTarget('to_0_' + move.to, move.to, 'morris_to', '#f5d395', move);
    }
    if (origin !== null) scene.controls.push({id: 'release', kind: 'button', label: t('morris_clear')});
    const move = active && event?.type === 'tap' ? commands.get(event.id) : null;
    return {scene, local_state: {key, origin}, ...(move ? {make_move: move} : {})};
  },
};
