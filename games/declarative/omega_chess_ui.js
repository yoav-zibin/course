// Square indices are shared with the rules. The padded outer row and column
// are empty except for the four corner squares.
const UNIT = 46;
const LEFT = 25;
const TOP = 113;
const CORNERS = {0: 'w4', 11: 'w3', 132: 'w1', 143: 'w2'};

function position(point) {
  return {x: (point % 12 + 0.5) * UNIT, y: (Math.floor(point / 12) + 0.5) * UNIT};
}

function coordinate(point) {
  return CORNERS[point] ?? (String.fromCharCode(96 + point % 12) + (10 - Math.floor(point / 12)));
}

const gameUI = {
  getLastMoveAnimations(view) {
    const move = view.last_move;
    return move ? [{piece_id: 'man_' + move.to,
      path: [move.from, move.to].map(point => ({board: 'board_0', position: position(point)}))}] : [];
  },

  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const side = index => text(index === 0 ? 'side_white' : 'side_black');
    const options = active ? (view.options || []) : [];
    const sources = new Set(options.map(move => move.from));
    const local = {count: state.move_count, seat, from: null, to: null};
    if (previous && previous.count === local.count && previous.seat === seat && sources.has(previous.from)) {
      local.from = previous.from;
      local.to = previous.to;
    }

    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const square = /^(from|to)_0_(\d+)$/.exec(event);
    const choices = () => options.filter(move => move.from === local.from && move.to === local.to);
    let makeMove;
    if (event === 'reset') {
      local.from = null;
      local.to = null;
    } else if (square) {
      const point = Number(square[2]);
      if (square[1] === 'from' && sources.has(point) && local.to === null) {
        local.from = local.from === point ? null : point;
      } else if (square[1] === 'to' && local.to === null && options.some(move => move.from === local.from && move.to === point)) {
        local.to = point;
        if (choices().length === 1) makeMove = choices()[0];
      }
    } else if (event.startsWith('choose_') && local.to !== null) {
      makeMove = choices()[Number(event.slice(7))];
    }

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size = 24, color = '#fff6e5') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const control = (id, value) => scene.controls.push({id, label: value, kind: 'button'});
    const piece = (id, type, pos, extra = {}) =>
      scene.pieces.push({id, type, board: 'board_0', position: pos, actions: [], ...extra});
    const over = state.status === 'over' || view.over;
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const winner = view.winner;
    const heading = over
      ? winner != null ? text('side_wins', {side: side(winner)}) : text(view.draw ? 'board_draw' : 'board_finished')
      : turn == null ? text('title') : text(active ? 'side_your_turn' : 'side_turn', {side: side(turn)});
    label('status', heading, LEFT, 14, 31);
    const detail = view.end_reason ? text('end_' + view.end_reason)
      : active && local.to !== null ? text('pick_promotion')
      : !over && view.check != null ? text('side_check', {side: side(turn)})
      : !active ? '' : text(local.from !== null ? 'pick_destination' : 'pick_piece');
    if (detail) label('detail', detail, LEFT, 51);
    if (view.last_move) {
      label('last_move', text('last_move', {from: coordinate(view.last_move.from), to: coordinate(view.last_move.to)}),
        LEFT, 82, 21, '#bfd7ce');
    }

    const board = view.board || [];
    const destinations = new Set(options.filter(move => move.from === local.from).map(move => move.to));
    for (let i = 1; i <= 10; i++) {
      const pos = position(i);
      label('file_' + i, String.fromCharCode(96 + i), LEFT + pos.x - 5, TOP + UNIT * 12 + 3, 19);
      label('rank_' + i, String(10 - i), LEFT + 13, TOP + position(i * 12).y - 9, 19);
    }
    for (const [point, value] of board.entries()) {
      const pos = position(point);
      if (value === '#') {
        piece('void_' + point, 'void', pos);
        continue;
      }
      if (point === view.last_move?.from || point === view.last_move?.to) piece('last_' + point, 'last', pos);
      if (point === view.check) piece('check_' + point, 'check', pos);
      if (point === local.from || point === local.to) piece('selected_' + point, 'selected', pos);

      if (value !== '.') {
        const token = value.toUpperCase();
        const color = value === token ? 'white' : 'black';
        const standard = ' PNBRQK'.indexOf(token);
        piece('man_' + point, standard > 0 ? 'chess_piece' : color + '_fairy', pos,
          standard > 0 ? {asset: color + '_' + standard} : {text: token});
      }
      const destination = local.to === null && destinations.has(point);
      const source = local.to === null && sources.has(point);
      if (!destination && !source) continue;
      if (destination) {
        piece('hint_' + point, value === '.' ? 'hint' : 'capture', pos, {z: 2});
      } else if (local.from === null) {
        piece('source_' + point, 'source', {x: pos.x + 15, y: pos.y + 15}, {z: 2});
      }
      scene.targets.push({id: (destination ? 'to_0_' : 'from_0_') + point,
        board: 'board_0', position: pos, hit_area: {x: -23, y: -23, width: UNIT, height: UNIT},
        color: '#00000000', aria_label: text(destination ? 'chess_destination' : 'chess_origin', {square: coordinate(point)})});
    }

    if (local.to !== null && !makeMove) {
      choices().forEach((move, i) => control('choose_' + i, text('chess_promote', {piece: text('piece_' + move.promo)})));
    }
    if (local.from !== null) control('reset', text('chess_reset'));
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
