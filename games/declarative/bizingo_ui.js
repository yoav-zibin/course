const BOARD = 'board_0';
const TURN_COLORS = ['#ffe4a3', '#bbdceb'];
const SIDE_NAMES = ['light_player', 'dark_player'];
const unit = 42;
const altitude = unit * Math.sqrt(3) / 2;
const top = 94;
const left = 16;
const cellNumber = point => point + 1;
const pieceId = point => 'piece_' + point;
const targetId = point => 'to_' + point;

function corners(up) {
  const sign = up ? 1 : -1;
  return [
    {x: 0, y: -sign * altitude * 2 / 3},
    {x: unit / 2, y: sign * altitude / 3},
    {x: -unit / 2, y: sign * altitude / 3},
  ];
}

function onBoard(point) {
  const {x, y} = CELLS[point];
  return {board: BOARD, position: {x, y}};
}

function outline(id, point, color, width, scale) {
  const {x, y, up} = CELLS[point];
  const points = corners(up).map(offset => ({
    x: left + x + offset.x * scale, y: top + y + offset.y * scale,
  }));
  return {id, color, width, points: [...points, points[0]]};
}

function pointFrom(id, prefix) {
  return id?.startsWith(prefix) ? Number(id.slice(prefix.length)) : -1;
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const players = state.players || [];
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      seat != null && state.turn_of_player_indices?.includes(seat);
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const player = index => text(SIDE_NAMES[index], {name: players[index]?.name || (index + 1)});
    const moves = active ? view.options || [] : [];
    const targetsBySource = new Map();
    for (const {from, to} of moves) {
      if (!targetsBySource.has(from)) targetsBySource.set(from, []);
      targetsBySource.get(from).push(to);
    }

    let selected = previous?.count === state.move_count && targetsBySource.has(previous?.selected)
      ? previous.selected : null;
    let move;
    const event = active ? message.event : null;
    if (event?.type === 'tap') {
      const source = pointFrom(event.id, 'piece_');
      const target = pointFrom(event.id, 'to_');
      if (targetsBySource.has(source)) selected = selected === source ? null : source;
      else if (targetsBySource.get(selected)?.includes(target)) {
        move = {from: selected, to: target};
      }
    } else if (event?.type === 'drop') {
      const from = pointFrom(event.piece_id, 'piece_');
      const to = pointFrom(event.target_id, 'to_');
      if (targetsBySource.get(from)?.includes(to)) move = {from, to};
    }
    if (move) selected = null;

    const scene = {pieces: [], targets: [], labels: [], paths: []};
    const label = (id, value, y, size, color = '#f4f8fa') => {
      scene.labels.push({id, text: value, x: left, y, font_size: size, color});
    };
    if (state.replay) {
      label('turn', text('replay', {index: state.replay.index ?? state.move_count, total: state.replay.total ?? state.move_count}), 8, 22);
    } else if (state.status === 'over') {
      label('turn', view.draw ? text('board_draw') : view.winner != null
        ? text('board_wins', {name: player(view.winner)}) : text('board_finished'), 8, 24);
    } else if (turn != null) {
      label('turn', text(active ? 'your_move' : 'board_wait', {name: player(turn)}), 8, 24, TURN_COLORS[turn]);
    } else {
      label('turn', text('waiting_platform'), 8, 22);
    }
    if (view.board) {
      label('captures', text('captures', {light: view.captured[0], dark: view.captured[1]}), 39, 21);
      if (active) label('hint', text(selected == null ? 'select_piece' : 'select_target'), 65, 20);
    }

    for (const to of targetsBySource.get(selected) || []) {
      scene.targets.push({
        id: targetId(to), ...onBoard(to),
        aria_label: text('move_to_cell', {cell: cellNumber(to)}),
        color: '#167543',
        hit_shape: {kind: 'polygon', points: corners(CELLS[to].up)},
      });
    }

    const last = view.last_move;
    if (last) {
      scene.paths.push(outline('last_from', last.from, '#16475c', 3, .88));
      scene.paths.push(outline('last_to', last.to, '#16475c', 4, .88));
      for (const captured of last.captured) {
        scene.paths.push(outline('lost_' + captured, captured, '#8e2621', 4, .88));
      }
      label('last_move', text('last_move', {
        from: cellNumber(last.from), to: cellNumber(last.to), count: view.moves,
      }), 503, 20);
      if (last.captured.length) {
        label('capture', text(last.captured.includes(last.to) ? 'piece_lost' : 'pieces_captured', {
          count: last.captured.length,
        }), 529, 20, '#ffd8ae');
      }
    }

    for (const [point, value] of (view.board || []).entries()) {
      if (!value) continue;
      const light = value <= 2;
      const captain = value % 2 === 0;
      const destinations = targetsBySource.get(point);
      if (destinations) {
        scene.paths.push(outline('ready_' + point, point, '#12654d', point === selected ? 5 : 3, .88));
      }
      scene.pieces.push({
        id: pieceId(point), type: light ? 'light_man' : 'dark_man', ...onBoard(point),
        text: captain ? '★' : '',
        aria_label: text(light ? (captain ? 'light_captain_on_cell' : 'light_on_cell')
          : (captain ? 'dark_captain_on_cell' : 'dark_on_cell'), {cell: cellNumber(point)}),
        actions: destinations ? (point === selected ? ['tap', 'move'] : ['tap']) : [],
        ...(point === selected ? {move_targets: destinations.map(targetId)} : {}),
        selected: point === selected,
      });
    }
    return {scene, local_state: {count: state.move_count, selected}, ...(move ? {make_move: move} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    return last && !last.captured.includes(last.to)
      ? [{piece_id: pieceId(last.to), path: [onBoard(last.from), onBoard(last.to)]}]
      : [];
  },
};
