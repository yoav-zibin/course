// Shared board interactions for the archived abstract games.
function boardActions(view, active) {
  const {kind} = BOARD;
  if (!active) return [];
  if (kind === 'tic_tac_toe_4x4') {
    return (view.board || []).flatMap((mark, cell) => mark === '' ? [{point: cell, move: {cell}}] : []);
  }
  if (kind === 'snort') return (view.legal || []).map(cell => ({point: cell, move: {cell}}));
  if (kind === 'cram') {
    return (view.actions || []).flatMap(move => [
      {from: move.a, point: move.b, move}, {from: move.b, point: move.a, move}
    ]);
  }
  if (kind === 'hexapawn' || kind === 'toads_and_frogs') {
    return (view.actions || []).map(move => ({from: move.a, point: move.b, move}));
  }
  if (kind === 'achi') {
    return (view.options || []).map(move => ({from: move.from, point: move.place ?? move.to, move}));
  }
  if (kind === 'wythoff') {
    return (view.options || []).map(move => {
      const a = view.a - (move.pile !== 1 ? move.take : 0);
      const b = view.b - (move.pile !== 0 ? move.take : 0);
      return {point: a + BOARD.columns * b, move};
    });
  }
  return (view.options || []).map(move => ({point: move.cell, move}));
}

function marker(view, index) {
  const value = (view.board || view.cells || [])[index];
  switch (BOARD.kind) {
    case 'tic_tac_toe_4x4': return value === 'X' ? ['first', '×'] : value === 'O' ? ['second', '○'] : ['empty', ''];
    case 'snort': return value === 0 ? ['first', '●'] : value === 1 ? ['second', '▲'] : ['empty', ''];
    case 'achi': return value === 1 ? ['first', '●'] : value === 2 ? ['second', '◆'] : ['socket', ''];
    case 'hexapawn': return value === 1 ? ['first', '♟'] : value === 2 ? ['second', '♟'] : ['empty', ''];
    case 'toads_and_frogs': return value === 1 ? ['first', '›'] : value === 2 ? ['second', '‹'] : ['empty', ''];
    case 'cram': return value === 1 ? ['first', '●'] : value === 2 ? ['second', '◆'] : ['empty', ''];
    case 'treblecross': return value === 1 ? ['first', '×'] : ['empty', ''];
    case 'chomp': return index === 0 ? ['poison', '×'] : value === 1 ? ['first', '▪'] : ['recess', ''];
    case 'wythoff': {
      const {columns} = BOARD;
      if (index === view.a + columns * view.b) return ['first', '◆'];
      return index === 0 ? ['second', '○'] : ['socket', ''];
    }
  }
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {kind, columns, rows, unit, left, top, height} = BOARD;
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(seat);
    const actions = boardActions(view, active);
    const sources = new Set(actions.flatMap(action => action.from === undefined ? [] : [action.from]));
    const position = point => {
      const column = point % columns, row = Math.floor(point / columns);
      const foldedColumn = kind === 'treblecross' && row % 2 ? columns - 1 - column : column;
      const visualRow = kind === 'wythoff' ? rows - 1 - row : row;
      return {x: left + unit * foldedColumn, y: top + unit * visualRow};
    };
    const strings = {...WORDS, ...state.strings};
    const translate = (key, parts = {}) => strings[key].replace(/\{(\w+)\}/g, (token, word) => parts[word] ?? token);
    const scene = {pieces: [], targets: [], labels: [], paths: []};
    const local = {move_count: state.move_count, seat, source: null};
    if (previous?.move_count === local.move_count && previous?.seat === seat &&
        sources.has(previous.source)) local.source = previous.source;

    let move;
    const offered = point => actions.find(action => action.point === point &&
      (action.from === undefined || action.from === local.source));
    if (active && message.event?.type === 'tap') {
      const clicked = /^(point|select)_(\d+)$/.exec(message.event.id);
      if (clicked) {
        const point = Number(clicked[2]);
        if (clicked[1] === 'point') {
          move = offered(point)?.move;
        } else if (sources.has(point) && !offered(point)) {
          local.source = local.source === point ? null : point;
        }
      }
    }

    const winner = kind === 'tic_tac_toe_4x4'
      ? ['X', 'O'].indexOf(view.winner) : view.winner;
    const winnerName = state.players?.[winner]?.name;
    const turn = state.turn_of_player_indices?.[0];
    const turnName = state.players?.[turn]?.name;
    const status = state.status === 'over'
      ? (winnerName ? translate('board_wins', {name: winnerName}) : translate(view.draw || (kind === 'tic_tac_toe_4x4' && view.moves === 16) ? 'board_draw' : 'board_finished'))
      : active ? translate('board_turn')
      : turnName ? translate('board_wait', {name: turnName}) : '';
    const label = (id, text, x, y, font_size, color = '#f8f2e8') => {
      if (text) scene.labels.push({id, text, x, y, font_size, color});
    };
    label('title', translate('title'), 24, 17, 30);
    label('status', status, 25, 56, 20, '#dbebdc');

    const link = (a, b, id, color = BOARD.line, lineWidth = 3) => {
      scene.paths.push({id, points: [position(a), position(b)], color, width: lineWidth});
    };
    if (kind === 'achi') {
      for (const [a, b] of [[0,2],[3,5],[6,8],[0,6],[1,7],[2,8],[0,8],[2,6]]) {
        link(a, b, `line_${a}_${b}`);
      }
    }
    if (kind === 'treblecross') {
      for (let i = 1; i < columns * rows; i++) link(i - 1, i, `strip_${i}`);
    }
    if (kind === 'wythoff') {
      for (let col = 0; col < columns; col++) link(col, col + columns * (rows - 1), `column_${col}`, BOARD.line, 1);
      for (let row = 0; row < rows; row++) link(row * columns, row * columns + columns - 1, `row_${row}`, BOARD.line, 1);
    }

    for (let point = 0; point < columns * rows; point++) {
      const [type, text] = marker(view, point);
      const destination = offered(point);
      const source = sources.has(point);
      const selected = point === local.source;
      const pos = position(point);
      if (destination || source || selected) {
        scene.pieces.push({id: `halo_${point}`, type: selected ? 'selected' : 'legal', board: 'board', position: pos});
      }
      scene.pieces.push({id: `mark_${point}`, type, board: 'board', position: pos, text});
      if (kind === 'treblecross') {
        label(`number_${point}`, String(point + 1), pos.x - (point < 9 ? 4 : 8), pos.y + unit / 2, 14);
      }
      if (!destination && !source) continue;
      const tip = kind === 'wythoff'
        ? translate(['take_a', 'take_b', 'take_both'][destination.move.pile], {n: destination.move.take})
        : translate(destination ? 'board_position' : 'board_select', {n: point + 1});
      scene.targets.push({
        id: `${destination ? 'point' : 'select'}_${point}`, board: 'board', position: pos,
        hit_area: {x: 0, y: 0, width: unit - 2, height: unit - 2}, aria_label: tip,
        color: '#00000000'
      });
    }
    if (kind === 'wythoff') {
      for (let col = 0; col < columns; col++) {
        label(`axis_a_${col}`, String(col), position(col).x - 4, position(col).y + 20, 14);
      }
      for (let row = 0; row < rows; row++) {
        const point = position(row * columns);
        label(`axis_b_${row}`, String(row), point.x - 32, point.y - 8, 14);
      }
      label('counts', `A  ${view.a ?? '–'}     B  ${view.b ?? '–'}`, 25, height - 35, 22);
    } else if (kind === 'chomp') {
      label('poison', translate('board_poison'), 25, height - 32, 18, '#ffdac8');
    }
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  }
};
