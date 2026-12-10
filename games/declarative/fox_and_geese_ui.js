const BOARD_ID = 'board_0';
const BOARD_X = 12;
const BOARD_Y = 100;
const STEP = 72;

function position(point) {
  const [row, col] = BOARD.locations[point];
  return {x: (col + 0.5) * STEP, y: (row + 0.5) * STEP};
}

function coordinate(point) {
  const [row, col] = BOARD.locations[point];
  return String.fromCharCode(97 + col) + (7 - row);
}

function midpoint(from, to) {
  const [r, c] = BOARD.locations[from];
  const [s, d] = BOARD.locations[to];
  if (Math.max(Math.abs(r - s), Math.abs(c - d)) !== 2) return -1;
  return BOARD.locations.findIndex(([row, col]) => row * 2 === r + s && col * 2 === c + d);
}

const pieceId = (view, point) => 'animal_' + (view.piece_ids ? view.piece_ids.indexOf(point) : point);

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat === turn && Number.isInteger(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const side = index => text(index === 0 ? 'piece_fox' : 'piece_geese');
    const name = index => state.players?.[index]?.name;
    const options = active ? view.options || [] : [];
    const origins = new Set(options.map(move => move.from));
    let selected = previous?.seat === seat && previous?.moves === view.moves &&
      origins.has(previous.selected) ? previous.selected : null;
    const event = active ? message.event : null;
    let move;
    if (event?.type === 'tap') {
      const source = [...origins].find(point => pieceId(view, point) === event.id);
      if (source !== undefined) selected = selected === source ? null : source;
      else move = options.find(option => option.from === selected && 'land_' + option.to === event.id);
    } else if (event?.type === 'drop' && event.id === event.piece_id) {
      move = options.find(option => pieceId(view, option.from) === event.piece_id &&
        'land_' + option.to === event.target_id);
    }
    if (move) selected = null;

    const scene = {pieces: [], targets: [], labels: [], paths: [], controls: []};
    const label = (id, value, y, font_size = 21, color = '#f2f6f3') =>
      scene.labels.push({id, text: value, x: BOARD_X, y, font_size, color});
    const path = (id, points, color, width) =>
      scene.paths.push({id, color, width, points: points.map(point => {
        const {x, y} = position(point);
        return {x: BOARD_X + x, y: BOARD_Y + y};
      })});
    const piece = (id, type, point, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD_ID, position: position(point), actions: [], ...extra});

    const last = view.last_move;
    const over = state.status === 'over' || view.winner === 0 || view.winner === 1;
    let status = text('waiting_platform');
    if (state.replay) {
      status = text('replay', state.replay);
    } else if (over) {
      status = text(view.winner >= 0 ? 'side_wins' : 'board_finished',
        {side: view.winner >= 0 ? side(view.winner) : ''});
    } else if (Number.isInteger(turn)) {
      status = text(active ? 'your_side_turn' : 'side_turn', {side: side(turn)});
    }
    label('status', status, 10, 29, over ? '#ffda94' : '#f4fbf5');

    const player = name(over ? view.winner : turn);
    if (!state.replay && player) label('player', player, 44, 21);
    if (active) label('hint', text(selected === null ? 'choose_piece' : 'choose_landing'), 72, 20, '#c3dfd3');
    if (!active && last?.jumped >= 0 && !over) label('feedback', text('fox_captured'), 72, 20, '#ffda94');
    if (over && view.end_reason) label('end_reason', text(view.end_reason), 72, 20, '#ffda94');

    for (const [i, link] of BOARD.links.entries()) path('link_' + i, link, '#8aa497', 3);
    if (last) {
      path('last_path', [last.from, last.to], '#efad58', 7);
      piece('last_start', 'last_start', last.from);
      if (last.jumped !== -1) piece('last_capture', 'last_capture', last.jumped, {text: '×'});
    }

    for (const [point, occupant] of (view.board || []).entries()) {
      if (occupant < 0) {
        piece('point_' + point, 'point', point);
        continue;
      }
      const destinations = options.filter(option => option.from === point);
      if (origins.has(point) || last?.to === point) {
        piece('rim_' + point, selected === point ? 'selected' :
          origins.has(point) ? 'available' : 'last_start', point);
      }
      const [row, col] = BOARD.locations[point];
      piece(pieceId(view, point), occupant === 0 ? 'fox' : 'goose', point, {
        text: occupant === 0 ? '◆' : '●',
        aria_label: text(occupant === 0 ? 'cell_fox' : 'cell_geese', {row: row + 1, column: col + 1}),
        actions: destinations.length ? ['tap', 'move'] : [],
        ...(destinations.length ? {move_targets: destinations.map(option => 'land_' + option.to)} : {}),
      });
    }

    for (const point of new Set(options.map(option => option.to))) {
      // All destinations support direct dragging. Tap commits only from the selected source.
      const offered = options.some(option => option.from === selected && option.to === point);
      const jumped = offered && seat === 0 ? midpoint(selected, point) : -1;
      if (offered) {
        piece('landing_' + point, jumped === -1 ? 'step' : 'jump', point,
          jumped === -1 ? {} : {text: '×'});
      }
      scene.targets.push({id: 'land_' + point, board: BOARD_ID, position: position(point),
        color: '#00000000', hit_area: {x: -34, y: -34, width: 68, height: 68},
        aria_label: text(jumped === -1 ? 'chess_destination' : 'capture_landing', {square: coordinate(point)})});
    }

    label('capture_count', text('capture_count', {count: view.captured ?? 0}), 615, 22, '#ffda94');
    label('move_count', text('move_limit', {count: view.moves ?? 0}), 647, 20, '#c3dfd3');
    return {scene, local_state: {seat, moves: view.moves, selected}, ...(move ? {make_move: move} : {})};
  },

  getLastMoveAnimations(view) {
    const move = view.last_move;
    if (!move) return [];
    const points = move.jumped === -1 ? [move.from, move.to] : [move.from, move.jumped, move.to];
    return [{piece_id: pieceId(view, move.to), duration_ms: move.jumped === -1 ? 260 : 380,
      path: points.map(point => ({board: BOARD_ID, position: position(point)}))}];
  },
};
