const squareName = point => String.fromCharCode(97 + point % 8) + (8 - Math.floor(point / 8));
const squarePosition = point => ({x: 69 * (point % 8 + 0.5), y: 69 * (Math.floor(point / 8) + 0.5)});

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(seat) && state.turn_of_player_indices?.includes(seat);
    const legal = active ? view.legal || [] : [];
    const sources = new Set(legal.map(move => move.from));
    let selected = previous?.count === state.move_count && previous.seat === seat &&
      sources.has(previous.selected) ? previous.selected : null;
    const event = active && message.event?.type === 'tap' ? /^(from|to)_0_(\d+)$/.exec(message.event.id) : null;
    let makeMove;
    if (event) {
      const point = Number(event[2]);
      if (event[1] === 'from' && sources.has(point)) {
        selected = selected === point ? null : point;
      } else if (event[1] === 'to') {
        makeMove = legal.find(move => move.from === selected && move.to === point);
      }
    }
    const destinations = new Set(legal.filter(move => move.from === selected).map(move => move.to));
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], targets: []};
    const label = (id, value, x, y, font_size, color = '#f8f0da') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, point, extra = {}) =>
      scene.pieces.push({id, type, board: 'board_0', position: squarePosition(point), actions: [], ...extra});

    const role = view.seat === 0 ? 'maharajah' : 'sepoys';
    const winner = view.winners?.[0];
    const finished = state.status === 'over';
    const status = finished ? (winner === 0 ? 'maharajah_wins' : winner === 1 ? 'sepoys_wins' :
      view.reason ? 'board_draw' : 'board_finished') : (role + '_turn');
    label('status', text(status), 25, 10, 32);
    if (finished && view.reason) {
      label('detail', text(view.reason), 25, 49, 25);
    } else if (!finished) {
      const detail = view.check ? 'in_check' : active ? (selected === null ? 'pick_piece' : 'pick_square') :
        state.replay ? 'replay' : 'board_waiting';
      label('detail', text(detail), 25, 49, 25, view.check ? '#ffcbac' : '#f8f0da');
    }
    if (view.last_move) {
      const {from, to, capture} = view.last_move;
      label('last_move', text(capture ? 'last_capture' : 'last_move',
        {from: squareName(from), to: squareName(to)}), 25, 658, 26);
    } else if (!finished && state.move_count === 0) {
      label('movement', text('movement'), 25, 658, 26);
    }

    const checkedSquare = view.check ? view.board.indexOf(view.seat === 0 ? 9 : -6) : -1;
    for (const [point, value] of (view.board || []).entries()) {
      const position = squarePosition(point);
      if (point % 8 === 0) label('rank_' + point, squareName(point)[1], 8, 83 + position.y - 12, 18);
      if (point >= 56) label('file_' + point, squareName(point)[0], 25 + position.x - 5, 636, 18);
      if (point === view.last_move?.from || point === view.last_move?.to) piece('recent_' + point, 'recent', point);
      if (point === checkedSquare) piece('check_' + point, 'checked', point);
      if (point === selected) piece('selected_' + point, 'selected', point);
      const source = sources.has(point);
      const destination = destinations.has(point);
      if (destination && value) piece('capture_' + point, 'capture', point);
      const square = squareName(point);
      if (value) {
        const kind = Math.abs(value);
        const id = destination ? 'to_0_' + point : source ? 'from_0_' + point : 'piece_' + point;
        const aria = destination ? text('capture_at', {square}) : source ? text('chess_origin', {square}) :
          text(kind === 9 ? 'maharajah_at' : 'sepoy_at', {square});
        piece(id, kind === 9 ? 'white_fairy' : 'chess_piece', point, {
          ...(kind === 9 ? {text: 'M'} : {asset: 'black_' + kind}),
          actions: source || destination ? ['tap'] : [],
          aria_label: aria,
        });
      } else if (destination) {
        piece('dot_' + point, 'destination_dot', point);
        scene.targets.push({id: 'to_0_' + point, board: 'board_0', position,
          color: '#00000000', aria_label: text('chess_destination', {square}),
          hit_area: {x: -34, y: -34, width: 68, height: 68}});
      }
    }
    return {scene, local_state: {seat, selected, count: state.move_count},
      ...(makeMove ? {make_move: makeMove} : {})};
  },
};
