const BOARD = 'board_0';
const LEFT = 20;
const TOP = 101;
const CELL = 72;
const position = point => ({x: 46 + CELL * (point % 5), y: 35 + CELL * Math.floor(point / 5)});
const coordinate = point => String.fromCharCode(97 + point % 5) + (5 - Math.floor(point / 5));
const pointId = (kind, point) => kind + '_0_' + point;

// Legal options come from the rules engine. Only inspect the line to label a jump.
function isCapture(board, {from, to}) {
  const step = Math.sign(to % 5 - from % 5) + 5 * Math.sign(Math.floor(to / 5) - Math.floor(from / 5));
  for (let point = from + step; point !== to; point += step) {
    if (board[point]) return true;
  }
  return false;
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const finished = state.status === 'over' || view.draw || Number.isInteger(view.winner);
    const turn = state.turn_of_player_indices?.[0] ?? view.to_move;
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !finished && !state.replay && seat != null && seat === turn;
    const moves = active ? view.options || [] : [];
    const chain = view.chain_from != null;
    const sources = new Set(moves.map(move => move.from));
    let selected = active && chain && sources.has(view.chain_from) ? view.chain_from : null;
    if (!chain && previous?.ply === view.moves && previous?.seat === seat && sources.has(previous.selected)) {
      selected = previous.selected;
    }

    const event = active && message.event?.type === 'tap' ? message.event.id : null;
    for (const from of sources) {
      if (event === pointId('from', from) && !chain) selected = selected === from ? null : from;
    }
    const choices = new Map(moves.filter(move => move.from === selected).map(move => [move.to, move]));
    const makeMove = [...choices.values()].find(move => event === pointId('to', move.to));

    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const player = index => state.players?.find(row => row.player_index === index)?.name ||
      state.players?.[index]?.name || text(index === 0 ? 'light' : 'dark');

    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const label = (id, value, x, y, size, color = '#ffefd2', fit = 0) => {
      const font_size = fit ? Math.min(size, fit / Math.max(Array.from(value).length, 1)) : size;
      scene.labels.push({id, text: value, x, y, font_size, color});
    };
    const piece = (id, type, point, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: position(point), actions: [], ...extra});
    const line = (id, from, to, color, width) => {
      const points = [from, to].map(point => {
        const {x, y} = position(point);
        return {x: LEFT + x, y: TOP + y};
      });
      scene.paths.push({id, color, width, points});
    };
    const target = (kind, point, aria_label) =>
      scene.targets.push({id: pointId(kind, point), board: BOARD, position: position(point),
        color: '#00000000', aria_label, hit_area: {x: -35, y: -35, width: 70, height: 70}});

    const light = board.filter(value => value === 1 || value === 2).length;
    const dark = board.filter(value => value === 3 || value === 4).length;
    const statusSeat = finished ? view.winner : turn;
    let status = text('board_finished');
    let prompt = '';
    if (view.draw) {
      status = text('board_draw');
      prompt = text('move_limit');
    } else if (Number.isInteger(view.winner)) {
      status = text('board_wins', {name: player(view.winner)});
      prompt = text((view.winner === 0 ? dark : light) === 0 ? 'all_captured' : 'blocked');
    } else if (!finished && Number.isInteger(turn)) {
      status = text('turn_name', {name: player(turn)});
      if (chain) prompt = text(active ? 'chain_land' : 'chain_wait');
      else if (active && moves.length) {
        const capture = isCapture(board, moves[0]);
        prompt = text(selected !== null ? (capture ? 'jump_land' : 'step_land') :
          (capture ? 'longest_capture' : 'choose_piece'));
      }
    }

    if (Number.isInteger(statusSeat)) {
      scene.pieces.push({id: 'side_to_move', type: statusSeat === 0 ? 'light_man' : 'dark_man',
        board: 'background', position: {x: 33, y: 33}, scale: 0.5, actions: []});
    }
    label('status', status, Number.isInteger(statusSeat) ? 56 : LEFT, 16, 29, '#ffefd2', 550);
    if (prompt) label('prompt', prompt, LEFT, 58, 22, '#ffd580', 565);

    for (let i = 0; i < 5; i++) {
      line('row_' + i, i * 5, i * 5 + 4, '#664d3a', 2);
      line('col_' + i, i, 20 + i, '#664d3a', 2);
      label('file_' + i, String.fromCharCode(97 + i), LEFT + position(i).x - 5, 447, 16, '#493321');
      label('rank_' + i, String(5 - i), LEFT + 10, TOP + position(i * 5).y - 10, 16, '#493321');
    }
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const point = row * 5 + col;
        line('down_' + point, point, point + 6, '#8d6e53', 1.5);
        line('up_' + point, point + 1, point + 5, '#8d6e53', 1.5);
      }
    }
    const last = view.last_move;
    if (last) {
      line('last_line', last.from, last.to, '#116764', 5);
      if (last.over != null) piece('captured_point', 'capture_mark', last.over, {text: '×'});
    }

    for (const [point, value] of board.entries()) {
      if (point === selected) piece('selection_' + point, 'selected', point);
      else if (sources.has(point)) piece('source_' + point, 'source', point);
      else if (last?.to === point) piece('last_landing', 'last', point);
      if (choices.has(point)) {
        piece('landing_' + point, 'landing', point);
        target('to', point, text(isCapture(board, choices.get(point)) ? 'jump_to' : 'chess_destination',
          {square: coordinate(point)}));
      }
      if (value) {
        piece('man_' + point, value < 3 ? 'light_man' : 'dark_man', point,
          value % 2 === 0 ? {text: '◆'} : {});
        if (sources.has(point) && !chain) target('from', point, text('chess_origin', {square: coordinate(point)}));
      }
    }

    label('counts', text('piece_counts', {light, dark}), LEFT, 486, 22, '#ffefd2', 565);
    if (last) {
      const route = coordinate(last.from) + ' → ' + coordinate(last.to);
      const key = last.over != null ? (last.promoted ? 'capture_crown' : 'last_capture') :
        (last.promoted ? 'last_crown' : 'last_move');
      label('latest', text(key, {route}), LEFT, 516, 20, '#a9e2d7', 565);
    }
    return {scene, local_state: {ply: view.moves, seat, selected}, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    return last ? [{piece_id: 'man_' + last.to, duration_ms: 240, path: [
      {board: BOARD, position: position(last.from)}, {board: BOARD, position: position(last.to)}
    ]}] : [];
  }
};
