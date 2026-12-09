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
    const threeCheck = BOARD.drawControls === 'three';
    const canOffer = !threeCheck || view.plies_left < 300;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const moves = active ? (view.options || view.legal || view.moves || []) : [];
    const pathFor = move => move.path || (BOARD.rotations && move.rotate !== undefined ? [move.rotate] :
      mode === 'amazons' ? [move.from, move.to, move.arrow] :
      mode === 'yote' && move.remove !== undefined ? [move.from, move.to, move.remove] : [move.from, move.to]);
    const boardFor = move => move.board ?? 0;
    const boardMoves = moves.filter(move => Number.isInteger(pathFor(move)[0]));
    const same = (prefix, path) => prefix.every((point, i) => point === path[i]);
    const matching = (board, prefix) => boardMoves.filter(move => boardFor(move) === board && same(prefix, pathFor(move)));
    const current = previous?.count === state.move_count && previous?.seat === seat;
    const placementPoint = move => move.place ?? move.enter;
    const placements = moves.filter(move => placementPoint(move) !== undefined);
    const canEnterQueen = mode === 'agon' && placements.some(move => move.queen);
    const canEnterGuard = mode === 'agon' && placements.some(move => !move.queen);
    const local = {count: state.move_count, seat, board: 0, path: [],
      ...(BOARD.placement ? {placing: placements.length > 0 && (!boardMoves.length || current && previous?.placing)} : {}),
      ...(mode === 'agon' ? {queen: canEnterQueen && (!canEnterGuard || current && previous?.queen === true)} : {}),
      ...(BOARD.drawControls ? {offer: current && previous?.offer === true, resign: current && previous?.resign === true} : {})};
    if (previous?.count === local.count && previous?.seat === seat && previous.path?.length &&
        matching(previous.board, previous.path).length) {
      local.board = previous.board;
      local.path = previous.path.slice();
    }

    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const targeted = /^(from|to)_(\d+)_(\d+)$/.exec(event);
    const place = /^(?:place|enter)_(\d+)$/.exec(event);
    const promotion = /^choose_(\d+)$/.exec(event);
    let makeMove;
    if (BOARD.placement && event === 'choose_placement' && placements.length) {
      local.path = [];
      local.placing = !local.placing;
    } else if (mode === 'agon' && ['enter_guard', 'enter_queen'].includes(event)) {
      local.queen = event === 'enter_queen';
    } else if (place && local.placing) {
      makeMove = placements.find(move => placementPoint(move) === Number(place[1]) && move.queen === local.queen);
    } else if (targeted) {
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
    } else if (BOARD.drawControls && canOffer && event === 'offer_draw') {
      local.offer = !local.offer;
    } else if (BOARD.drawControls && event === 'confirm_resign') {
      local.resign = !local.resign;
    } else if (promotion && local.path.length >= (BOARD.rotations ? 1 : 2)) {
      makeMove = matching(local.board, local.path)
        .filter(move => pathFor(move).length === local.path.length)[Number(promotion[1])];
    }

    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size = 20, color = '#eeeada') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, board, position, extra = {}) =>
      scene.pieces.push({id, type, board, position, ...(threeCheck ? {actions: []} : {}), ...extra});
    const control = (id, label) => scene.controls.push({id, label, kind: 'button'});
    const position = point => {
      if (BOARD.centers) return BOARD.centers[point];
      if (geometry === 'ring') {
        const angle = -Math.PI / 2 + Math.PI / 8 * Math.floor(point / 4);
        const radius = 93 + 45 * (point % 4);
        return {x: 276 + radius * Math.cos(angle), y: 276 + radius * Math.sin(angle)};
      }
      const [row, col] = BOARD.locations?.[point] || [Math.floor(point / columns), point % columns];
      if (geometry === 'hex') {
        return {x: (0.5 + point % columns + (row - (rows - 1) / 2) / 2) * unit,
          y: (1 + (rows - 1 - row) * 0.85) * unit};
      }
      return {x: (col + 0.5) * unit,
        y: ((reverseRanks ? rows - 1 - row : row) + 0.5) * unit};
    };
    const coordinate = point => {
      if (BOARD.centers) return String(point + 1);
      if (geometry === 'ring') return `${String.fromCharCode(97 + Math.floor(point / 4))}${1 + point % 4}`;
      const [row, col] = BOARD.locations?.[point] || [Math.floor(point / columns), point % columns];
      return String.fromCharCode(97 + col) + (reverseRanks ? row + 1 : rows - row);
    };
    const numericSymbols = BOARD.reserves ? '.PNBRQKEH' : '.PNBRQKCAM';
    const canDeploy = view.reserves?.[seat];
    const reserveName = gate => text(gate === 7 ? 'chess_elephant' : 'chess_hawk');
    const winner = view.winner ?? (view.winners?.length === 1 ? view.winners[0] : null);
    const winnerName = state.players?.[winner]?.name;
    const turn = state.turn_of_player_indices?.[0];
    const name = state.players?.[turn]?.name;
    if (threeCheck) {
      const finished = state.status === 'over' || view.over;
      const status = finished
        ? (winner === 0 ? 'white_wins' : winner === 1 ? 'black_wins' : view.draw ? 'board_draw' : 'board_finished')
        : (view.seat === 0 ? 'white_turn' : 'black_turn');
      const detail = finished ? (view.reason ? 'reason_' + view.reason : null)
        : view.in_check ? 'in_check'
          : active ? (local.path.length > 1 ? 'pick_promotion' : local.path.length ? 'pick_square' : 'pick_piece') : null;
      if (view.checks) label('checks', text('checks_label', {a: view.checks[0], b: view.checks[1]}), 25, 15, 26);
      label('status', text(status), 25, 51, 25);
      if (detail && strings[detail]) label('detail', text(detail), 25, 85, 19, '#ffe2a0');
      if (view.last_move) {
        label('last_move', text('move_label', {
          from: coordinate(view.last_move.from), to: coordinate(view.last_move.to),
          eq: view.last_move.promo ? '=' : '', promo: view.last_move.promo || '',
        }), 25, height - 27, 19);
      }
    } else {
      label('title', text('title'), 22, 15, 30);
    }
    if (!threeCheck && state.status === 'over') {
      label('status', winnerName ? text('board_wins', {name: winnerName}) :
        text(view.draw || winner === -1 || view.winners?.length === 0 ? 'board_draw' : 'board_finished'), 22, 54);
    } else if (!threeCheck && (active || name)) {
      const status = !active ? text('board_wait', {name}) : view.referee_refused ?
        text('referee_refused') : BOARD.referee && view.in_check ? text('referee_check') : text('board_turn');
      label('status', status, 22, 54);
    }

    if (BOARD.clock) {
      const colorKeys = ['clock_white','clock_black'];
      const times = [view.wMs,view.bMs];
      for (const [i,ms] of times.entries()) {
        const seconds = Math.max(0,Math.ceil(ms/1000));
        const clock = Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
        const x = 382+i*106;
        label('clock_name_'+i,text(colorKeys[i]),x,16,15,'#bfd7cf');
        label('clock_time_'+i,clock,x,40,27,i===turn?'#ffdc90':'#eeeada');
        if (i===turn && state.status==='ongoing' && !state.replay && view.stamp > 0) {
          scene.labels[scene.labels.length - 1].clock_deadline_ms = view.stamp+ms;
        }
      }
      if (active) {
        if (view.stamp > 0 && turn != null) {
          control('flag',text('clock_flag'));
          scene.controls[scene.controls.length - 1].clock_deadline_ms = view.stamp+times[turn];
          if (event==='flag') makeMove={timeout:true};
        }
        control('resign',text('clock_resign'));
        if (event==='resign') makeMove={resign:true};
      }
    }

    if (BOARD.reserves && canDeploy) {
      const names = [7, 8].filter(gate => canDeploy & (1 << (gate - 7))).map(reserveName);
      label('reserves', text('chess_reserves', {pieces: names.join(' · ')}), 22, height - 40, 17);
    }
    if (mode === 'khet' && view.last) {
      const shot = view.last;
      const points = shot.path.map(index => {
        const pos = position(index);
        return {x: tables[0].x + pos.x, y: tables[0].y + pos.y};
      });
      if (points.length > 1) {
        scene.paths.push({id: 'beam_glow', points, color: '#e8847082', width: 9},
          {id: 'beam_core', points, color: '#ffe2a0', width: 3});
      }
      const detail = shot.destroyed ? 'last_shot_destroyed' : shot.hit >= 0 ? 'last_shot_hit' : 'last_shot_missed';
      label('shot', text(detail, {point: shot.hit >= 0 ? coordinate(shot.hit).toUpperCase() : ''}),
        22, height - 39, 17, '#ecd3a4');
    }
    if (mode === 'kamisado' && active && view.required >= 0) {
      const color = ['brown','green','red','yellow','pink','purple','blue','orange'][view.required];
      label('dictated', text('dictated_hint', {colour: text('colour_' + color)}), 22, height - 37, 17);
    }
    if (mode === 'bagh_bandi') label('captured', text('goats_captured', {count: view.captured || 0}), 22, height - 37, 17);
    if (mode === 'bizingo') label('captured', text('captures', {
      light: view.captured?.[0] || 0, dark: view.captured?.[1] || 0,
    }), 22, height - 39, 17);
    if (mode === 'fox_and_geese') label('captured', text('score_fox', {name: state.players?.[0]?.name, count: view.captured || 0}),
      22, height - 37, 17);
    if (BOARD.placement) {
      const reserve = view.reserve || view.hand || [];
      reserve.forEach((count, i) => label('reserve_' + i, text('reserve_count', {name: state.players?.[i]?.name, count}),
        22 + 270 * i, height - 39, 17));
      if (mode === 'agon') {
        (view.off || []).forEach(([guards, queen], i) => {
          if (guards || queen) label('return_' + i, text('removed_agon', {name: state.players?.[i]?.name, guards, queen}),
            22 + 270 * i, height - 39, 16);
        });
        if (local.placing && canEnterGuard && canEnterQueen) {
          control(local.queen ? 'enter_guard' : 'enter_queen', text(local.queen ? 'enter_guard' : 'enter_queen'));
        }
      }
      if (active && placements.length && boardMoves.length) {
        control('choose_placement', text(local.placing ? 'chess_reset' : 'place_reserve'));
      }
    }
    const placeByCell = new Map(local.placing ? placements.filter(move => move.queen === local.queen)
      .map(move => [placementPoint(move), move]) : []);
    const sourceCells = tables.map((_, board) => new Set(boardMoves.filter(move => boardFor(move) === board)
      .map(move => pathFor(move)[0])));
    const routes = local.path.length ? matching(local.board, local.path) : [];
    const destinationCells = new Set(routes.map(move => pathFor(move)[local.path.length]).filter(Number.isInteger));
    const boards = view.boards || [view.board || []];
    for (const [boardIndex, table] of tables.entries()) {
      const board = `board_${boardIndex}`;
      const rawBoard = boards[boardIndex] || [];
      let boardState = typeof rawBoard === 'string' ? rawBoard.split('') : rawBoard;
      if (mode === 'gess' && rawBoard.length) {
        const field = boardState;
        boardState = Array.from({length: rows * columns}, (_, point) => {
          const row = Math.floor(point / columns), col = point % columns;
          return row === 0 || col === 0 || row === rows - 1 || col === columns - 1 ? '#' :
            Number(field[(row - 1) * (columns - 2) + col - 1]);
        });
      }
      if (mode === 'kamisado' && view.grid) {
        boardState = view.grid.map(() => null);
        view.towers?.forEach((towers, player) => towers.forEach((point, color) => {
          boardState[point] = {player, color};
        }));
      }
      if (mode === 'bagh_bandi' && view.goats) {
        boardState = view.goats.map((count, point) => view.tigers.includes(point) ? -1 : count);
      }
      const selectedBoard = boardIndex === local.board;
      if (tables.length > 1) label(`table_${boardIndex}`, ['A', 'B'][boardIndex], table.x, table.y - 23, 17);
      for (let col = 0; !geometry && !BOARD.centers && col < columns; col++) {
        label(`file_${boardIndex}_${col}`, String.fromCharCode(97 + col),
          table.x + col * unit + unit / 2 - 4, table.y + rows * unit + 5, 14);
      }
      for (let row = 0; !geometry && !BOARD.centers && row < rows; row++) {
        label(`rank_${boardIndex}_${row}`, String(rows - row), table.x - (rows - row > 9 ? 19 : 13),
          table.y + row * unit + unit / 2 - 7, 14);
      }
      if (BOARD.triangle_lines) {
        for (const [i, line] of BOARD.triangle_lines.entries()) scene.paths.push({
          id: 'triangle_' + i, color: '#b3a085', width: 1.4,
          points: line.map(({x, y}) => ({x: x + table.x, y: y + table.y})),
        });
      }
      if (BOARD.links) {
        for (const [i, [from, to]] of BOARD.links.entries()) {
          scene.paths.push({id: 'board_link_' + i, color: '#735e4c', width: 3, points: [from, to].map(point => {
            const pos = position(point);
            return {x: table.x + pos.x, y: table.y + pos.y};
          })});
        }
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
        const choosingCapture = mode === 'yote' && local.path.length === 2;
        const moving = aiming || choosingCapture;
        const jumped = choosingCapture ? (local.path[0] + local.path[1]) / 2 : -1;
        const value = (mode === 'phalanx' || mode === 'fox_and_geese') ? original + 1 :
          moving && (point === local.path[0] || point === jumped) ? 0 :
          moving && point === local.path[1] ? boardState[local.path[0]] : original;
        if (geometry && value === '#') continue;
        if (mode === 'agon') {
          const q = point % columns - 5, r = Math.floor(point / columns) - 5;
          if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) > 5) continue;
        }
        const pos = position(point);
        if (geometry) {
          const tone = geometry === 'hex' ? (point % columns + 2 * Math.floor(point / columns)) % 3 :
            (point + Math.floor(point / 4)) % 2;
          piece(`surface_${point}`, mode === 'agon' && point === 60 ? 'throne' : 'surface_' + tone, board, pos);
        }
        if (mode === 'khet') {
          const red = point % 10 === 0 || point === 8 || point === 78;
          const silver = point % 10 === 9 || point === 1 || point === 71;
          if (red || silver) piece(`edge_${point}`, red ? 'red_edge' : 'silver_edge', board, pos);
          if (view.last?.destroyed && view.last.hit === point) piece('beam_hit', 'hit', board, pos);
        }
        if (mode === 'kamisado') piece(`tile_${point}`, 'tower_tile_' + view.grid[point], board, pos);
        if (mode === 'focus') {
          const [r, c] = BOARD.locations[point];
          piece(`surface_${point}`, (r + c) % 2 ? 'focus_dark' : 'focus_light', board, pos);
        }
        if (mode === 'gess') {
          const center = local.path[0];
          const inFootprint = Math.abs(point % columns - center % columns) <= 1 &&
            Math.abs(Math.floor(point / columns) - Math.floor(center / columns)) <= 1;
          if (original === '#') piece(`margin_${point}`, 'margin', board, pos);
          if (inFootprint) piece(`footprint_${point}`, 'footprint', board, pos);
        }
        if (mode === 'terrace') {
          const row = Math.floor(point / columns), col = point % columns;
          const level = 7 - Math.min(Math.max(col, 7 - row), Math.max(7 - col, row));
          piece(`terrace_${point}`, 'terrace_' + level, board, pos);
          label(`level_${point}`, String(level), table.x + pos.x - unit * .42,
            table.y + pos.y - unit * .43, 13, '#243038');
        }
        const placeTarget = placeByCell.has(point);
        const destination = selectedBoard && destinationCells.has(point);
        const source = !local.placing && sourceCells[boardIndex].has(point) && local.path.length < 2;
        if (threeCheck) {
          if (point === view.last_move?.from || point === view.last_move?.to)
            piece(`recent_${point}`, 'recent_square', board, pos, {z: -2});
          if (view.in_check && value === (view.seat === 0 ? 'K' : 'k'))
            piece(`checked_${point}`, 'checked_square', board, pos, {z: -1});
          if (destination || source && !local.path.includes(point)) {
            const corner = {x: pos.x + unit * .30, y: pos.y - unit * .30};
            piece(`marker_outline_${point}`, 'target_outline', board, corner, {z: 2});
            piece(`marker_${point}`, destination ? 'target_dot' : 'source_dot', board, corner, {z: 3});
          }
        }
        if (selectedBoard && local.path.includes(point)) piece(`selected_${boardIndex}_${point}`, 'selected', board, pos);
        if ((!threeCheck && destination) || placeTarget) piece(`hint_${boardIndex}_${point}`, 'hint', board, pos);
        if (value === '#' && mode !== 'gess') {
          piece(`void_${point}`, 'void', board, pos);
        } else if (value && value !== '#' && value !== '.' && value !== '_') {
          if (mode === 'tower') {
            piece(`man_${point}`, value[0].toLowerCase() === 'a' ? 'light_man' : 'dark_man', board, pos,
              {text: (value[0] === value[0].toUpperCase() ? '◆' : '') + (value.length > 1 ? value.length : '')});
          } else if (mode === 'khet') {
            const facing = view.rot[point];
            const icon = ['','△','◈','⬟','♛','✦'][value % 10];
            piece(`carved_${point}`, value < 10 ? 'silver_piece' : 'red_piece', board, pos, {text: icon});
            const angle = facing * Math.PI / 2;
            piece(`facing_${point}`, 'facing', board,
              {x: pos.x + unit * .30 * Math.sin(angle), y: pos.y - unit * .30 * Math.cos(angle)},
              {text: ['↑','→','↓','←'][facing]});
          } else if (mode === 'kamisado') {
            piece(`tower_${point}`, value.player === 0 ? 'dark_man' : 'light_man', board, pos);
            piece(`tower_color_${point}`, 'tower_dot_' + value.color, board, pos, {text: String(value.color + 1)});
          } else if (mode === 'bagh_bandi') {
            piece(`man_${point}`, value < 0 ? 'dark_man' : 'light_man', board, pos,
              {text: value < 0 ? '◆' : value > 1 ? String(value) : ''});
          } else if (mode === 'fox_and_geese') {
            piece(`man_${point}`, value === 1 ? 'dark_man' : 'light_man', board, pos, {text: value === 1 ? '◆' : ''});
          } else if (mode === 'ploy') {
            piece(`oriented_${point}`, value.o === 0 ? 'ploy_green' : 'ploy_red', board, pos, {text: value.k});
            for (const base of BOARD.directions[value.k][value.v]) {
              const angle = (value.f + base) * Math.PI / 4;
              piece(`needle_${point}_${base}`, 'ploy_needle', board, {
                x: pos.x + unit * .29 * Math.sin(angle), y: pos.y - unit * .29 * Math.cos(angle),
              });
            }
          } else if (mode === 'focus') {
            const color = value[value.length - 1] === 'R' ? 'dark_man' : 'light_man';
            piece(`stack_${point}`, color, board, pos, {text: String(value.length)});
          } else if (['runners', 'phalanx', 'gess', 'yote'].includes(mode)) {
            piece(`man_${point}`, value === 1 ? 'light_man' : 'dark_man', board, pos);
          } else if (mode === 'amazons') {
            if (value === 3) piece(`block_${point}`, 'arrow_block', board, pos, {text: '×'});
            else piece(`queen_${aiming && point === local.path[1] ? local.path[0] : point}`,
              'chess_piece', board, pos, {asset: value === 1 ? 'white_5' : 'black_5'});
          } else if (mode === 'terrace') {
            const royal = value % 10 === 5;
            piece(`man_${point}`, (value < 20 ? 'ivory_' : 'slate_') + (royal ? 1 : value % 10),
              board, pos, royal ? {text: 'T'} : {});
          } else if (['draughts', 'lattice', 'agon', 'bizingo'].includes(mode)) {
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
        if (placeTarget) {
          scene.targets.push({id: (mode === 'agon' ? 'enter_' : 'place_') + point, board, position: pos, color: '#00000000',
            hit_area: {x: 0, y: 0, width: unit - 1, height: unit - 1},
            aria_label: text('place_at', {square: coordinate(point)})});
        }
        if (!destination && !source) continue;
        scene.targets.push({id: `${destination ? 'to' : 'from'}_${boardIndex}_${point}`,
          board, position: pos, hit_area: {x: -(BOARD.hit || unit-1)/2, y: -(BOARD.hit || unit-1)/2,
            width: BOARD.hit || unit-1, height: BOARD.hit || unit-1},
          color: '#00000000', aria_label: text(destination ? (aiming ? 'arrow_target' : choosingCapture ? 'remove_at' : 'chess_destination') : 'chess_origin',
            {square: (tables.length > 1 ? ['A ', 'B '][boardIndex] : '') + coordinate(point)})});
      }
    }

    const table = tables[local.board];
    if (local.path.length > 1) scene.paths.push({id: 'route', color: '#ffda7c', width: 5, points: local.path.map(point => {
      const pos = position(point);
      return {x: table.x + pos.x, y: table.y + pos.y};
    })});
    if (local.path.length >= (BOARD.rotations ? 1 : 2)) {
      const complete = routes.filter(move => pathFor(move).length === local.path.length);
      for (const [i, move] of complete.entries()) {
        const code = move.promo || (typeof move.promote === 'string' ? move.promote :
          move.promote ? '.PNBRQKCA'[move.promote] : '');
        const rotation = move.steps ?? move.rot;
        const choice = mode === 'khet' && move.rotate !== undefined ? text(move.dir === 1 ? 'rotate_right' : 'rotate_left') :
          rotation && BOARD.rotations ? text(move.rot ? 'ploy_move_turn' : 'ploy_turn',
          {degrees: rotation <= 4 ? rotation * 45 : (rotation - 8) * 45}) :
          move.gate ? text('chess_gate', {piece: reserveName(move.gate)}) :
          code ? text('chess_promote', {piece: threeCheck ? text('promote_' + code.toLowerCase()) : code}) :
            mode === 'phalanx' ? text('phalanx_size', {count: move.count}) : text('chess_play');
        control(`choose_${i}`, choice);
      }
      if (destinationCells.size && (!BOARD.rotations || local.path.length > 1)) label('continue', text(mode === 'amazons' ? 'arrow_prompt' :
        mode === 'yote' ? 'remove_prompt' : 'chess_continue'), 22, height - (mode === 'yote' ? 63 : 29), 18);
    }
    if (local.path.length) control('reset', text('chess_reset'));
    const stop = BOARD.foxHunt && moves.find(move => move.stop);
    if (stop) {
      control('stop_jumping', text('stop_jumping'));
      if (event === 'stop_jumping') makeMove = stop;
    }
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
        control('confirm_resign', text(threeCheck ? 'cancel_resign' : 'chess_reset'));
      } else control('confirm_resign', text('resign'));
      if (canOffer) control('offer_draw', threeCheck && local.offer ? text('cancel_draw_offer') :
        (local.offer ? '✓ ' : '') + text(variant === 'los' ? 'offer' : 'offer_draw'));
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
