// The server supplies complete legal moves. The board only builds a choice
// among those moves and preserves their payloads, including promotion codes.
const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {mode, columns, rows, unit, reverseRanks, tables, height} = BOARD;
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const moves = active ? (view.options || view.legal || view.moves || []) : [];
    const pathFor = move => move.path || [move.from, move.to];
    const boardFor = move => move.board ?? 0;
    const boardMoves = moves.filter(move => Number.isInteger(pathFor(move)[0]));
    const same = (prefix, path) => prefix.every((point, i) => point === path[i]);
    const matching = (board, prefix) => boardMoves.filter(move => boardFor(move) === board && same(prefix, pathFor(move)));
    const local = {count: state.move_count, seat, board: 0, path: []};
    if (previous?.count === local.count && previous?.seat === seat && previous.path?.length &&
        matching(previous.board, previous.path).length) {
      local.board = previous.board;
      local.path = previous.path.slice();
    }

    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const targeted = /^(from|to)_(\d+)_(\d+)$/.exec(event);
    const promotion = /^choose_(\d+)$/.exec(event);
    let makeMove;
    if (targeted) {
      const board = Number(targeted[2]), point = Number(targeted[3]);
      if (targeted[1] === 'from' && matching(board, [point]).length) {
        local.path = local.board === board && local.path.length === 1 && local.path[0] === point ? [] : [point];
        local.board = board;
      } else if (targeted[1] === 'to' && board === local.board && local.path.length) {
        const path = [...local.path, point];
        const choices = matching(board, path);
        if (choices.length) {
          local.path = path;
          if (choices.length === 1 && pathFor(choices[0]).length === path.length) makeMove = choices[0];
        }
      }
    } else if (event === 'reset') {
      local.path = [];
    } else if (promotion && local.path.length > 1) {
      makeMove = matching(local.board, local.path)
        .filter(move => pathFor(move).length === local.path.length)[Number(promotion[1])];
    }

    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size = 20, color = '#eeeada') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, board, position, extra = {}) =>
      scene.pieces.push({id, type, board, position, ...extra});
    const control = (id, label) => scene.controls.push({id, label, kind: 'button'});
    const position = point => ({x: (point % columns + 0.5) * unit,
      y: ((reverseRanks ? rows - 1 - Math.floor(point / columns) : Math.floor(point / columns)) + 0.5) * unit});
    const coordinate = point => String.fromCharCode(97 + point % columns) +
      (reverseRanks ? Math.floor(point / columns) + 1 : rows - Math.floor(point / columns));
    const winner = view.winner ?? (view.winners?.length === 1 ? view.winners[0] : null);
    const winnerName = state.players?.[winner]?.name;
    const turn = state.turn_of_player_indices?.[0];
    const name = state.players?.[turn]?.name;
    label('title', text('title'), 22, 15, 30);
    if (state.status === 'over') {
      label('status', winnerName ? text('board_wins', {name: winnerName}) :
        text(view.draw || winner === -1 || view.winners?.length === 0 ? 'board_draw' : 'board_finished'), 22, 54);
    } else if (active || name) {
      label('status', active ? text('board_turn') : text('board_wait', {name}), 22, 54);
    }

    const sourceCells = tables.map((_, board) => new Set(boardMoves.filter(move => boardFor(move) === board)
      .map(move => pathFor(move)[0])));
    const routes = local.path.length ? matching(local.board, local.path) : [];
    const destinationCells = new Set(routes.map(move => pathFor(move)[local.path.length]).filter(Number.isInteger));
    const boards = view.boards || [view.board || []];
    for (const [boardIndex, table] of tables.entries()) {
      const board = `board_${boardIndex}`;
      const boardState = boards[boardIndex] || [];
      const selectedBoard = boardIndex === local.board;
      if (tables.length > 1) label(`table_${boardIndex}`, ['A', 'B'][boardIndex], table.x, table.y - 23, 17);
      for (let col = 0; col < columns; col++) {
        label(`file_${boardIndex}_${col}`, String.fromCharCode(97 + col),
          table.x + col * unit + unit / 2 - 4, table.y + rows * unit + 5, 14);
      }
      for (let row = 0; row < rows; row++) {
        label(`rank_${boardIndex}_${row}`, String(rows - row), table.x - (rows - row > 9 ? 19 : 13),
          table.y + row * unit + unit / 2 - 7, 14);
      }
      for (const [point, value] of boardState.entries()) {
        const pos = position(point);
        const destination = selectedBoard && destinationCells.has(point);
        const source = sourceCells[boardIndex].has(point) && local.path.length < 2;
        if (selectedBoard && local.path.includes(point)) piece(`selected_${boardIndex}_${point}`, 'selected', board, pos);
        if (destination) piece(`hint_${boardIndex}_${point}`, 'hint', board, pos);
        if (value === '#') {
          piece(`void_${point}`, 'void', board, pos);
        } else if (value && value !== '.') {
          if (mode === 'draughts') {
            piece(`man_${point}`, value > 2 ? 'dark_man' : 'light_man', board, pos,
              value % 2 === 0 ? {text: '◆'} : {});
          } else {
            const token = mode === 'numeric' ? '.PNBRQKCA'[Math.abs(value)] : value.toUpperCase();
            const white = mode === 'numeric' ? value > 0 : value === token;
            const color = white ? 'white' : 'black';
            const standard = '.PNBRQK'.indexOf(token);
            piece(`man_${boardIndex}_${point}`, standard > 0 ? 'chess_piece' : `${color}_fairy`, board, pos,
              standard > 0 ? {asset: `${color}_${standard}`} : {text: token || '?'});
          }
        }
        if (!destination && !source) continue;
        scene.targets.push({id: `${destination ? 'to' : 'from'}_${boardIndex}_${point}`,
          board, position: pos, hit_area: {x: 0, y: 0, width: unit - 1, height: unit - 1},
          color: '#00000000', aria_label: text(destination ? 'chess_destination' : 'chess_origin',
            {square: (tables.length > 1 ? ['A ', 'B '][boardIndex] : '') + coordinate(point)})});
      }
    }

    const table = tables[local.board];
    if (local.path.length > 1) {
      scene.paths.push({id: 'route', color: '#ffda7c', width: 5, points: local.path.map(point => {
        const pos = position(point);
        return {x: table.x + pos.x, y: table.y + pos.y};
      })});
      const complete = routes.filter(move => pathFor(move).length === local.path.length);
      for (const [i, move] of complete.entries()) {
        const code = move.promo || (move.promote ? '.PNBRQKCA'[move.promote] : '');
        control(`choose_${i}`, code ? text('chess_promote', {piece: code}) : text('chess_play'));
      }
      if (destinationCells.size) label('continue', text('chess_continue'), 22, height - 29, 18);
    }
    if (local.path.length) control('reset', text('chess_reset'));
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
