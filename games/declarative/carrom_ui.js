const DIRECTIONS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const ARROWS = ['↖', '↑', '↗', '←', '→', '↙', '↓', '↘'];
const POCKETS = [0, 8, 72, 80];
const CELL = 53;
const SIDE = 9 * CELL;
const LEFT = 61;
const TOP = 115;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {board = [], seat = 0, options = [], pocketed = [], scores = []} = view;
    const player = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(player);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const kept = active && previous?.count === state.move_count && previous?.player === player;
    const local = {count: state.move_count, player, direction: kept ? previous.direction : null};
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const aim = /^aim_([0-7])$/.exec(event);
    const fire = /^power_([1-6])$/.exec(event);
    if (aim) local.direction = Number(aim[1]);
    else if (event === 'clear_aim') local.direction = null;
    const makeMove = fire && options.find(option => option.dir === local.direction && option.power === Number(fire[1]));

    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const position = (row, col) => ({x: (col + 0.5) * CELL, y: (row + 0.5) * CELL});
    const absolute = ({x, y}) => ({x: x + LEFT, y: y + TOP});
    const label = (id, value, x, y, font_size, color = '#f8ead7') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, pos, extra = {}) =>
      scene.pieces.push({id, type, position: pos, board: 'table', ...extra});
    const control = (id, value) => scene.controls.push({id, label: value, kind: 'button'});
    const turn = state.players?.[seat]?.name;
    const winner = state.players?.[view.winner]?.name;
    label('title', text('title'), 26, 16, 32);
    label('status', state.status === 'over' ? winner ? text('wins', {name: winner}) : text('draw') :
      active ? text(local.direction === null ? 'aim_prompt' : 'power_prompt') :
        turn ? text('waiting_for', {name: turn}) : '', 27, 62, 22);

    piece('ring', 'ring', position(4, 4));
    for (const index of POCKETS) {
      piece('pocket_' + index, 'pocket', position(Math.floor(index / 9), index % 9));
    }
    const row = seat === 0 ? 8 : 0;
    const start = position(row, 4);
    scene.paths.push(...[0, 8].map((line, i) => ({
      id: 'baseline_' + i, color: '#977957', width: 3,
      points: [absolute(position(line, 1)), absolute(position(line, 7))],
    })));
    for (const [index, value] of board.entries()) {
      if (value) piece('coin_' + index, ['','ivory','ebony','queen'][value],
        position(Math.floor(index / 9), index % 9), value === 3 ? {text: '◆'} : {});
    }
    if (view.queen_state !== undefined && state.status !== 'over')
      piece('striker', 'striker', start, {text: '✦'});
    if (active && local.direction !== null) {
      const [dr, dc] = DIRECTIONS[local.direction];
      const end = {row, col: 4};
      for (let step = 1; step <= 6; step++) {
        const r = row + dr * step, c = 4 + dc * step;
        if (r < 0 || r >= 9 || c < 0 || c >= 9 || POCKETS.includes(r * 9 + c)) break;
        Object.assign(end, {row: r, col: c});
        if (board[r * 9 + c]) break;
      }
      scene.paths.push({id: 'aim', color: '#126d6b', width: 5,
        points: [absolute(start), absolute(position(end.row, end.col))]});
      for (const option of options.filter(option => option.dir === local.direction)) {
        control('power_' + option.power, text('shot_label', {arrow: ARROWS[option.dir], power: option.power}));
      }
      control('clear_aim', text('clear_aim'));
    } else if (active) {
      for (const dir of new Set(options.map(option => option.dir))) control('aim_' + dir, ARROWS[dir]);
    }
    for (const [i, player] of (state.players || []).entries()) {
      const total = state.status === 'over' ? scores[i] : pocketed[i];
      label('score_' + i, text('coin_count', {name: player.name, count: total ?? 0}), 61,
        TOP + SIDE + 23 + i * 32, 22, i === 0 ? '#ffe4a5' : '#b8eee5');
    }
    if (view.queen_state === 1 || view.queen_state === 2) {
      const owner = state.players?.[view.queen_by]?.name;
      if (owner) label('queen_status', text(view.queen_state === 1 ? 'queen_pending' : 'queen_covered', {name: owner}),
        61, TOP + SIDE + 89, 18);
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
