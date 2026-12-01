const PACE = ['#efd193', '#a0d9c0', '#eea7a0', '#b9c3e8'];
const COLUMNS = 11;
const UNIT = 48;
const ROAD_X = 35;
const ROAD_Y = 183;
const FIRST_ROW = -2;

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const label = (id, value, x, y, font_size, color = '#f8ebd4') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position, board, text) => scene.pieces.push({id, type, position, board,
      ...(text === undefined ? {} : {text})});
    const track = view.track || [];
    const cars = view.cars || [];
    const focus = cars[turn ?? view.seat] || cars[0];
    const finish = track.length - 1;
    const left = Math.max(0, Math.min(finish - COLUMNS + 1, (focus?.x || 0) - 3));
    const point = (x,y) => ({x: (x - left + .5) * UNIT, y: (y - FIRST_ROW + .5) * UNIT});
    const full = (x, y) => ({x: 21 + x * 14.2, y: 33 + (y - 3.5) * 5});
    const positionOn = ({x,y}, ox, oy) => ({x: x + ox, y: y + oy});
    const name = index => state.players?.[index]?.name;
    const winner = view.winners?.length === 1 ? name(view.winners[0]) : null;
    label('title', text('title'), 24, 14, 31);
    label('status', state.status === 'over' ? winner ? text('board_wins', {name: winner}) : text('board_draw') :
      active ? text('drive_prompt') : turn !== undefined ? text('board_wait', {name: name(turn)}) : '', 24, 54, 21);
    if (track.length) {
      scene.paths.push({id: 'overview', color: '#9caa98', width: 19,
        points: track.map((y, x) => positionOn(full(x, y), 21, 96))});
    }
    for (let x = left; x < left + COLUMNS; x++) {
      if (track[x] === undefined) continue;
      for (let y = track[x] - 2; y <= track[x] + 2; y++) {
        piece(`road_${x}_${y}`, x === finish ? 'finish' : ((x + y) % 2 ? 'road' : 'road_alt'),
          point(x, y), 'road');
      }
      label('column_' + x, String(x + 1), ROAD_X + point(x, 0).x - 7, 161, 14);
    }
    cars.forEach((car, i) => {
      const nearby = car.x >= left && car.x < left + COLUMNS;
      const marker = full(car.x, Math.min(7, Math.max(0, car.y)));
      piece('marker_' + i, 'marker_' + i, {x: marker.x, y: marker.y + i * 3}, 'overview');
      if (nearby) {
        const pos = point(car.x, Math.min(8, Math.max(FIRST_ROW, car.y)));
        const shared = cars.some((other, j) => j !== i && other.x === car.x && other.y === car.y);
        piece('car_' + i, 'car_' + i, {x: pos.x + (shared ? i * 6 : 0), y: pos.y - (shared ? i * 6 : 0)},
          'road', String(i + 1));
      }
      label('car_info_' + i, text('racer_progress', {name: name(i), location: car.x + 1, speed: car.vx}),
        25 + i % 2 * 276, 730 + Math.floor(i / 2) * 26, 16, PACE[i]);
    });
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    let makeMove;
    if (active && focus) {
      const locations = new Set();
      for (const move of view.choices || []) {
        if (move.reset) {
          scene.controls.push({id: 'reset', kind: 'button', label: text('reset')});
          if (event === 'reset') makeMove = move;
          continue;
        }
        const vx = focus.vx + move.ax, vy = focus.vy + move.ay;
        const x = Math.min(finish, focus.x + vx);
        const y = Math.min(8, Math.max(FIRST_ROW, focus.y + vy));
        const position = point(x, y);
        const id = `drive_${move.ax + 1}_${move.ay + 1}`;
        const description = text('drive_to', {column: x + 1, row: y - FIRST_ROW + 1});
        const location = x + ':' + y;
        if (locations.has(location)) {
          scene.controls.push({id, kind: 'button', label: description + ` · ${vx}, ${vy}`});
        } else {
          locations.add(location);
          piece('landing_' + id, 'landing', position, 'road');
          scene.targets.push({id, position, board: 'road', color: '#00000000', aria_label: description,
            hit_area: {x: 0, y: 0, width: UNIT - 2, height: UNIT - 2}});
        }
        if (event === id) makeMove = move;
      }
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
