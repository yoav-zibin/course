// All offered moves come from the filtered, authoritative view.
const BOARD = 'board_0';
const CELL = 69;
const ORIGIN = {x: 28, y: 100};
const position = square => ({
  x: (square % 8 + 0.5) * CELL,
  y: (Math.floor(square / 8) + 0.5) * CELL
});
const coordinate = square => String.fromCharCode(97 + square % 8) + (8 - Math.floor(square / 8));
const isT = value => value % 10 === 5;
const side = value => value < 20 ? 0 : 1;
const targetId = square => 'to_' + square;
const pieceId = square => 'piece_' + square;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && Number.isInteger(seat) && turn === seat;
    const options = active ? (view.options || []) : [];
    const sources = new Map();
    for (const move of options) {
      if (!sources.has(move.from)) sources.set(move.from, []);
      sources.get(move.from).push(move);
    }
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const sideName = index => text(index === 0 ? 'ivory' : 'slate');
    let selected = previous?.count === state.move_count && previous?.seat === seat && sources.has(previous.selected)
      ? previous.selected : null;
    const event = active ? message.event : null;
    let makeMove;
    if (event?.type === 'tap') {
      const destination = sources.get(selected)?.find(move => targetId(move.to) === event.id);
      const source = options.find(move => pieceId(move.from) === event.id)?.from;
      if (destination) makeMove = destination;
      else if (source !== undefined) selected = selected === source ? null : source;
      else if (event.id === 'clear' || options.some(move => targetId(move.to) === event.id)) selected = null;
    } else if (event?.type === 'drop' && event.id === event.piece_id) {
      makeMove = options.find(move => pieceId(move.from) === event.piece_id && targetId(move.to) === event.target_id);
    }
    if (makeMove) selected = null;

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f4f2e8') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const tile = (id, type, square, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: position(square), actions: [], ...extra});

    const winner = view.winner;
    const last = view.last_move;
    let status = text('title');
    let prompt = '';
    let statusSide = turn;
    const selectedMoves = sources.get(selected) || [];
    if (state.status === 'over' || view.draw || Number.isInteger(winner)) {
      statusSide = winner;
      status = Number.isInteger(winner) ? text('board_wins', {name: sideName(winner)})
        : text(view.draw ? 'board_draw' : 'board_finished');
      if (view.draw) prompt = text(view.moves >= 400 ? 'draw_cap' : 'draw_blocked');
      else if (Number.isInteger(winner) && last) {
        const reason = !isT(last.captured) ? 'win_corner' :
          side(last.captured) === side(board[last.to]) ? 'win_self' : 'win_capture';
        prompt = text(reason);
      }
    } else if (Number.isInteger(turn)) {
      status = text('turn', {side: sideName(turn)});
      if (active) {
        const risksT = selectedMoves.some(move => isT(board[move.to]) && side(board[move.to]) === seat);
        prompt = text(risksT ? 'own_t_warning' : selected === null ? 'pick' : 'land');
      }
    }
    if (statusSide === 0 || statusSide === 1) {
      scene.pieces.push({id: 'turn_piece', type: statusSide === 0 ? 'ivory_1' : 'slate_1',
        board: 'background', position: {x: 44, y: 36}, actions: [], text: 'T'});
    }
    label('status', status, statusSide === 0 || statusSide === 1 ? 72 : 28, 17, 28);
    if (prompt) label('prompt', prompt, 28, 60, 21);

    const selectedTargets = new Set(selectedMoves.map(move => move.to));
    const targets = new Set(options.map(move => move.to));
    if (selected !== null) scene.controls.push({id: 'clear', label: text('chess_reset'), kind: 'button'});
    for (let i = 0; i < 8; i++) {
      label('file_' + i, String.fromCharCode(97 + i), ORIGIN.x + (i + 0.5) * CELL - 5, 656, 18);
      label('rank_' + i, String(8 - i), 8, ORIGIN.y + (i + 0.5) * CELL - 11, 18);
    }
    for (const [square, value] of board.entries()) {
      const row = Math.floor(square / 8), col = square % 8;
      const level = 7 - Math.min(Math.max(col, 7 - row), Math.max(7 - col, row));
      const pos = position(square);
      tile('level_' + square, 'terrace_' + level, square);
      if (last?.from === square || last?.to === square) tile('trail_' + square, 'trail', square);
      const routes = sources.get(square);
      if (square === selected) tile('selected_' + square, 'selected', square);
      else if (routes && !selectedTargets.has(square)) tile('source_' + square, 'source', square);
      if (square === 0 || square === 63) {
        label('goal_' + square, '◆', ORIGIN.x + pos.x + 15, ORIGIN.y + pos.y + 12, 18, '#122a30');
      }
      label('height_' + square, String(level), ORIGIN.x + pos.x - 27,
        ORIGIN.y + pos.y - 32, 17, '#122a30');
      if (value) {
        const size = isT(value) ? 1 : value % 10;
        const identity = isT(value) ? 'T' : String(size);
        tile(pieceId(square), (side(value) === 0 ? 'ivory_' : 'slate_') + size, square, {
          text: identity,
          aria_label: text('piece', {side: sideName(side(value)), piece: identity, square: coordinate(square), level}),
          ...(routes ? {actions: ['tap', 'move'], move_targets: routes.map(move => targetId(move.to)),
            selected: square === selected} : {})
        });
      }
      if (selectedTargets.has(square)) tile('hint_' + square, value ? 'capture' : 'landing', square,
        value ? {position: {x: pos.x + 22, y: pos.y + 22}, text: '×'} : {});
      if (targets.has(square)) {
        const key = !value ? 'chess_destination' : side(value) !== seat ? 'capture_at' : isT(value) ? 'capture_own_t' : 'capture_own';
        scene.targets.push({id: targetId(square), board: BOARD, position: pos,
          hit_area: {x: 0, y: 0, width: CELL - 1, height: CELL - 1}, color: '#00000000',
          aria_label: text(key, {square: coordinate(square)})});
      }
    }
    if (last) {
      label('last', text(last.captured ? 'last_capture' : 'last_move',
        {from: coordinate(last.from), to: coordinate(last.to)}), 28, 684, 20);
    } else {
      label('goal_key', text('goal'), 28, 684, 20);
    }
    return {scene, local_state: {count: state.move_count, seat, selected},
      ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view, scene) {
    const last = view.last_move;
    if (!last) return [];
    const piece = scene.pieces.find(item => item.id === pieceId(last.to));
    return piece ? [{piece_id: piece.id, path: [
      {board: BOARD, position: position(last.from)}, {board: BOARD, position: piece.position}
    ]}] : [];
  }
};
