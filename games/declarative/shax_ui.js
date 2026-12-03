function gameUIName(player, index) {
  return Array.from(player?.name || String(index + 1)).slice(0, 12).join('');
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, word) => String(values[word]));
    const scene = {pieces: [], targets: [], labels: [], paths: []};
    const label = (id, copy, x, y, font_size, color = '#f5ead3') =>
      scene.labels.push({id, text: copy, x, y, font_size, color});
    if (!view?.board) {
      label('waiting', t('waiting_platform'), 18, 25, 23);
      return {scene};
    }

    const over = state.status === 'over' || view.phase === 'over';
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.to_move;
    const options = active ? view.options : [];
    const slides = options.filter(move => move.from !== undefined);
    const sources = new Set(slides.map(move => move.from));
    const key = view.moves + ':' + view.to_move;
    let origin = active && previous?.key === key && sources.has(previous.origin) ? previous.origin : null;
    const tap = event?.type === 'tap' ? event.id : null;
    if (tap?.startsWith('from_')) {
      const point = Number(tap.slice(5));
      if (sources.has(point)) origin = origin === point ? null : point;
    }

    const at = point => {
      const [x, y] = BOARD.points[point];
      return {x: BOARD.margin + x * BOARD.unit, y: BOARD.margin + y * BOARD.unit};
    };
    const coord = point => {
      const [x, y] = BOARD.points[point];
      return String.fromCharCode(65 + x) + (y + 1);
    };
    const names = [0, 1].map(seat => gameUIName(state.players[seat], seat));
    const colors = ['#f3d498', '#a9e1d3'];
    const piece = (id, type, point, extra = {}) =>
      scene.pieces.push({id, type, board: 'board', position: at(point), actions: [], ...extra});
    const addTarget = (id, point, copy, color) => scene.targets.push({
      id, board: 'board', position: at(point), aria_label: t(copy, {square: coord(point)}), color,
      hit_area: {x: -32, y: -32, width: 64, height: 64}
    });

    const phase = view.phase === 'place' ? 'phase_placing' :
      view.phase === 'open' ? 'phase_opening' : view.freeing ? 'shax_freeing' :
      view.step === 'take' ? 'shax_jare_capture' : 'phase_moving';
    const title = Number.isInteger(view.winner) ? t('board_wins', {name: names[view.winner]}) :
      view.draw ? t('board_draw') : over ? t('over') :
      state.replay ? t('replay', state.replay) : t('shax_turn', {name: names[view.to_move]});
    const headingColor = over || state.replay ? '#f5ead3' : colors[view.to_move];
    label('turn', title, 18, 12, 27, headingColor);
    const prompt = view.phase === 'place' ? 'place_hint' :
      view.step === 'take' ? 'take_hint' : origin === null ? 'shax_select' : 'select_target';
    const result = view.winner !== null ? 'shax_two_left' :
      view.draw ? view.moves >= 400 ? 'shax_move_limit' : 'shax_stalemate' : null;
    const status = over ? result && t(result) : t(phase);
    if (status) label('phase', status, 18, 47, 21);
    if (active) label('action', t(prompt), 18, 77, 19);

    const counts = [0, 0];
    view.board.forEach(value => { if (value) counts[value - 1]++; });
    names.forEach((name, seat) => {
      const x = 18 + seat * 238;
      label('seat_' + seat, (seat ? '×  ' : '●  ') + name, x, 569, 22, colors[seat]);
      label('stones_' + seat, view.phase === 'place' ? t('shax_reserve', {n: 12 - view.placed[seat]}) :
        t('shax_on_board', {n: counts[seat]}), x, 597, 19, colors[seat]);
    });
    const last = view.last_action;
    if (last) {
      const name = names[last.seat];
      const feedback = last.take !== undefined ? t('shax_removed', {name, to: coord(last.take)}) :
        last.from !== undefined ? t('shax_slid', {name, from: coord(last.from), to: coord(last.to)}) :
        t('shax_placed', {name, to: coord(last.to)});
      label('last', feedback, 18, 629, 19, '#dce9e5');
    }
    if (!over && (view.first_jare !== null || view.phase === 'open')) {
      label('opening', view.first_jare === null ? t('shax_second_opens') :
        t('first_jare', {name: names[view.first_jare]}), 18, 656, 18, '#f3d498');
    }

    BOARD.links.forEach(([from, to], i) => scene.paths.push({
      id: 'line_' + i,
      points: [from, to].map(point => {
        const p = at(point);
        return {x: p.x + BOARD.x, y: p.y + BOARD.y};
      }), color: '#aa9980', width: 3
    }));

    for (const [point, value] of view.board.entries()) {
      if (value) piece('stone_' + point, value === 1 ? 'first' : 'second', point, {
        text: value === 1 ? '●' : '×',
        aria_label: t('shax_stone_on', {name: names[value - 1], to: coord(point)})
      });
      else piece('mark_' + point, 'mark', point);
      if (point === last?.to || point === last?.take) piece('last_' + point, 'last', point);
      if (point === origin) piece('focus_' + point, 'selected', point);
      if (sources.has(point)) addTarget('from_' + point, point, 'morris_from', '#81dcc7');
    }
    let move;
    for (const option of options) {
      let id;
      if (option.take !== undefined) {
        id = 'take_' + option.take;
        addTarget(id, option.take, 'morris_take', '#f8a88d');
      } else if (option.from === undefined) {
        id = 'place_' + option.to;
        addTarget(id, option.to, 'morris_place', '#f3d498');
      } else if (option.from === origin) {
        id = 'to_' + option.to;
        addTarget(id, option.to, 'morris_to', '#f3d498');
      }
      if (id && tap === id) move = option;
    }
    return {scene, local_state: {key, origin: move ? null : origin}, ...(move ? {make_move: move} : {})};
  },
};
