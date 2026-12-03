const PACE = ['#efd193', '#a0d9c0', '#eea7a0', '#b9c3e8'];
const COLUMNS = 9;
const UNIT = 60;
const TARGET_SIZE = UNIT - 2;
const ROAD_X = 29;
const ROAD_Y = 150;

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      turn !== undefined && turn === state.acting_for_player_index;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const label = (id, value, x, y, font_size, color = '#fff3dd') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position, board, text) => scene.pieces.push({id, type, position, board, actions: [],
      ...(text === undefined ? {} : {text})});
    const path = (id, points, color, width) => scene.paths.push({id, points, color, width});
    const track = view.track || [];
    const cars = view.cars || [];
    const last = view.last_move;
    const winner = view.winners?.length === 1 ? view.winners[0] : undefined;
    const focus = cars[turn ?? winner ?? last?.seat ?? view.seat] || cars[0];
    const finish = track.length - 1;
    const left = Math.max(0, Math.min(finish - COLUMNS + 1, (focus?.x || 0) - 3));
    const point = (x, y) => ({x: (x - left + .5) * UNIT, y: (y + .5) * UNIT});
    const road = (x, y) => {
      const p = point(x, y);
      return {x: ROAD_X + p.x, y: ROAD_Y + p.y};
    };
    const full = (x, y) => ({x: 16 + x * 14.1, y: 20 + (y - 3.5) * 4});
    const name = index => {
      const value = Array.from(state.players?.[index]?.name || '');
      return value.length > 18 ? value.slice(0, 17).join('') + '…' :
        value.join('') || String(index + 1);
    };
    const signed = value => value > 0 ? '+' + value : String(value);

    let heading = text('title');
    let hint = '';
    if (state.status === 'over') {
      heading = winner !== undefined ? text('board_wins', {name: name(winner)}) :
        view.winners?.length ? text('board_draw') : text('race_ended');
      if (winner !== undefined && cars[winner]?.x === finish) hint = text('crossed_finish');
      else if (view.turns === 120 && view.winners?.length) hint = text('turn_limit');
    } else if (turn !== undefined) {
      heading = text('turn', {name: name(turn)});
      if (active && focus && view.choices?.length) {
        if (view.choices[0].reset) hint = text('reset_prompt');
        else if (view.choices.every(move => focus.x + focus.vx + move.ax >= finish)) hint = text('finish_prompt');
        else hint = text('drive_prompt');
      }
    }
    label('status', heading, 24, 9, 28, turn === undefined ? '#fff3dd' : PACE[turn]);
    if (hint) label('hint', hint, 24, 45, 22);

    if (track.length) {
      path('overview', track.map((y, x) => {
        const p = full(x, y);
        return {x: 29 + p.x, y: 82 + p.y};
      }), '#879c91', 13);
      path('overview_finish', [full(finish, 0), full(finish, 7)]
        .map(p => ({x: 29 + p.x, y: 82 + p.y})), '#fff3dd', 3);
    }

    for (let y = 0; y < 8 && track.length; y++) {
      label('row_' + y, String(y + 1), 8, road(left, y).y - 10, 16);
    }
    for (let x = left; x < left + COLUMNS && x < track.length; x++) {
      const top = track[x] - 2.5, bottom = track[x] + 2.5;
      const middle = road(x, 0).x;
      path('road_' + x, [road(x, top), road(x, bottom)], x % 2 ? '#544e42' : '#61594a', UNIT);
      for (let y = top; y <= bottom; y++) {
        const lineY = road(x, y).y;
        path('grid_' + x + '_' + (y + .5), [{x: middle - UNIT / 2, y: lineY},
          {x: middle + UNIT / 2, y: lineY}], '#9c8c72', 1);
      }
      if (x === finish) path('finish', [road(x, top), road(x, bottom)], '#fff3dd', 4);
      label('column_' + x, x === finish ? '⚑' : String(x + 1), middle - 10, 125, 18);
    }

    const lastCar = last && cars[last.seat];
    const finishY = lastCar && lastCar.x === finish ?
      last.y + lastCar.vy * (finish - last.x) / lastCar.vx : undefined;
    if (lastCar) {
      const y = finishY ?? lastCar.y;
      if (!last.reset && lastCar.x >= left && last.x < left + COLUMNS) {
        const startX = Math.max(left - .5, last.x);
        const endX = Math.min(left + COLUMNS - .5, lastCar.x);
        const at = x => lastCar.x === last.x ? last.y :
          last.y + (y - last.y) * (x - last.x) / (lastCar.x - last.x);
        path('last_drive', [road(startX, at(startX)), road(endX, lastCar.x === last.x ? y : at(endX))],
          PACE[last.seat], 5);
      }
      label('feedback', text(last.reset ? 'last_reset' : 'last_drive', {
        name: name(last.seat), column: lastCar.x + 1
      }), 24, 637, 22, PACE[last.seat]);
    }

    cars.forEach((car, i) => {
      const y = i === last?.seat ? finishY ?? car.y : car.y;
      const marker = full(car.x, y);
      piece('marker_' + i, 'marker_' + i, {x: marker.x, y: marker.y + (i - 1.5) * 4}, 'overview');
      if (car.x >= left && car.x < left + COLUMNS) {
        const pos = point(car.x, y);
        const shared = cars.some((other, j) => j !== i && other.x === car.x && other.y === car.y);
        const position = {x: pos.x + (shared ? (i - 1.5) * 7 : 0), y: pos.y - (shared ? (i - 1.5) * 7 : 0)};
        piece('car_' + i, (i === turn ? 'active_' : 'car_') + i, position, 'road', String(i + 1));
      }
      const x = 24 + i % 2 * 282, top = 665 + Math.floor(i / 2) * 51;
      label('racer_' + i, (i + 1) + '  ' + name(i), x, top, 22, PACE[i]);
      label('vector_' + i, text('racer_progress', {
        location: car.x + 1, vx: signed(car.vx), vy: signed(car.vy)
      }), x, top + 25, 19);
    });

    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const button = (id, label) => scene.controls.push({id, kind: 'button', label});
    let makeMove;
    if (active && focus) {
      for (const move of view.choices || []) {
        if (move.reset) {
          button('reset', text('reset'));
          if (event === 'reset') makeMove = move;
          continue;
        }
        const vx = focus.vx + move.ax, vy = focus.vy + move.ay;
        const x = focus.x + vx, y = focus.y + vy;
        const id = `drive_${move.ax + 1}_${move.ay + 1}`;
        if (x >= finish) {
          button(id, text('finish_move', {vx: signed(vx), vy: signed(vy)}));
        } else {
          const position = point(x, y);
          piece('landing_' + id, 'landing', position, 'road');
          scene.targets.push({id, position, board: 'road', color: '#00000000',
            aria_label: text('drive_to', {column: x + 1, row: y + 1}),
            hit_area: {x: -TARGET_SIZE / 2, y: -TARGET_SIZE / 2, width: TARGET_SIZE, height: TARGET_SIZE}});
        }
        if (event === id) makeMove = move;
      }
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
