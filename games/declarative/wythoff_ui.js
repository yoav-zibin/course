const COLUMNS = 8;
const ROWS = 12;
const STEP = 48;
const LEFT = 53;
const TOP = 155;
const BOARD_WIDTH = 440;
const position = (a, b) => ({x: LEFT + a * STEP, y: TOP + (ROWS - 1 - b) * STEP});
const destination = (view, move) => ({
  a: view.a - (move.pile !== 1 ? move.take : 0),
  b: view.b - (move.pile !== 0 ? move.take : 0),
});
const pointId = ({a, b}) => `point_${a + COLUMNS * b}`;
const directions = ['←', '↓', '↙'];
const takeKeys = ['take_a', 'take_b', 'take_both'];

function previousPosition(state, previous, view) {
  const earlier = state.presentation_history?.find(entry => entry.move_count === state.move_count - 1)?.view
    ?? (previous?.count === state.move_count - 1 ? previous.position : undefined);
  // Re-renders for the same move can arrive without history.
  const before = earlier ?? (previous?.count === state.move_count ? previous.before : undefined);
  if (!before || before.a < view.a || before.b < view.b ||
      (before.a === view.a && before.b === view.b)) return null;
  return {a: before.a, b: before.b};
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const playing = state.status === 'ongoing' && !view.over;
    const turn = state.turn_of_player_indices?.[0];
    const acting = playing && !state.replay && turn != null && turn === state.acting_for_player_index;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const playerName = index => state.players?.[index]?.name || text('player', {n: index + 1});
    const scene = {labels: [], paths: [], pieces: [], targets: []};
    const label = (id, value, x, y, size, color = '#f5f6ec') => scene.labels.push({
      id, text: value, x, y, color,
      font_size: Math.min(size, (BOARD_WIDTH - x - 16) / Math.max(1, Array.from(value).length * 0.64)),
    });
    const line = (id, a, b, color, width) => scene.paths.push({id, points: [a, b], color, width});
    const piece = (id, type, at, props = {}) => scene.pieces.push({
      id, type, board: 'board', position: at, actions: [], ...props,
    });

    const winner = view.winner == null ? null : view.winner_name || playerName(view.winner);
    const status = winner ? text('board_wins', {name: winner})
      : playing && turn != null ? text('board_wait', {name: playerName(turn)})
      : text(view.draw ? 'board_draw' : 'board_finished');
    label('status', status, 18, 13, 28);

    if (!Number.isInteger(view.a) || !Number.isInteger(view.b)) return {scene};
    label('piles', text('piles', {a: view.a, b: view.b}), 18, 49, 22, '#f4d696');

    const before = previousPosition(state, previous, view);
    if (before) {
      const a = before.a - view.a, b = before.b - view.b;
      const take = text(takeKeys[a && b ? 2 : a ? 0 : 1], {n: a || b});
      label('last', text('last', {take}), 18, 79, 20);
    } else if (playing) {
      label('goal', text('goal'), 18, 79, 20);
    }
    if (acting) label('prompt', text('prompt'), 18, 106, 19, '#cbe5d9');

    for (let a = 0; a < COLUMNS; a++) {
      line(`column_${a}`, position(a, 0), position(a, ROWS - 1), '#547a73', 1);
      label(`axis_a_${a}`, String(a), position(a, 0).x - 5, 703, 18);
    }
    for (let b = 0; b < ROWS; b++) {
      line(`row_${b}`, position(0, b), position(COLUMNS - 1, b), '#547a73', 1);
      label(`axis_b_${b}`, String(b), 13, position(0, b).y - 10, 18);
    }
    label('axis_a', 'A', 414, 703, 17, '#f4d696');
    label('axis_b', 'B', 13, 126, 17, '#f4d696');
    piece('goal_point', 'goal', position(0, 0), {text: '◎', aria_label: text('goal')});
    if (before) line('last_move', position(before.a, before.b), position(view.a, view.b), '#f4d696', 4);

    const moves = new Map();
    for (const move of acting ? view.options || [] : []) {
      const dest = destination(view, move);
      const id = pointId(dest);
      const at = position(dest.a, dest.b);
      const action = text(takeKeys[move.pile], {n: move.take});
      const tip = text('destination', {action, a: dest.a, b: dest.b});
      moves.set(id, move);
      piece(`amount_${id}`, takeKeys[move.pile], at, {text: `${directions[move.pile]}${move.take}`});
      scene.targets.push({
        id, board: 'board', position: at, aria_label: tip, color: '#00000000',
        hit_area: {x: -23, y: -23, width: 46, height: 46},
      });
    }
    piece('current', 'current', position(view.a, view.b), {
      text: '◆', aria_label: text('piles', {a: view.a, b: view.b}),
    });
    const move = message.event?.type === 'tap' ? moves.get(message.event.id) : undefined;
    return {
      scene,
      local_state: {count: state.move_count, position: {a: view.a, b: view.b}, before},
      ...(move ? {make_move: move} : {}),
    };
  },
};
