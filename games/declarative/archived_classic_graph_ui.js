const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {kind, positions, edges, unit, left, top, columns, height} = BOARD;
    const active = state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(state.acting_for_player_index);
    const local = {turn: state.move_count, seat: state.acting_for_player_index, source: null};
    const moves = active ? view.actions || view.options || [] : [];
    const pointFor = move => move.b ?? move.to ?? move.at;
    const sourceFor = move => {
      const from = move.a ?? move.from;
      return from >= 0 ? from : undefined;
    };
    const sources = new Set(moves.map(sourceFor));
    sources.delete(undefined);
    if (previous?.turn === local.turn && previous?.seat === local.seat &&
        sources.has(previous.source)) local.source = previous.source;
    const continuingCapture = (kind === 'felli' && Number.isInteger(view.chain) && view.chain >= 0) || (kind === 'adugo' && view.chain);
    if (continuingCapture && sources.size === 1) local.source = sources.values().next().value;

    let makeMove;
    if (active && message.event?.type === 'tap') {
      const id = message.event.id;
      const matched = /^(source|to)_(\d+)$/.exec(id);
      if (matched?.[1] === 'source') {
        const from = Number(matched[2]);
        if (sources.has(from)) local.source = from === local.source ? null : from;
      } else if (id === 'stop' || id === 'pass') {
        makeMove = moves.find(move => move[id] === true);
      } else if (matched) {
        makeMove = moves.find(move => pointFor(move) === Number(matched[2]) &&
          (sourceFor(move) ?? local.source) === local.source);
      }
    }

    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {labels: [], paths: [], pieces: [], targets: [], controls: []};
    const label = (id, content, x, y, font_size = 20) =>
      scene.labels.push({id, text: content, x, y, font_size, color: '#f7f1e2'});
    const piece = (id, type, position, text) =>
      scene.pieces.push({id, type, board: 'board', position, ...(text ? {text} : {})});
    const turn = state.turn_of_player_indices?.[0];
    const player = index => state.players?.[index]?.name;
    const winner = player(view.winner);
    label('title', text('title'), 23, 18, 30);
    if (state.status === 'over') {
      label('status', winner ? text('board_wins', {name: winner}) : text(view.draw ? 'board_draw' : 'board_finished'), 24, 56);
    } else if (active || player(turn)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: player(turn)}), 24, 56);
    }

    const meta = kind === 'ultimate_tic_tac_toe';
    const layout = positions.map(([x, y]) => ({x: left + unit * x, y: top + unit * y}));
    for (const [a, b] of edges) {
      scene.paths.push({id: `edge_${a}_${b}`, points: [layout[a], layout[b]], color: BOARD.line, width: 3});
    }
    if (meta) {
      for (let group = 0; group < 9; group++) {
        const claimed = view.boards?.[group] || 0;
        const type = ['subboard', 'subboard_first', 'subboard_second', 'subboard_draw'][claimed];
        piece(`subboard_${group}`, view.forced === group ? 'subboard_forced' : type, layout[group * 9 + 4]);
      }
    }
    const destinations = new Set(moves.filter(move => (sourceFor(move) ?? local.source) === local.source).map(pointFor));
    const buildTarget = (point, source) => {
      scene.targets.push({
        id: `${source ? 'source' : 'to'}_${point}`, board: 'board', position: layout[point],
        hit_area: {x: 0, y: 0, width: unit - 2, height: unit - 2}, color: '#00000000',
        aria_label: text(source ? 'board_select' : 'board_position', {n: point + 1})
      });
    };
    for (const [point, pos] of layout.entries()) {
      const value = kind === 'hare_and_hounds'
        ? view.hounds?.includes(point) ? 1 : view.hare === point ? 2 : 0
        : (view.board || view.cells || [])[point] || 0;
      if (destinations.has(point) || sources.has(point)) {
        piece(`halo_${point}`, point === local.source ? 'selected' : 'legal', pos);
      }
      const empty = BOARD.graph ? 'socket' : (point + Math.floor(point / columns)) % 2 ? 'alternate' : 'empty';
      piece(`point_${point}`, value ? ['empty', 'first', 'second'][value] : empty, pos, BOARD.marks[value]);
      if (destinations.has(point)) buildTarget(point, false);
      if (sources.has(point)) buildTarget(point, true);
    }
    const reserve = kind === 'picaria' ? view.placed?.map(count => 3 - count) : view.reserve;
    if (reserve?.some(Boolean)) {
      label('reserve', text('board_reserve', {a: reserve[0], b: reserve[1]}), 24, height - 37);
    } else if (kind === 'adugo' && Number.isInteger(view.captured)) {
      label('captured', text('dogs_captured', {count: view.captured}), 24, height - 37);
    } else if (kind === 'hare_and_hounds' && Number.isInteger(view.sideways)) {
      label('sideways', text('board_sideways', {n: view.sideways}), 24, height - 37);
    } else if (meta && active) {
      label('send', text(Number.isInteger(view.forced) ? 'forced_hint' : 'free_hint'), 24, height - 37, 18);
    }
    for (const [id, key] of [['stop', 'stop_button'], ['pass', 'pass_button']]) {
      if (moves.some(move => move[id])) scene.controls.push({id, kind: 'button', label: text(key)});
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
