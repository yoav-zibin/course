const SIDES = [
  {type: 'toad', name: 'toads', arrow: '→', color: '#eec18c'},
  {type: 'frog', name: 'frogs', arrow: '←', color: '#bce08a'},
];
const pointAt = cell => ({x: 35 + 46 * cell, y: 119});
const targetId = cell => `land_${cell}`;
const moveKind = move => Math.abs(move.a - move.b) === 2 ? 'hop' : 'step';

function latestMove(board, before) {
  if (before?.length !== board.length) return null;
  const changed = board.map((value, cell) => value !== before[cell] ? cell : -1)
    .filter(cell => cell >= 0);
  if (changed.length !== 2) return null;
  const a = changed.find(cell => board[cell] === 0);
  const b = changed.find(cell => before[cell] === 0);
  return a !== undefined && b !== undefined && before[a] === board[b] ? {a, b} : null;
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(seat) && seat === turn;
    const actions = active ? view.actions || [] : [];
    const bySource = new Map(actions.map(move => [move.a, move]));
    const byDestination = new Map(actions.map(move => [move.b, move]));

    // Same-side pieces never pass one another, so their left-to-right order
    // gives each piece an identity that survives both steps and hops.
    const seen = [0, 0];
    const ids = board.map(mark => mark ? `${SIDES[mark - 1].type}_${seen[mark - 1]++}` : null);
    const sameFrame = previous?.move_count === state.move_count &&
      board.every((mark, cell) => previous.board?.[cell] === mark);
    let selected = sameFrame && previous.seat === seat && bySource.has(previous.selected)
      ? previous.selected : null;
    const earlier = state.presentation_history?.find(frame => frame.move_count === state.move_count - 1);
    const before = earlier?.view?.board ??
      (previous?.move_count === state.move_count - 1 ? previous.board : null);
    const last = sameFrame ? previous.last ?? latestMove(board, before) : latestMove(board, before);

    const event = message.event;
    let move;
    if (active && event?.type === 'tap') {
      const source = ids.indexOf(event.id);
      if (bySource.has(source)) selected = selected === source ? null : source;
      else {
        const option = bySource.get(selected);
        if (option && event.id === targetId(option.b)) move = option;
      }
    } else if (active && event?.type === 'drop') {
      const option = bySource.get(ids.indexOf(event.piece_id || event.id));
      if (option && event.target_id === targetId(option.b)) move = option;
      selected = null;
    }

    const strings = {...WORDS, ...state.strings};
    const t = (key, parts = {}) => strings[key].replace(/\{(\w+)\}/g, (token, word) => parts[word] ?? token);
    const name = index => {
      const chars = Array.from(state.players?.[index]?.name || t(SIDES[index].name));
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : chars.join('');
    };
    const scene = {pieces: [], targets: [], labels: []};
    const label = (id, value, x, y, size, color = '#f8f2e8') =>
      scene.labels.push({id, text: value, x, y, font_size: size, color});
    const piece = (id, type, position) => ({id, type, board: 'board', position, actions: []});

    SIDES.forEach((side, index) =>
      label(side.name, `${t(side.name)} ${side.arrow}`, 15 + 184 * index, 10, 17, side.color));
    let status = t('title');
    let hint;
    let tone;
    const option = bySource.get(selected);
    const winner = SIDES[view.winner];
    if (state.status === 'over') {
      status = winner ? t('board_wins', {name: name(view.winner)}) : t('board_finished');
      tone = winner?.color;
      if (winner) hint = t('blocked', {side: t(SIDES[1 - view.winner].name)});
    } else if (state.replay) {
      status = t('history');
    } else if (SIDES[turn]) {
      const side = SIDES[turn];
      status = `${side.arrow}  ${t(active ? 'board_turn' : 'board_wait', {name: name(turn)})}`;
      tone = side.color;
      if (active) hint = option ? t(moveKind(option), {n: option.b + 1}) : t('select_hint');
    }
    label('status', status, 15, 35, 21, tone);
    if (hint) label('hint', hint, 15, 65, 17);

    board.forEach((mark, cell) => {
      const position = pointAt(cell);
      const action = bySource.get(cell);
      const landing = byDestination.get(cell);
      scene.pieces.push(piece(`cell_${cell}`, 'cell', position));
      if (last?.a === cell || last?.b === cell) {
        scene.pieces.push(piece(`last_${cell}`, 'recent', position));
      }
      if (action) {
        scene.pieces.push(piece(`ring_${cell}`, selected === cell ? 'selected' : 'source', position));
      }
      if (mark) {
        const side = SIDES[mark - 1];
        scene.pieces.push({
          ...piece(ids[cell], side.type, position), text: side.arrow,
          aria_label: t(action ? 'select_piece' : 'piece_at', {side: t(side.name), n: cell + 1}),
          ...(action ? {actions: ['tap', 'move'], move_targets: [targetId(action.b)]} : {}),
        });
      }
      if (option?.b === cell) scene.pieces.push(piece(`marker_${cell}`, 'landing', position));
      if (landing) scene.targets.push({
        id: targetId(cell), board: 'board', position, color: '#00000000',
        hit_area: {x: -22, y: -22, width: 44, height: 44},
        aria_label: t(moveKind(landing), {n: cell + 1}),
      });
      label(`number_${cell}`, String(cell + 1), position.x - 4, 143, 14, '#dbe8df');
    });
    if (last) {
      label('last_move', t('last_move', {from: last.a + 1, to: last.b + 1}), 15, 170, 17, '#ddd1f7');
    }

    return {
      scene,
      local_state: {move_count: state.move_count, seat, selected, board, last},
      ...(move ? {make_move: move} : {}),
    };
  },
};
