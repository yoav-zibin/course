const UNIT = 36;
const ROWS = 19;
const COLUMNS = 15;
const X = 38;
const Y = 139;
const DIRECTIONS = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];

function legalJumps(view) {
  if (!(view.ball >= 0)) return [];
  const ballCol = view.ball % COLUMNS, ballRow = Math.floor(view.ball / COLUMNS);
  const jumps = [];
  for (const [dir, [dx, dy]] of DIRECTIONS.entries()) {
    let col = ballCol + dx, row = ballRow + dy, count = 0;
    while (row >= 0 && row < ROWS && col >= 0 && col < COLUMNS && view.men[row * COLUMNS + col]) {
      count++;
      row += dy;
      col += dx;
    }
    const beyond = row < 0 || row >= ROWS;
    if (count && (beyond || (col >= 0 && col < COLUMNS))) jumps.push({dir, col, row, beyond});
  }
  return jumps;
}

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
    const jumps = active ? legalJumps(view) : [];
    const key = state.move_count + ':' + seat;
    const retaining = active && key === previous?.key && previous.aim === true;
    const aim = active && (view.chain || (jumps.length > 0 && event !== 'cancel_aim' &&
      (retaining || event === 'football' || event === 'aim_kick')));
    const scene = {pieces: [], targets: [], labels: [], paths: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f8ecd4') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const point = (col, row) => ({x: (col + .5) * UNIT, y: (ROWS - .5 - row) * UNIT});
    const pos = i => point(i % COLUMNS, Math.floor(i / COLUMNS));
    const coordinate = i => 'ABCDEFGHJKLMNOP'[i % COLUMNS] + (Math.floor(i / COLUMNS) + 1);
    const piece = (id, type, position, z = 0) => scene.pieces.push({id, type, position, board: 'field', z});
    const target = (id, position, aria_label) => scene.targets.push({id, position, aria_label, board: 'field',
      color: '#00000000', hit_area: {x: 0, y: 0, width: UNIT - 1, height: UNIT - 1}});
    const path = (id, a, b, color, width) => scene.paths.push({id, color, width,
      points: [a, b].map(({x,y}) => ({x: x + X, y: y + Y}))});
    const control = (id, key) => scene.controls.push({id, kind: 'button', label: text(key)});
    const name = i => {
      const value = state.players?.[i]?.name;
      if (!value) return i === 0 ? text('goal_top') : text('goal_bottom');
      const characters = Array.from(value);
      return characters.length > 24 ? characters.slice(0, 23).join('') + '…' : value;
    };
    const winner = view.winner === 0 || view.winner === 1 ? view.winner : null;
    const over = state.status === 'over';
    const topColor = '#f4cc72', bottomColor = '#9ce6ea';
    const seatColor = i => i === 0 ? topColor : i === 1 ? bottomColor : '#f8ecd4';
    const status = over ? winner !== null ? text('wins', {name: name(winner)}) : text(view.draw ? 'draw' : 'over') :
      turn != null ? active ? text('your_move', {name: name(turn)}) : text('waiting_for', {names: name(turn)}) :
      text('waiting_platform');
    label('status', status, X, 11, 29, seatColor(over ? winner : turn));
    if (state.replay) {
      label('guide', text('replay', state.replay), X, 46, 20);
    } else if (active) {
      const hint = view.chain ? 'chain_hint' : aim ? 'kick_hint' : jumps.length ? 'place_hint' : 'place_only';
      label('guide', text(hint), X, 46, 23);
    } else if (over && winner !== null) {
      label('guide', text(winner === 0 ? 'goal_top' : 'goal_bottom'), X, 46, 23, seatColor(winner));
    } else if (!over && view.chain && turn != null) {
      label('guide', text('kick_in_progress'), X, 46, 23);
    }
    if (view.last != null) {
      label('last', text(view.last === view.ball ? 'ball_on_point' : 'last_placement',
        {point: coordinate(view.last)}), X, 76, 20);
      piece('last_point', 'last', pos(view.last), -1);
    }
    for (const [i, row, y] of [[0, ROWS - 1, 104], [1, 0, 867]]) {
      const color = seatColor(i);
      path('goal_' + row, point(0,row), point(COLUMNS - 1,row), color, winner === i ? 10 : 4);
      if (state.players?.[i]) label(i === 0 ? 'top' : 'bottom',
        text(i === 0 ? 'top_player' : 'bottom_player', {name: name(i)}), X, y, 21, color);
    }
    let makeMove;
    for (const [i, value] of (view.men || []).entries()) {
      if (i === view.ball) {
        piece('ball', 'ball', pos(i));
        if (jumps.length && !aim) target('football', pos(i), text('ball_on_point', {point: coordinate(i)}));
      } else if (value) piece('player_' + i, 'man', pos(i));
      else if (active && !aim) {
        const id = 'place_' + i;
        target(id, pos(i), text('place_on_point', {point: coordinate(i)}));
        if (event === id) makeMove = {place: i};
      }
    }
    if (aim) {
      for (const {dir, col, row, beyond} of jumps) {
        const destination = point(col, row);
        const id = 'jump_' + dir;
        const color = beyond ? seatColor(row < 0 ? 1 : 0) : '#a6f2c5';
        path('jump_path_' + dir, pos(view.ball), destination, color, 4);
        piece('landing_' + dir, beyond ? (row < 0 ? 'bottom_goal' : 'top_goal') : 'landing', destination);
        target(id, destination, beyond ? text(row < 0 ? 'goal_bottom' : 'goal_top') :
          text('kick_to_point', {point: coordinate(row * COLUMNS + col)}));
        if (event === id) makeMove = {jump: dir};
      }
      if (view.chain) {
        const row = Math.floor(view.ball / COLUMNS);
        const scoringSeat = row === ROWS - 1 ? 0 : row === 0 ? 1 : null;
        control('stop', scoringSeat === null ? 'stop_kick' : scoringSeat === seat ? 'claim_goal' : 'concede_goal');
        if (event === 'stop') makeMove = {stop: true};
      } else control('cancel_aim', 'cancel_aim');
    } else if (jumps.length) {
      control('aim_kick', 'aim_kick');
    }
    return {scene, local_state: {key, aim}, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
