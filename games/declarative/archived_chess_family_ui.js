// The server supplies complete legal moves. The board only builds a choice
// among those moves and preserves their payloads, including promotion codes.
const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {mode, columns, rows, unit, reverseRanks, tables, height, geometry} = BOARD;
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const moves = active ? (view.options || view.legal || view.moves || []) : [];
    const pathFor = move => move.path || (mode === 'amazons' ?
      [move.from, move.to, move.arrow] : [move.from, move.to]);
    const boardFor = move => move.board ?? 0;
    const boardMoves = moves.filter(move => Number.isInteger(pathFor(move)[0]));
    const same = (prefix, path) => prefix.every((point, i) => point === path[i]);
    const matching = (board, prefix) => boardMoves.filter(move => boardFor(move) === board && same(prefix, pathFor(move)));
    const current = previous?.count === state.move_count && previous?.seat === seat;
    const local = {count: state.move_count, seat, board: 0, path: [],
      ...(BOARD.drawControls ? {offer: current && previous?.offer === true, resign: current && previous?.resign === true} : {})};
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
    } else if (BOARD.drawControls && event === 'offer_draw') {
      local.offer = !local.offer;
    } else if (BOARD.drawControls && event === 'confirm_resign') {
      local.resign = !local.resign;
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
    const position = point => {
      if (geometry === 'ring') {
        const angle = -Math.PI / 2 + Math.PI / 8 * Math.floor(point / 4);
        const radius = 93 + 45 * (point % 4);
        return {x: 276 + radius * Math.cos(angle), y: 276 + radius * Math.sin(angle)};
      }
      const row = Math.floor(point / columns);
      if (geometry === 'hex') {
        return {x: (0.5 + point % columns + (row - (rows - 1) / 2) / 2) * unit,
          y: (1 + (rows - 1 - row) * 0.85) * unit};
      }
      return {x: (point % columns + 0.5) * unit,
        y: ((reverseRanks ? rows - 1 - row : row) + 0.5) * unit};
    };
    const coordinate = point => geometry === 'ring' ? `${String.fromCharCode(97 + Math.floor(point / 4))}${1 + point % 4}` :
      String.fromCharCode(97 + point % columns) +
        (reverseRanks ? Math.floor(point / columns) + 1 : rows - Math.floor(point / columns));
    const numericSymbols = BOARD.reserves ? '.PNBRQKEH' : '.PNBRQKCAM';
    const canDeploy = view.reserves?.[seat];
    const reserveName = gate => text(gate === 7 ? 'chess_elephant' : 'chess_hawk');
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

    if (BOARD.reserves && canDeploy) {
      const names = [7, 8].filter(gate => canDeploy & (1 << (gate - 7))).map(reserveName);
      label('reserves', text('chess_reserves', {pieces: names.join(' · ')}), 22, height - 40, 17);
    }
    const sourceCells = tables.map((_, board) => new Set(boardMoves.filter(move => boardFor(move) === board)
      .map(move => pathFor(move)[0])));
    const routes = local.path.length ? matching(local.board, local.path) : [];
    const destinationCells = new Set(routes.map(move => pathFor(move)[local.path.length]).filter(Number.isInteger));
    const boards = view.boards || [view.board || []];
    for (const [boardIndex, table] of tables.entries()) {
      const board = `board_${boardIndex}`;
      const rawBoard = boards[boardIndex] || [];
      const boardState = typeof rawBoard === 'string' ? rawBoard.split('') : rawBoard;
      const selectedBoard = boardIndex === local.board;
      if (tables.length > 1) label(`table_${boardIndex}`, ['A', 'B'][boardIndex], table.x, table.y - 23, 17);
      for (let col = 0; !geometry && col < columns; col++) {
        label(`file_${boardIndex}_${col}`, String.fromCharCode(97 + col),
          table.x + col * unit + unit / 2 - 4, table.y + rows * unit + 5, 14);
      }
      for (let row = 0; !geometry && row < rows; row++) {
        label(`rank_${boardIndex}_${row}`, String(rows - row), table.x - (rows - row > 9 ? 19 : 13),
          table.y + row * unit + unit / 2 - 7, 14);
      }
      if (mode === 'lattice') {
        const line = (from, to) => {
          const points = [from, to].map(index => {
            const pos = position(index);
            return {x: table.x + pos.x, y: table.y + pos.y};
          });
          scene.paths.push({id: `lattice_${from}_${to}`, color: '#705342', width: 2, points});
        };
        for (let i = 0; i < rows; i++) {
          line(i * columns, i * columns + columns - 1);
          line(i, (rows - 1) * columns + i);
        }
        for (let r = 0; r < rows - 1; r++) {
          for (let c = 0; c < columns - 1; c++) {
            const from = r * columns + c;
            line(from, from + columns + 1);
            line(from + 1, from + columns);
          }
        }
      }
      for (const [point, original] of boardState.entries()) {
        const aiming = mode === 'amazons' && local.path.length === 2;
        const value = mode === 'phalanx' ? original + 1 : aiming && point === local.path[0] ? 0 :
          aiming && point === local.path[1] ? boardState[local.path[0]] : original;
        if (geometry && value === '#') continue;
        const pos = position(point);
        if (geometry) {
          const tone = geometry === 'hex' ? (point % columns + 2 * Math.floor(point / columns)) % 3 :
            (point + Math.floor(point / 4)) % 2;
          piece(`surface_${point}`, 'surface_' + tone, board, pos);
        }
        if (mode === 'terrace') {
          const row = Math.floor(point / columns), col = point % columns;
          const level = 7 - Math.min(Math.max(col, 7 - row), Math.max(7 - col, row));
          piece(`terrace_${point}`, 'terrace_' + level, board, pos);
          label(`level_${point}`, String(level), table.x + pos.x - unit * .42,
            table.y + pos.y - unit * .43, 13, '#243038');
        }
        const destination = selectedBoard && destinationCells.has(point);
        const source = sourceCells[boardIndex].has(point) && local.path.length < 2;
        if (selectedBoard && local.path.includes(point)) piece(`selected_${boardIndex}_${point}`, 'selected', board, pos);
        if (destination) piece(`hint_${boardIndex}_${point}`, 'hint', board, pos);
        if (value === '#') {
          piece(`void_${point}`, 'void', board, pos);
        } else if (value && value !== '.' && value !== '_') {
          if (mode === 'tower') {
            piece(`man_${point}`, value[0].toLowerCase() === 'a' ? 'light_man' : 'dark_man', board, pos,
              {text: (value[0] === value[0].toUpperCase() ? '◆' : '') + (value.length > 1 ? value.length : '')});
          } else if (mode === 'runners' || mode === 'phalanx') {
            piece(`man_${point}`, value === 1 ? 'light_man' : 'dark_man', board, pos);
          } else if (mode === 'amazons') {
            if (value === 3) piece(`block_${point}`, 'arrow_block', board, pos, {text: '×'});
            else piece(`queen_${aiming && point === local.path[1] ? local.path[0] : point}`,
              'chess_piece', board, pos, {asset: value === 1 ? 'white_5' : 'black_5'});
          } else if (mode === 'terrace') {
            const royal = value % 10 === 5;
            piece(`man_${point}`, (value < 20 ? 'ivory_' : 'slate_') + (royal ? 1 : value % 10),
              board, pos, royal ? {text: 'T'} : {});
          } else if (mode === 'draughts' || mode === 'lattice') {
            piece(`man_${point}`, value > 2 ? 'dark_man' : 'light_man', board, pos,
              value % 2 === 0 ? {text: '◆'} : {});
          } else {
            const token = mode === 'numeric' ? numericSymbols[Math.abs(value)] : value.toUpperCase();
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
          color: '#00000000', aria_label: text(destination ? (aiming ? 'arrow_target' : 'chess_destination') : 'chess_origin',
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
        const code = move.promo || (typeof move.promote === 'string' ? move.promote :
          move.promote ? '.PNBRQKCA'[move.promote] : '');
        const choice = move.gate ? text('chess_gate', {piece: reserveName(move.gate)}) :
          code ? text('chess_promote', {piece: code}) :
            mode === 'phalanx' ? text('phalanx_size', {count: move.count}) : text('chess_play');
        control(`choose_${i}`, choice);
      }
      if (destinationCells.size) label('continue', text(mode === 'amazons' ? 'arrow_prompt' : 'chess_continue'), 22, height - 29, 18);
    }
    if (local.path.length) control('reset', text('chess_reset'));
    if (active && BOARD.drawControls) {
      const drawActions = [];
      const variant = BOARD.drawControls;
      const type = (type, action) => variant === 'three' ? {action} : {type};
      const described = move => `${coordinate(move.from)} → ${coordinate(move.to)}`;
      if (variant === 'three') {
        for (const claim of view.claims) {
          const key = 'claim_' + (claim.move ? 'intended_' : 'current_') + claim.claim;
          drawActions.push([text(key, {move: claim.move ? described(claim.move) : ''}), claim]);
        }
      } else {
        if (view.claim_now) drawActions.push([text('claim'), {type: 'claim'}]);
        for (const entry of view.claim_moves) {
          const move = variant === 'embassy' ? view.moves[entry] : entry;
          if (!move) continue;
          const args = {from: coordinate(move.from), to: coordinate(move.to), promo: move.promo || move.promote || ''};
          const intent = variant === 'embassy' ? {from: move.from, to: move.to, promote: move.promote} : move;
          drawActions.push([text('claim_after', args), {type: 'claim', ...intent}]);
        }
      }
      const plies = view.ply ?? 300 - view.plies_left;
      if ((view.offer ?? view.draw_offer) === 1 - seat && plies >= 2) {
        drawActions.push([text(variant === 'three' ? 'accept_draw' : 'accept'), type('accept', 'accept_draw')]);
      }
      if (local.resign) {
        drawActions.push([text('chess_resign_confirm'), type('resign', 'resign')]);
        control('confirm_resign', text('chess_reset'));
      } else control('confirm_resign', text('resign'));
      control('offer_draw', (local.offer ? '✓ ' : '') + text(variant === 'los' ? 'offer' : 'offer_draw'));
      drawActions.forEach(([label, move], index) => {
        const id = 'draw_action_' + index;
        control(id, label);
        if (event === id) makeMove = move;
      });
      if (makeMove?.from !== undefined && !makeMove.type && !makeMove.action && local.offer) {
        makeMove = variant === 'embassy' ? {...makeMove, offer: true} : {...makeMove, offer_draw: true};
      }
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
