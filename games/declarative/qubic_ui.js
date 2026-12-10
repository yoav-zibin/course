const MARKS = ['X', 'O'];
const STONES = ['first', 'second'];

function qubicLatestCell(board, prior) {
  if (!prior || prior.length !== board.length) return null;
  let changed = null;
  for (let i = 0; i < board.length; i++) {
    if (prior[i] === board[i]) continue;
    if (changed !== null || prior[i] !== 0 || !board[i]) return null;
    changed = i;
  }
  return changed;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g,
      (_, arg) => String(values[arg] ?? ''));
    const scene = {pieces: [], labels: [], targets: []};
    const over = state.status === 'over' || view.winner != null || view.draw;
    const active = !over && !state.replay && state.status === 'ongoing'
      && state.acting_for_player_index != null;
    const seat = over ? view.winner : state.turn_of_player_indices?.[0];
    const player = state.players[seat];
    const name = player ? Array.from(player.name).slice(0, 14).join('') : '';
    const label = (id, text, x, y, font_size, color = '#f9efe1') =>
      scene.labels.push({id, text, x, y, font_size, color});

    if (player) {
      scene.pieces.push({id: 'turn_mark', board: 'background', type: STONES[seat],
        position: {x: 37, y: 34}, scale: 0.78, text: MARKS[seat]});
    }
    const status = over ? player ? 'board_wins' : view.draw ? 'board_draw' : 'board_finished'
      : active ? 'board_turn' : player ? 'board_wait' : 'title';
    label('status', t(status, {name}), player ? 65 : 16, 23, 25);
    if (active) label('hint', t('hint'), 16, 65, 21);

    const ply = view.ply;
    const historical = state.presentation_history?.find(entry => entry.move_count === ply - 1);
    const prior = historical?.view?.board ?? (previous?.ply === ply - 1 ? previous.board : null);
    const sameBoard = previous?.ply === ply && view.board.every((value, i) => value === previous.board[i]);
    const latest = prior ? qubicLatestCell(view.board, prior) : sameBoard ? previous.latest : null;
    const winning = new Set(over && player ? BOARD.lines
      .filter(line => line.every(point => view.board[point] === seat + 1)).flat() : []);

    const layer = point => Math.floor(point / 16);
    const at = point => ({
      board: 'level_' + layer(point),
      position: {x: (point % 4 + 0.5) * BOARD.cell, y: (Math.floor(point % 16 / 4) + 0.5) * BOARD.cell},
    });
    BOARD.layers.forEach((level, i) =>
      label('level_' + i, t('line_level', {n: i + 1}), level.x, level.y - 27, 21, '#c5e2dc'));
    view.board.forEach((value, point) => {
      if (!value) return;
      if (winning.has(point)) scene.pieces.push({id: 'win_' + point, type: 'winner', ...at(point)});
      else if (point === latest) scene.pieces.push({id: 'last_' + point, type: 'latest', ...at(point)});
      scene.pieces.push({id: 'stone_' + point, type: STONES[value - 1], ...at(point), text: MARKS[value - 1]});
    });

    let move;
    if (active) {
      for (const action of view.actions) {
        const id = 'cell_' + action.b;
        scene.targets.push({id, ...at(action.b), color: '#e7ddbb',
          aria_label: t('line_level_position', {level: layer(action.b) + 1, n: action.b + 1}),
          hit_area: {x: 0, y: 0, width: BOARD.cell, height: BOARD.cell}});
        if (event?.type === 'tap' && event.id === id) move = action;
      }
    }
    return {scene, local_state: {ply, board: view.board, latest}, ...(move ? {make_move: move} : {})};
  },
};
