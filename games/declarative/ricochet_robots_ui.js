const COLORS = ['red', 'blue', 'green', 'yellow'];
const DIRECTIONS = ['up', 'down', 'left', 'right'];
const UNIT = 66;
const LEFT = 35;
const TOP = 144;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const key = state.move_count + ':' + seat;
    let robot = active && key === previous?.key ? previous.robot : null;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const chosen = /^robot_([0-3])$/.exec(event);
    if (chosen) robot = Number(chosen[1]) === robot ? null : Number(chosen[1]);
    const scene = {pieces: [], paths: [], labels: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#f4ead4') => scene.labels.push({id, text,x,y,font_size,color});
    const point = index => ({x: (index % SIZE + .5) * UNIT, y: (Math.floor(index / SIZE) + .5) * UNIT});
    const absolute = ({x,y}) => ({x: x + LEFT, y: y + TOP});
    const piece = (id, type, position, text) => scene.pieces.push({id, type, position, board: 'floor',
      ...(text === undefined ? {} : {text})});
    const target = (id, position, aria_label) => scene.targets.push({id, position, aria_label, color: '#00000000',
      board: 'floor', hit_area: {x: -(UNIT - 1) / 2, y: -(UNIT - 1) / 2, width: UNIT - 1, height: UNIT - 1}});
    const player = index => state.players?.[index]?.name;
    const robotName = index => t('robot_' + COLORS[index]);
    label('title', t('title'), 25, 15, 32);
    const winners = view.winners || [];
    const status = state.status === 'over' ? winners.length === 1 ? t('wins', {name: player(winners[0])}) : t('tie') :
      active ? t(robot === null ? 'select_robot' : 'selected_robot', {color: robot === null ? '' : robotName(robot)}) :
        turn !== undefined ? t('waiting_for', {names: player(turn)}) : '';
    label('status', status, 25, 56, 21);
    if (view.targetCell != null) {
      const row = Math.floor(view.targetCell / SIZE) + 1, column = view.targetCell % SIZE + 1;
      label('goal', t('target_line', {color: robotName(view.targetRobot), row, column}), 25, 92, 17, '#f0cf91');
      piece('goal_marker', 'goal_' + view.targetRobot, point(view.targetCell), '◆');
    }
    if (view.moves !== undefined) label('moves_left', t('moves_left', {count: 8 - view.moves}), 385, 92, 17, '#badbd1');
    for (const name of Object.keys(WALLS)) {
      const [direction, r, c] = name.split(':');
      const row = Number(r), col = Number(c);
      const x = (col + Number(direction === 'v')) * UNIT;
      const y = (row + Number(direction === 'h')) * UNIT;
      const end = {x: x + (direction === 'h' ? UNIT : 0), y: y + (direction === 'v' ? UNIT : 0)};
      scene.paths.push({id: 'wall_' + name.replace(/:/g, '_'), points: [absolute({x,y}), absolute(end)],
        width: 8, color: '#37434e'});
    }
    let makeMove;
    const robots = view.robots || [];
    robots.forEach((cell, index) => {
      const position = point(cell);
      if (robot === index) piece('selected', 'selected', position);
      piece('body_' + index, 'robot_' + index, position, String(index + 1));
      if (active) target('robot_' + index, position, t('cell_robot', {
        row: Math.floor(cell / SIZE) + 1, column: cell % SIZE + 1, color: robotName(index),
      }));
    });
    if (robot !== null && robots[robot] !== undefined) {
      const occupied = occupiedBy(robots, robot);
      for (const [dir, name] of DIRECTIONS.entries()) {
        const destination = slideTo(robots[robot], dir, occupied);
        if (destination === robots[robot]) continue;
        const id = 'slide_' + dir;
        const to = point(destination);
        scene.paths.push({id: 'beam_' + dir, points: [absolute(point(robots[robot])), absolute(to)], color: '#90d9b6', width: 4});
        piece('landing_' + dir, 'landing', to);
        target(id, to, t('dir_' + name));
        if (event === id) makeMove = {robot, dir};
      }
    }
    (view.scores || []).forEach((score, index) => label('score_' + index, t('score', {name: player(index), count: score}),
      27 + 269 * (index % 2), 698 + 27 * Math.floor(index / 2), 17));
    if (active) {
      scene.controls.push({id: 'pass', kind: 'button', label: t('end_turn')});
      if (event === 'pass') makeMove = {pass: true};
    }
    return {scene, local_state: {key, robot}, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
