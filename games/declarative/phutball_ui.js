const UNIT = 36;
const ROWS = 19;
const COLUMNS = 15;
const X = 29;
const Y = 136;
const DIRECTIONS = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const key = state.move_count + ':' + seat;
    const retaining = active && key === previous?.key && previous.aim === true;
    const aim = active && (view.chain || (event !== 'cancel_aim' && (retaining || event === 'football')));
    const scene = {pieces: [], targets: [], labels: [], paths: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f8ecd4') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const point = (col, row) => ({x: (col + .5) * UNIT, y: (ROWS - .5 - row) * UNIT});
    const pos = i => point(i % COLUMNS, Math.floor(i / COLUMNS));
    const coordinate = i => String.fromCharCode(65 + i % COLUMNS) + (Math.floor(i / COLUMNS) + 1);
    const piece = (id, type, position) => scene.pieces.push({id, type, position, board: 'field'});
    const target = (id, position, aria_label) => scene.targets.push({id, position, aria_label, board: 'field',
      color: '#00000000', hit_area: {x: 0, y: 0, width: UNIT - 1, height: UNIT - 1}});
    const path = (id, a, b, color, width) => scene.paths.push({id, color, width,
      points: [a, b].map(({x,y}) => ({x: x + X, y: y + Y}))});
    const control = (id, key) => scene.controls.push({id, kind: 'button', label: text(key)});
    const name = i => state.players?.[i]?.name;
    const winner = name(view.winner);
    const status = state.status === 'over' ? winner ? text('wins', {name: winner}) : text('draw') :
      active ? text('your_move', {name: name(turn)}) : turn !== undefined ? text('waiting_for', {names: name(turn)}) : '';
    label('title', text('title'), 24, 15, 30);
    if (status) label('status', status, 24, 56, 22);
    if (active) label('guide', text(view.chain ? 'chain_hint' : aim ? 'kick_hint' : 'place_hint'), 24, 91, 16, '#efcc81');
    for (const [row, color] of [[ROWS - 1, '#e3c883'], [0, '#9dd0d2']]) {
      path('goal_' + row, point(0,row), point(COLUMNS - 1,row), color, 4);
    }
    if (name(0)) label('top', text('top_player', {name: name(0)}), 26, 114, 14, '#e3c883');
    if (name(1)) label('bottom', text('bottom_player', {name: name(1)}), 25, 829, 15, '#9dd0d2');
    let makeMove;
    for (const [i, value] of (view.men || []).entries()) {
      if (i === view.ball) {
        piece('ball', 'ball', pos(i));
        if (active && !aim) target('football', pos(i), text('ball_on_point', {point: coordinate(i)}));
      } else if (value) piece('player_' + i, 'man', pos(i));
      else if (active && !aim) {
        const id = 'place_' + i;
        target(id, pos(i), text('place_on_point', {point: coordinate(i)}));
        if (event === id) makeMove = {place: i};
      }
    }
    if (aim && view.ball >= 0) {
      const ballCol = view.ball % COLUMNS, ballRow = Math.floor(view.ball / COLUMNS);
      for (const [dir, [dx, dy]] of DIRECTIONS.entries()) {
        let col = ballCol + dx, row = ballRow + dy, leap = 0;
        while (row >= 0 && row < ROWS && col >= 0 && col < COLUMNS && view.men[row * COLUMNS + col]) {
          leap++;
          row += dy;
          col += dx;
        }
        const beyond = row < 0 || row >= ROWS;
        if (!leap || (!beyond && (col < 0 || col >= COLUMNS))) continue;
        const destination = point(Math.max(0, Math.min(COLUMNS - 1, col)), row);
        const id = 'jump_' + dir;
        path('jump_path_' + dir, pos(view.ball), destination, '#efe5ad', 3);
        piece('landing_' + dir, 'landing', destination);
        target(id, destination, beyond ? text(row < 0 ? 'goal_bottom' : 'goal_top') :
          text('kick_to_point', {point: coordinate(row * COLUMNS + col)}));
        if (event === id) makeMove = {jump: dir};
      }
      if (view.chain) {
        control('stop', 'stop_kick');
        if (event === 'stop') makeMove = {stop: true};
      } else control('cancel_aim', 'cancel_aim');
    }
    return {scene, local_state: {key, aim}, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
