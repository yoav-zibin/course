const COLORS = ['red', 'blue', 'green', 'yellow'];
const DIRECTIONS = ['up', 'down', 'left', 'right'];
const ARROWS = ['↑', '↓', '←', '→'];
const UNIT = 66;
const LEFT = 20;
const TOP = 140;
const point = index => ({x: (index % SIZE + .5) * UNIT, y: (Math.floor(index / SIZE) + .5) * UNIT});

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(turn) && turn === state.acting_for_player_index;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const player = index => state.players?.[index]?.name || t('player', {count: index + 1});
    const boardName = index => {
      const letters = Array.from(player(index));
      return letters.length > 15 ? letters.slice(0, 14).join('') + '…' : letters.join('');
    };
    const robotName = index => t('robot_' + COLORS[index]);
    const robots = view.robots || [];
    const key = state.move_count + ':' + turn;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const options = robots.map((cell, index) => {
      if (!active) return [];
      const occupied = occupiedBy(robots, index);
      return DIRECTIONS.map((_, dir) => ({dir, cell: slideTo(cell, dir, occupied)}))
        .filter(stop => stop.cell !== cell);
    });
    let robot = active && key === previous?.key ? previous.robot : null;
    const chosen = /^robot_([0-3])$/.exec(event);
    if (chosen && options[Number(chosen[1])]?.length) {
      const index = Number(chosen[1]);
      robot = index === robot ? null : index;
    }

    const scene = {pieces: [], paths: [], labels: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff4df') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const coords = index => ({row: Math.floor(index / SIZE) + 1, column: index % SIZE + 1});
    const absolute = ({x, y}) => ({x: x + LEFT, y: y + TOP});
    const piece = (id, type, position, text) => scene.pieces.push({
      id, type, position, board: 'floor', actions: [], ...(text === undefined ? {} : {text}),
    });
    const target = (id, position, aria_label) => scene.targets.push({
      id, position, aria_label, color: '#00000000', board: 'floor',
      hit_area: {x: -32, y: -32, width: 64, height: 64},
    });

    const winners = view.winners || [];
    if (state.status === 'over' || winners.length) {
      label('status', winners.length === 1 ? t('wins', {name: boardName(winners[0])}) :
        t(winners.length ? 'tie' : 'over'), 20, 13, 30);
    } else if (state.replay) {
      label('status', t('replay', state.replay), 20, 13, 28);
    } else if (Number.isInteger(turn)) {
      label('status', t('turn', {name: boardName(turn)}), 20, 13, 30);
    } else {
      label('status', t('waiting_platform'), 20, 13, 28);
    }
    if (view.targetCell != null) {
      const count = view.target + 1;
      const number = view.targetRobot + 1;
      label('goal', t('goal', {count, number, color: robotName(view.targetRobot)}), 20, 55, 24, '#ffe3a7');
      const goal = point(view.targetCell);
      piece('goal_marker', 'goal_' + view.targetRobot, goal, String(number));
      label('moves_left', t('moves_left', {count: 8 - view.moves}), 325, 55, 24, '#c4ecdd');
    }
    if (active) {
      label('hint', robot === null ? t('select_robot') : t('pick_stop', {color: robotName(robot)}), 20, 96, 26);
    } else if (!state.replay && Number.isInteger(turn) && !winners.length && view.targetCell != null) {
      label('hint', t('attempts_line', {count: view.attempts + 1, total: view.scores.length}), 20, 96, 24);
    }

    for (const name of Object.keys(WALLS)) {
      const [direction, r, c] = name.split(':');
      const x = (Number(c) + Number(direction === 'v')) * UNIT;
      const y = (Number(r) + Number(direction === 'h')) * UNIT;
      const end = {x: x + (direction === 'h' ? UNIT : 0), y: y + (direction === 'v' ? UNIT : 0)};
      scene.paths.push({id: 'wall_' + name.replace(/:/g, '_'), points: [absolute({x,y}), absolute(end)],
        width: 8, color: '#37434e'});
    }
    const last = view?.lastAction;
    if (last?.from != null && last.to != null) {
      scene.paths.push({
        id: 'last_slide', points: [absolute(point(last.from)), absolute(point(last.to))],
        color: '#63451e', width: 4,
      });
    }
    robots.forEach((cell, index) => {
      const position = point(cell);
      if (robot === index || options[index].length) {
        piece('outline_' + index, robot === index ? 'selected' : 'available', position);
      }
      piece('body_' + index, 'robot_' + index, position, String(index + 1));
      if (options[index].length) {
        target('robot_' + index, position, t('cell_robot', {...coords(cell), color: robotName(index)}));
      }
    });

    let makeMove;
    for (const {dir, cell} of options[robot] || []) {
      const id = 'slide_' + dir;
      const to = point(cell);
      scene.paths.push({id: 'beam_' + dir, points: [absolute(point(robots[robot])), absolute(to)], color: '#1e614a', width: 5});
      piece('landing_' + dir, 'landing', to, ARROWS[dir]);
      target(id, to, t('landing', {...coords(cell), direction: t('dir_' + DIRECTIONS[dir])}));
      if (event === id) makeMove = {robot, dir};
    }

    view.scores?.forEach((score, index) => {
      const current = !state.replay && turn === index && state.status === 'ongoing';
      label('score_' + index, t('score', {name: boardName(index), count: score}),
        20 + 282 * (index % 2), 677 + 29 * Math.floor(index / 2), 19, current ? '#ffe3a7' : '#fff4df');
    });
    if (last) {
      label('feedback', t('feedback_' + last.result, {
        name: boardName(last.seat), color: last.robot == null ? '' : robotName(last.robot),
      }), 20, 742, 24, '#c4ecdd');
    }
    if (active) {
      scene.controls.push({id: 'pass', kind: 'button', label: t('end_turn')});
      if (event === 'pass') makeMove = {pass: true};
    }
    return {scene, local_state: {key, robot}, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view?.lastAction;
    if (!last) return null;
    if (last.from == null) return [];
    return [{
      piece_id: 'body_' + last.robot,
      path: [last.from, last.to].map(cell => ({board: 'floor', position: point(cell)})),
    }];
  },
};
