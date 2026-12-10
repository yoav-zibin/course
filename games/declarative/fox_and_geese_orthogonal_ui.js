const BOARD_ID = 'board_0';
const STEP = 72;

function position(point) {
  const [row, col] = BOARD.locations[point];
  return {x: (col + 0.5) * STEP, y: (row + 0.5) * STEP};
}

function indexOf([row, col]) {
  return BOARD.locations.findIndex(([r, c]) => r === row && c === col);
}

function coordinate(point) {
  const [row, col] = BOARD.locations[point];
  return String.fromCharCode(97 + col) + (7 - row);
}

function animalId(seat, point) {
  return seat === 0 ? 'fox' : 'goose_' + point;
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && Number.isInteger(seat) && seat === turn;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const side = index => text(index === 0 ? 'piece_fox' : 'piece_geese');
    const options = active ? view.options || [] : [];
    const routes = options.filter(option => !option.stop);
    const origins = new Set(routes.map(option => option.from));
    let selected = null;
    if (seat === 0 && routes.length) {
      selected = routes[0].from;
    } else if (previous?.seat === seat && previous?.count === state.move_count && origins.has(previous.selected)) {
      selected = previous.selected;
    }
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    let move;
    if (event.startsWith('from_') && seat === 1) {
      const point = Number(event.slice(5));
      if (origins.has(point)) selected = selected === point ? null : point;
    } else if (event === 'stop_jumping') {
      move = options.find(option => option.stop);
    } else {
      move = routes.find(option => option.from === selected && event === 'to_' + option.to);
    }

    const scene = {pieces: [], targets: [], paths: [], labels: [], controls: []};
    const piece = (id, type, point, extra = {}) => scene.pieces.push({
      id, type, board: BOARD_ID, position: position(point), actions: [], ...extra
    });
    const label = (id, value, y, font_size = 23, color = '#f3f9f4') =>
      scene.labels.push({id, text: value, x: BOARD.x, y, font_size, color});
    const path = (id, indices, color, width) => scene.paths.push({
      id, color, width, points: indices.map(point => {
        const {x, y} = position(point);
        return {x: BOARD.x + x, y: BOARD.y + y};
      })
    });
    const target = (id, point, aria_label) => scene.targets.push({
      id, board: BOARD_ID, position: position(point), color: '#00000000',
      hit_area: {x: -34, y: -34, width: 68, height: 68}, aria_label
    });

    const over = state.status === 'over';
    const winner = view.winner;
    const last = view.last_move;
    let status = text('waiting_platform');
    let detail;
    if (over) {
      if (view.draw) {
        status = text('board_draw');
        detail = text('quiet_draw');
      } else if (winner === 0 || winner === 1) {
        status = text('side_wins', {side: side(winner)});
        detail = text(winner === 1 ? 'fox_trapped' : view.captured >= 9 ? 'fox_goal' : 'geese_blocked');
      } else {
        status = text('board_finished');
      }
    } else if (Number.isInteger(turn)) {
      status = text('side_turn', {side: side(turn)});
      detail = state.players?.[turn]?.name;
    }
    label('status', status, 9, 31, over ? '#ffda94' : '#f3f9f4');
    if (detail) label('detail', detail, 47, 22);
    if (state.replay) {
      label('prompt', text('replay', state.replay), 77, 21, '#c4dfd3');
    } else if (active) {
      label('prompt', text(view.jumping ? 'jump_or_end' : selected === null ? 'choose_goose' : 'choose_landing'),
        77, 23, '#d7efb8');
    } else if (last?.captured && !over) {
      label('prompt', text('fox_captured'), 77, 23, '#ffda94');
    }

    for (const [i, link] of BOARD.links.entries()) path('link_' + i, link, '#8aa497', 3);
    if (last) {
      const from = indexOf(last.from);
      const to = indexOf(last.to);
      path('last_path', [from, to], '#efad58', 6);
      piece('last_start', 'last_move', from);
      piece('last_end', 'last_move', to);
      if (last.captured) {
        piece('last_capture', 'capture', indexOf(last.captured), {text: '×'});
      }
    }

    for (const [point, occupant] of (view.board || []).entries()) {
      if (occupant === -1) {
        piece('point_' + point, 'point', point);
      } else {
        const movable = origins.has(point);
        const [row, col] = BOARD.locations[point];
        const description = text(occupant === 0 ? 'cell_fox' : 'cell_geese', {row: row + 1, column: col + 1});
        if (movable) piece('rim_' + point, selected === point ? 'selected' : 'available', point);
        piece(animalId(occupant, point), occupant === 0 ? 'fox' : 'goose', point,
          {text: occupant === 0 ? '◆' : '', aria_label: description});
        if (movable && occupant === 1) {
          target('from_' + point, point, text('chess_origin', {square: coordinate(point)}));
        }
      }
    }

    for (const option of routes.filter(route => route.from === selected)) {
      const from = BOARD.locations[selected];
      const to = BOARD.locations[option.to];
      const jump = Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1]) === 2;
      piece('landing_' + option.to, jump ? 'jump' : 'step', option.to, jump ? {text: '×'} : {});
      target('to_' + option.to, option.to,
        text(jump ? 'capture_landing' : 'chess_destination', {square: coordinate(option.to)}));
    }
    if (view.jumping && active) {
      scene.controls.push({id: 'stop_jumping', label: text('stop_jumping'), kind: 'button'});
    }
    if (view.geese) {
      label('flock', text('flock_count', {count: view.geese.length}), 621, 24, '#ffda94');
      label('quiet', text('quiet_count', {count: view.quiet_moves ?? 0}), 653, 21, '#c4dfd3');
    }
    const local = {seat, count: state.move_count, selected: move ? null : selected};
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return [];
    return [{piece_id: animalId(last.seat, indexOf(last.to)), duration_ms: last.captured ? 320 : 220,
      path: [last.from, last.to].map(point => ({board: BOARD_ID, position: position(indexOf(point))}))}];
  }
};
