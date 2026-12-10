const DIRECTIONS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const ARROWS = ['↖', '↑', '↗', '←', '→', '↙', '↓', '↘'];
const POCKETS = [0, 8, 72, 80];
const CELL = 53;
const LEFT = 24;
const TOP = 91;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {
      board = [], seat = 0, options = [], launch_columns: columns = [],
      pocketed = [], scores = [], last_shot: shot,
    } = view;
    const player = state.acting_for_player_index;
    const over = state.status === 'over' || view.over;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(player);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const kept = active && previous?.count === state.move_count && previous?.player === player;
    const local = {
      count: state.move_count, player,
      col: kept && columns.includes(previous.col) ? previous.col : columns.includes(4) ? 4 : columns[0],
      direction: kept ? previous.direction : null,
    };
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const launch = /^launch_([1-7])$/.exec(event);
    const aim = /^aim_([0-7])$/.exec(event);
    const fire = /^power_([1-6])$/.exec(event);
    if (launch && columns.includes(Number(launch[1]))) {
      local.col = Number(launch[1]);
      local.direction = null;
    } else if (aim && options.some(option => option.dir === Number(aim[1]))) {
      local.direction = Number(aim[1]);
    } else if (event === 'clear_aim') {
      local.direction = null;
    }
    const selected = fire && options.find(option => option.dir === local.direction && option.power === Number(fire[1]));
    const move = selected && local.col !== undefined ? {col: local.col, ...selected} :
      event === 'pass' && columns.length === 0 ? {pass: true} : null;

    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const position = (row, col) => ({x: (col + 0.5) * CELL, y: (row + 0.5) * CELL});
    const square = index => position(Math.floor(index / 9), index % 9);
    const absolute = ({x, y}) => ({x: x + LEFT, y: y + TOP});
    const label = (id, value, x, y, font_size, color = '#f8ead7') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, pos, extra = {}) =>
      scene.pieces.push({id, type, position: pos, board: 'table', actions: [], ...extra});
    const control = (id, value) => scene.controls.push({id, label: value, kind: 'button'});
    const path = (id, color, width, points) =>
      scene.paths.push({id, color, width, points: points.map(absolute)});
    const nameOf = index => {
      const name = state.players?.[index]?.name;
      if (!name) return '';
      const chars = Array.from(name);
      return chars.length <= 16 ? name : chars.slice(0, 15).join('') + '…';
    };
    const colorOf = index => index === 0 ? '#ffe4a5' : '#b8eee5';

    const turn = nameOf(seat);
    const winner = nameOf(view.winner);
    const status = view.over ? winner ? text('wins', {name: winner}) : text('draw') :
      over ? text('match_ended') : turn ? text('turn_name', {name: turn}) : text('title');
    const prompt = view.over ? text('final_score') : over ? '' : active ?
      text(columns.length === 0 ? 'blocked' : local.direction === null ? 'aim_prompt' : 'power_prompt') :
      text('shots_left', {count: view.plies_left ?? 200});
    label('status', status, LEFT, 12, 29, over ? '#f8ead7' : colorOf(seat));
    if (prompt) label('prompt', prompt, LEFT, 50, 22);

    for (let line = 1; line < 9; line++) {
      const edge = line * CELL;
      path('row_' + line, '#c6a577', 1, [{x: 0, y: edge}, {x: 477, y: edge}]);
      path('column_' + line, '#c6a577', 1, [{x: edge, y: 0}, {x: edge, y: 477}]);
    }
    piece('ring', 'ring', position(4, 4));
    for (const index of POCKETS) piece('pocket_' + index, 'pocket', square(index));
    const row = seat === 0 ? 8 : 0;
    for (const edge of [0, 8]) {
      path('baseline_' + edge, edge === row && !over ? '#126d6b' : '#977957',
        edge === row && !over ? 5 : 3, [position(edge, 1), position(edge, 7)]);
    }
    if (shot && shot.from !== null && shot.from !== shot.end) {
      path('last_shot', '#8a4a33', 4, [square(shot.from), square(shot.end)]);
      piece('impact', 'impact', square(shot.end));
    }
    for (const [index, value] of board.entries()) {
      if (value) piece('coin_' + index, ['', 'ivory', 'ebony', 'queen'][value],
        square(index), {text: ['', '○', '●', '◆'][value], aria_label: text(['', 'light', 'dark', 'queen'][value])});
    }
    if (!over && local.col !== undefined) {
      const start = position(row, local.col);
      piece('striker', 'striker', start, {text: '✦', aria_label: text('striker')});
      if (active) {
        for (const col of columns) {
          if (col === local.col) continue;
          scene.targets.push({id: 'launch_' + col, board: 'table', position: position(row, col),
            color: '#126d6b', hit_area: {x: -26, y: -26, width: 52, height: 52},
            aria_label: text('launch_at', {column: col + 1})});
        }
      }
    }
    if (active && local.direction !== null) {
      const [dr, dc] = DIRECTIONS[local.direction];
      const start = position(row, local.col);
      const points = [start];
      for (let power = 1; power <= 6; power++) {
        const r = row + dr * power, c = local.col + dc * power;
        if (r < 0 || r >= 9 || c < 0 || c >= 9 || POCKETS.includes(r * 9 + c)) break;
        const point = position(r, c);
        points.push(point);
        piece('range_' + power, 'range', point, {text: String(power)});
        if (board[r * 9 + c]) break;
      }
      if (points.length > 1) path('aim', '#126d6b', 5, points);
      for (const option of options.filter(option => option.dir === local.direction)) {
        control('power_' + option.power, text('shot_label', {arrow: ARROWS[option.dir], power: option.power}));
      }
      control('clear_aim', text('clear_aim'));
    } else if (active && columns.length === 0) {
      control('pass', text('pass'));
    } else if (active) {
      for (const dir of new Set(options.map(option => option.dir))) control('aim_' + dir, ARROWS[dir]);
    }

    (state.players || []).forEach((_, index) => {
      const count = (view.over ? scores[index] : pocketed[index]) ?? 0;
      const args = {name: nameOf(index), count};
      label('score_' + index, text(index === 0 ? 'light_count' : 'dark_count', args), LEFT,
        582 + index * 30, 24, colorOf(index));
    });
    if (shot) {
      const result = shot.from === null ? 'passed' : shot.pocketed ?
        ['no_push', 'light_potted', 'dark_potted', 'queen_potted'][shot.pocketed] :
        shot.pushed ? 'pushed' : 'no_push';
      label('last_result', text(result), LEFT, 646, 22);
    }
    if (shot?.queen_returned || (!over && view.queen_state === 1) || view.queen_state === 2) {
      const queenStatus = shot?.queen_returned ? 'queen_returned' :
        view.queen_state === 1 ? 'queen_pending' : 'queen_covered';
      label('queen_status', text(queenStatus, {name: nameOf(view.queen_by)}), LEFT, 675, 22);
    }
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  }
};
