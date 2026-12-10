const {size, unit, marked, throne} = BOARD;
const LEFT = 28;
const TOP = 109;
const file = point => point % size;
const rank = point => Math.floor(point / size);
const position = point => ({x: (file(point) + 0.5) * unit, y: (size - rank(point) - 0.5) * unit});
const coordinate = point => String.fromCharCode(97 + file(point)) + (rank(point) + 1);
const pieceId = point => `piece_${point}`;
const targetId = point => `to_${point}`;
const PIECES = ['', 'attack', 'guard', 'king'];
const SYMBOLS = ['', '●', '◆', '♛'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(turn) && turn === state.acting_for_player_index;
    const moves = active ? (view.options || []) : [];
    const sources = new Set(moves.map(move => move.from));
    let source = previous?.turn === state.move_count && previous?.seat === turn &&
      sources.has(previous.source) ? previous.source : null;
    const event = message.event;
    let makeMove;
    if (active && event?.type === 'tap') {
      const point = [...sources].find(square => event.id === pieceId(square));
      if (point !== undefined) source = point === source ? null : point;
      else makeMove = moves.find(move => move.from === source && event.id === targetId(move.to));
    } else if (active && event?.type === 'drop' && event.piece_id === pieceId(source)) {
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
    let hint;
    if (view.winner === 0 || view.winner === 1) {
      status = t(view.winner === 0 ? 'attack_win' : 'guard_win');
      hint = t(view.winner === 0 ? 'king_caught' : 'king_escaped');
    } else if (view.draw) {
      status = t('board_draw');
      hint = t(view.moves >= 300 ? 'draw_limit' : 'draw_blocked');
    } else if (state.status === 'over') {
      status = t('board_finished');
    } else if (state.replay) {
      status = t('review');
    } else if (Number.isInteger(turn)) {
      status = t(turn === 0 ? 'attack_turn' : 'guard_turn');
      hint = active ? t(source === null ? 'pick_piece' : 'pick_square') : t('board_waiting');
    }
    label('status', status, 13, 30);
    if (hint) label('hint', hint, 53, 24);
    if (state.status === 'ongoing' && !state.replay && Number.isInteger(turn)) {
      label('goal', t(turn === 0 ? 'attack_goal' : 'guard_goal'), 82, 20, LEFT, '#f3c872');
    }
    const [from, to] = view.last_move || [];
    const moved = Number.isInteger(from) && Number.isInteger(to);
    if (moved) label('last_move', t('last_slide', {from: coordinate(from), to: coordinate(to)}),
      TOP + size * unit + 30, 23);

    for (const point of marked) piece(`escape_${point}`, 'escape', point, {text: '⌑'});
    piece('throne', 'throne', throne, {text: '◇'});
    for (let i = 0; i < size; i++) {
      label(`file_${i}`, String.fromCharCode(97 + i), TOP + size * unit + 4, 18,
        LEFT + (i + 0.5) * unit - 5);
      label(`rank_${i}`, String(i + 1), TOP + position(i * size).y - 10, 18, 9);
    }
    for (const [point, value] of (view.board || []).entries()) {
      const selectable = sources.has(point) && !makeMove;
      const selected = source === point;
      const target = destinations.has(point);
      if (moved && (point === from || point === to)) piece(`last_${point}`, 'last', point);
      if (selectable) piece(`ready_${point}`, selected ? 'focus' : 'ready', point);
      if (target) piece(`hint_${point}`, 'hint', point);
      if (value) piece(pieceId(point), PIECES[value], point, {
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
};
