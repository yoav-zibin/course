const {size, unit, marked, throne} = BOARD;
const LEFT = 28;
const TOP = 105;
const position = point => ({
  x: (point % size + 0.5) * unit,
  y: (Math.floor(point / size) + 0.5) * unit,
});
const coordinate = point => String.fromCharCode(97 + point % size) + (size - Math.floor(point / size));
const pieceId = (view, point) => `piece_${view.piece_ids?.[point] ?? point}`;
const targetId = point => `to_${point}`;
const TYPES = ['', 'attack', 'guard', 'king'];
const SYMBOLS = ['', '●', '◆', '♛'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && !view.over &&
      Number.isInteger(turn) && turn === state.acting_for_player_index;
    const moves = active ? (view.options || []) : [];
    const origins = new Set(moves.map(move => move.from));
    let source = previous?.turn === state.move_count && previous?.seat === turn &&
      origins.has(previous.source) ? previous.source : null;
    const event = message.event;
    let makeMove;
    if (active && event?.type === 'tap') {
      const point = [...origins].find(square => event.id === pieceId(view, square));
      if (point !== undefined) source = point === source ? null : point;
      else makeMove = moves.find(move => move.from === source && event.id === targetId(move.to));
    } else if (active && source !== null && event?.type === 'drop' && event.piece_id === pieceId(view, source)) {
      makeMove = moves.find(move => move.from === source && event.target_id === targetId(move.to));
    }
    if (makeMove) source = null;
    const destinations = new Set(moves.filter(move => move.from === source).map(move => move.to));

    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], targets: []};
    const label = (id, text, y, font_size, x = LEFT, color = '#fff4e2') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, point, props = {}) =>
      scene.pieces.push({id, type, board: 'board', position: position(point), actions: [], ...props});

    let status = t('title');
    let detail;
    if (view.over && view.draw) {
      status = t('board_draw');
      detail = t('draw_limit', {n: 160});
    } else if (view.over && (view.winner === 0 || view.winner === 1)) {
      status = t(view.winner === 0 ? 'attack_win' : 'guard_win');
      const king = view.board.indexOf(3);
      detail = t(king < 0 ? 'king_caught' : marked.includes(king) ? 'king_escaped' : 'blocked_loss');
    } else if (state.status === 'over') {
      status = t('board_finished');
    } else if (state.replay) {
      status = t('review');
    } else if (Number.isInteger(turn)) {
      status = t(turn === 0 ? 'attack_turn' : 'guard_turn');
      detail = t(turn === 0 ? 'attack_goal' : 'guard_goal');
      label('prompt', t(active ? (source === null ? 'pick_piece' : 'pick_square') : 'board_waiting'),
        76, 22, LEFT, '#a6ebd0');
    }
    label('status', status, 8, 31);
    if (detail) label('detail', detail, 47, 24, LEFT, '#f3c872');

    const bottom = TOP + size * unit;
    const last = view.last_move;
    const captured = new Set(last?.captured || []);
    const squares = points => points.map(coordinate);
    if (last) {
      label('last_move', t('last_slide', {from: coordinate(last.from), to: coordinate(last.to)}), bottom + 27, 23);
      if (captured.size) {
        label('captured', t('captured', {squares: squares([...captured]).join(', ')}), bottom + 55, 22);
      }
    }
    for (const point of marked) piece(`escape_${point}`, 'escape', point, {text: '⌑'});
    piece('throne', 'throne', throne, {text: '◇'});
    for (let i = 0; i < size; i++) {
      label(`file_${i}`, String.fromCharCode(97 + i), bottom + 3, 18, LEFT + (i + 0.5) * unit - 5);
      label(`rank_${i}`, String(size - i), TOP + position(i * size).y - 10, 18, 8);
    }
    for (const [point, value] of (view.board || []).entries()) {
      const selectable = origins.has(point) && !makeMove;
      const selected = source === point;
      const target = destinations.has(point);
      if (last && (point === last.from || point === last.to)) piece(`last_${point}`, 'last', point);
      if (captured.has(point)) piece(`captured_${point}`, 'captured', point, {text: '×'});
      if (selectable) piece(`ready_${point}`, selected ? 'focus' : 'ready', point);
      if (target) piece(`hint_${point}`, 'hint', point);
      if (value) piece(pieceId(view, point), TYPES[value], point, {
        text: SYMBOLS[value],
        ...(selectable ? {aria_label: t('tafl_from', {square: coordinate(point)}), actions: ['tap']} : {}),
        ...(selected ? {selected: true, actions: ['tap', 'move'], move_targets: [...destinations].map(targetId)} : {}),
      });
      if (target) scene.targets.push({
        id: targetId(point), board: 'board', position: position(point),
        hit_area: {x: -unit / 2, y: -unit / 2, width: unit, height: unit},
        color: '#00000000', aria_label: t('tafl_to', {square: coordinate(point)}),
      });
    }
    return {scene, local_state: {turn: state.move_count, seat: turn ?? null, source},
      ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const move = view?.last_move;
    if (!move) return [];
    return [{
      piece_id: pieceId(view, move.to),
      path: [move.from, move.to].map(point => ({board: 'board', position: position(point)})),
    }];
  },
};
