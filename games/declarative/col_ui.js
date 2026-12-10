const SIZE = 5;
const CELL = 64;
const MARKS = ['●', '◆'];
const SIDES = ['blue', 'orange'];

function lastPlacement(board, prior) {
  if (prior?.length !== board.length) return null;
  const changed = board.flatMap((value, cell) => value === prior[cell] ? [] : [cell]);
  const [cell] = changed;
  return changed.length === 1 && prior[cell] === 0 && board[cell] ? cell : null;
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state;
    const board = view.board;
    const words = {...WORDS, ...state.strings};
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g,
      (placeholder, name) => args[name] ?? placeholder);
    const square = cell => 'ABCDE'[cell % SIZE] + (Math.floor(cell / SIZE) + 1);
    const scene = {pieces: [], targets: [], labels: []};
    const label = (id, text, x, y, font_size, color = '#edf8f7') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, fields = {}) =>
      scene.pieces.push({id, type, board: 'board', position, actions: [], ...fields});

    const winner = view.winner;
    const over = state.status === 'over' || winner != null;
    const turn = state.turn_of_player_indices?.[0] ?? view.turn;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.turn_of_player_indices?.includes(state.acting_for_player_index);
    const moves = new Map(active ? (view.actions || []).map(move => [move.b, move]) : []);
    const seat = over ? winner : turn;
    const side = SIDES[seat];
    const fullName = state.players?.find(player => player.player_index === seat)?.name;
    const characters = Array.from(fullName || (side ? t(side) : ''));
    const name = characters.length > 18 ? characters.slice(0, 17).join('') + '…' : characters.join('');
    const status = over ? side ? 'board_wins' : 'board_finished'
      : state.replay ? 'history' : active ? 'board_turn' : side ? 'board_wait' : 'title';
    if (side) {
      piece('turn_mark', side, {x: 31, y: 28}, {text: MARKS[seat], scale: 0.63, aria_label: t(side)});
    }
    label('status', t(status, {name}), side ? 53 : 17, 15, 23);
    if (over && side) {
      label('hint', t('no_moves', {color: t(SIDES[1 - winner])}), 17, 52, 18);
    } else if (active) {
      label('hint', t('place_hint'), 17, 52, 18);
    }

    const historical = state.presentation_history?.find(entry => entry.view?.ply === view.ply - 1);
    const prior = historical?.view.board ?? (previous?.ply === view.ply - 1 ? previous.board : null);
    const sameBoard = previous?.ply === view.ply && board.every((value, cell) => value === previous.board[cell]);
    const latest = prior ? lastPlacement(board, prior) : sameBoard ? previous.latest : null;

    for (let index = 0; index < SIZE; index++) {
      label('column_' + index, 'ABCDE'[index], 54 + CELL * index, 80, 15);
      label('row_' + index, String(index + 1), 11, 120 + CELL * index, 15);
    }
    for (const [cell, value] of board.entries()) {
      const position = {x: 60 + CELL * (cell % SIZE), y: 130 + CELL * Math.floor(cell / SIZE)};
      const playable = moves.has(cell);
      const blocked = active && !value && !playable;
      const coordinate = square(cell);
      piece('tile_' + cell, cell === latest ? 'recent' : playable ? 'legal' : 'empty', position,
        playable ? {text: '•'} : blocked ? {text: '×', aria_label: t('blocked_at', {square: coordinate})} : {});
      if (value) {
        const owner = value - 1;
        piece('paint_' + cell, SIDES[owner], position, {
          text: MARKS[owner], aria_label: t('painted_at', {color: t(SIDES[owner]), square: coordinate}),
        });
      }
      if (playable) {
        scene.targets.push({id: 'to_' + cell, board: 'board', position, color: '#00000000',
          hit_area: {x: -CELL / 2, y: -CELL / 2, width: CELL, height: CELL},
          aria_label: t('paint_at', {square: coordinate})});
      }
    }
    if (active) label('edge_rule', t('edge_rule'), 17, 431, 17, '#c4dbdf');
    if (latest != null) label('last', t('last_at', {square: square(latest)}), 17, 455, 17, '#c4dbdf');

    const tap = message.event?.type === 'tap' && /^to_(\d+)$/.exec(message.event.id);
    const move = tap && moves.get(Number(tap[1]));
    return {scene, local_state: {board, ply: view.ply, latest}, ...(move ? {make_move: move} : {})};
  },
};
