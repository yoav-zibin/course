const BOARD = 'board_0';
const UNIT = 72;
const BOARD_X = 24;
const BOARD_Y = 72;

function position(point) {
  return {x: (point % 5 + 0.5) * UNIT, y: (Math.floor(point / 5) + 0.5) * UNIT};
}

function coordinate(point) {
  return String.fromCharCode(97 + point % 5) + (5 - Math.floor(point / 5));
}

function jump(from, to) {
  return Math.max(Math.abs(from % 5 - to % 5), Math.abs(Math.floor(from / 5) - Math.floor(to / 5))) === 2;
}

const gameUI = {
  getLastMoveAnimations(view) {
    if (!view.last_move) return [];
    const {from, to, capture} = view.last_move;
    const route = capture ? [from, (from + to) / 2, to] : [from, to];
    return [{piece_id: 'piece_' + to, path: route.map(point => ({board: BOARD, position: position(point)}))}];
  },

  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && turn !== undefined && seat === turn;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const moves = active ? view.options || [] : [];
    const bySource = new Map();
    for (const move of moves) {
      if (!bySource.has(move.from)) bySource.set(move.from, []);
      bySource.get(move.from).push(move);
    }
    let selected = previous && previous.count === state.move_count && previous.seat === seat && bySource.has(previous.selected)
      ? previous.selected : null;
    const event = active ? message.event : null;
    let makeMove;
    if (event?.type === 'tap') {
      if (event.id.startsWith('piece_')) {
        const from = Number(event.id.slice(6));
        if (bySource.has(from)) selected = selected === from ? null : from;
      } else if (event.id.startsWith('to_')) {
        const to = Number(event.id.slice(3));
        makeMove = bySource.get(selected)?.find(move => move.to === to);
      }
    } else if (event?.type === 'drop') {
      const from = Number(event.piece_id?.match(/^piece_(\d+)$/)?.[1]);
      const to = Number(event.target_id?.match(/^to_(\d+)$/)?.[1]);
      makeMove = bySource.get(from)?.find(move => move.to === to);
    }
    if (makeMove) selected = null;

    const scene = {pieces: [], labels: [], paths: [], targets: []};
    const label = (id, value, x, y, font_size = 18, color = '#fff1db') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, point, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: position(point), actions: [], ...extra});
    const path = (id, color, width, points) => scene.paths.push({
      id, color, width, points: points.map(point => {
        const {x, y} = position(point);
        return {x: BOARD_X + x, y: BOARD_Y + y};
      }),
    });

    for (let point = 0; point < 25; point++) {
      const row = Math.floor(point / 5), col = point % 5;
      if (col < 4) path('row_' + point, '#77593a', 2.5, [point, point + 1]);
      if (row < 4) path('col_' + point, '#77593a', 2.5, [point, point + 5]);
      if (row < 4 && (row + col) % 2 === 0) {
        if (col > 0) path('dl_' + point, '#77593a', 2.5, [point, point + 4]);
        if (col < 4) path('dr_' + point, '#77593a', 2.5, [point, point + 6]);
      }
      if (row === 4) label('file_' + col, coordinate(point)[0], BOARD_X + position(point).x - 4, 412, 15, '#513721');
      if (col === 0) label('rank_' + row, String(5 - row), 33, BOARD_Y + position(point).y - 8, 15, '#513721');
    }

    const recent = view.last_move;
    if (recent) path('last_route', recent.capture ? '#9d3228' : '#31576a', 6, [recent.from, recent.to]);
    const destinations = new Set(moves.map(move => move.to));
    const selectedMoves = bySource.get(selected) || [];
    for (const point of destinations) {
      const route = selectedMoves.find(move => move.to === point);
      const capture = route && jump(route.from, route.to);
      scene.targets.push({
        id: 'to_' + point, board: BOARD, position: position(point),
        hit_area: {x: 0, y: 0, width: 62, height: 62},
        aria_label: text(capture ? 'capture_to' : 'move_to_point', {point: coordinate(point)}),
        color: '#00000000',
      });
      if (route) piece('destination_' + point, capture ? 'capture' : 'step', point, {text: capture ? '×' : '•'});
    }

    for (let point = 0; point < 25; point++) {
      const tiger = view.tigers?.includes(point);
      const count = view.goats?.[point] || 0;
      const legal = bySource.get(point) || [];
      if (!tiger && !count) {
        piece('point_' + point, 'point', point);
        continue;
      }
      if (point === selected || legal.length) piece('ring_' + point, point === selected ? 'selected' : 'source', point);
      piece('piece_' + point, tiger ? 'tiger' : 'goat', point, {
        text: tiger ? '◆' : String(count),
        aria_label: text(tiger ? 'tiger_on_point' : count === 1 ? 'goat_on_point' : 'goats_on_point',
          {count, point: coordinate(point)}),
        ...(legal.length ? {actions: ['tap', 'move'], move_targets: legal.map(move => 'to_' + move.to),
          selected: point === selected} : {}),
      });
    }

    const name = index => {
      const chars = Array.from(state.players?.[index]?.name || '');
      return chars.length > 18 ? chars.slice(0, 17).join('') + '…' : chars.join('');
    };
    const role = index => index === 0 ? 'goats_side' : 'tigers_side';
    const player = index => name(index)
      ? text(index === 0 ? 'goats_player' : 'tigers_player', {name: name(index)}) : text(role(index));
    let status = text('waiting_platform');
    let hint = '';
    if (state.status === 'over') {
      if (view.draw) {
        status = text('board_draw');
        hint = text('move_limit');
      } else if (view.winner === 0 || view.winner === 1) {
        status = text('board_wins', {name: player(view.winner)});
        hint = text(view.winner === 0 ? 'tigers_trapped' : view.captured === 20 ? 'all_captured' : 'goats_blocked');
      } else status = text('board_finished');
    } else if (turn !== undefined) {
      status = player(turn);
      hint = state.replay ? text('replay') : active
        ? text(selected === null ? turn === 0 ? 'choose_goat' : 'choose_tiger'
          : selectedMoves.some(move => jump(move.from, move.to)) ? 'choose_capture_or_step' : 'choose_destination')
        : text('waiting_for', {name: name(turn) || text(role(turn))});
    }
    label('status', status, 24, 10, 22);
    if (hint) label('hint', hint, 24, 41);
    label('captured', text('goats_captured', {count: view.captured || 0}), 24, 436, 17);
    if (recent) {
      label('last_move', text(recent.capture ? 'last_capture' : 'last_step',
        {from: coordinate(recent.from), to: coordinate(recent.to)}), 24, 459, 17);
    }
    return {scene, local_state: {count: state.move_count, seat, selected}, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
