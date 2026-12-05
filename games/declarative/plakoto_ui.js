const BOARD_TOP = 113;
const SEAT_COLORS = ['#fff1cc', '#f2bd82'];
const ORIGIN = '#ffd176';
const DESTINATION = '#b2ffd6';
const LAST = '#aacbff';

function pointAt(point) {
  const upper = point >= 12;
  const column = upper ? point - 12 : 11 - point;
  return {
    x: 36 + column * 40 + (column >= 6 ? 24 : 0),
    y: BOARD_TOP + (upper ? 33 : 407),
    direction: upper ? 1 : -1,
  };
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const m = event ? message.state_changed : message;
    const view = m.view || m.state;
    const t = (key, values = {}) => m.strings[key].replace(/\{(\w+)\}/g, (_, k) => String(values[k]));
    const names = [0, 1].map(seat => {
      const chars = Array.from(m.players[seat]?.name || t('seat', {n: seat + 1}));
      return chars.length > 18 ? chars.slice(0, 17).join('') + '…' : chars.join('');
    });
    const board = view.panels.find(panel => panel.id === 'pts');
    const points = board.items;
    const roll = view.panels.find(panel => panel.id === 'roll');
    const done = view.over || m.status === 'over';
    const active = !done && !m.replay && m.status === 'ongoing' && m.acting_for_player_index === view.cur;
    const legal = active ? view.legal : [];
    const moves = new Map();
    for (const action of legal) {
      const point = action.move.from;
      const choices = moves.get(point) || [];
      choices.push(action);
      moves.set(point, choices);
    }

    const key = m.move_count + ':' + view.cur;
    let selected = previous?.key === key && moves.has(previous.selected) ? previous.selected : null;
    if (event?.type === 'tap' && event.id.startsWith('from_')) {
      const point = Number(event.id.slice(5));
      if (moves.has(point)) selected = selected === point ? null : point;
    }
    const choices = moves.get(selected) || [];
    const destinations = new Map(choices.map(action =>
      ['to_' + action.at[1] + '_' + action.move.die, action]));
    let move;
    if (event?.type === 'tap') move = destinations.get(event.id)?.move;
    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    function label(id, text, x, y, size, color = '#fff8ea', maxWidth = 584 - x) {
      const units = Array.from(text).reduce((width, char) =>
        width + (/\p{Script=Han}/u.test(char) ? 1 : 0.63), 0);
      scene.labels.push({id, text, x, y, font_size: Math.min(size, maxWidth / (units || 1)), color});
    }
    function piece(id, type, x, y, fields = {}) {
      scene.pieces.push({id, type, board: 'table', position: {x, y}, actions: [], ...fields});
    }
    function target(id, x, y, width, height, aria_label, color) {
      scene.targets.push({id, board: 'table', position: {x, y}, aria_label, color,
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
    }
    function box(id, x, y, width, height, color, lineWidth) {
      const left = x - width / 2, right = x + width / 2;
      const top = y - height / 2, bottom = y + height / 2;
      scene.paths.push({id, color, width: lineWidth, points: [
        {x: left, y: top}, {x: right, y: top}, {x: right, y: bottom},
        {x: left, y: bottom}, {x: left, y: top},
      ]});
    }

    const winner = view.winners.length === 1 ? view.winners[0] : null;
    const status = m.replay ? t('replay', m.replay) : done
      ? winner !== null ? t('over_wins', {name: names[winner]})
      : view.over ? t('race_draw') : t('over_none')
      : t('race_turn', {name: names[view.cur]});
    label('status', status, 16, 7, 30, !done ? SEAT_COLORS[view.cur] : ORIGIN);
    const prompt = done && view.over
      ? t({bear_off: 'race_finished', mother: 'mother_win', both_mothers: 'mothers_draw',
          blocked: 'blocked_finish', limit: 'race_limit'}[board.reason] || 'over_none')
      : active ? t(selected === null ? 'race_origin' : 'race_destination') : '';
    if (prompt) label('prompt', prompt, 16, 43, 22);
    for (const seat of [0, 1]) {
      const x = 16 + 291 * seat;
      piece('color_' + seat, 'checker' + seat, x + 17, 88);
      label('score_' + seat, t('race_score', {name: names[seat], count: view.scores[seat]}),
        x + 42, 76, 22, SEAT_COLORS[seat], 236);
    }

    piece('board', 'bgboard', 300, BOARD_TOP + 220, {asset: 'bgboard', aria_label: t('board')});
    const endPoints = [23, 0];
    for (const seat of [0, 1]) {
      const homeEnd = pointAt(endPoints[seat]);
      const left = homeEnd.x - 218;
      const y = BOARD_TOP + (seat === 0 ? 197 : 237);
      piece('home_plate_' + seat, 'home_plate', left + 116, y);
      label('home_' + seat, t(seat === 0 ? 'race_ivory_home' : 'race_dark_home'),
        left + 13, y - 11, 18, '#fff8ea', 201);
    }
    label('off_tray', t('race_off'), 542, BOARD_TOP + 130, 16, '#fff8ea', 48);

    for (let point = 0; point < 24; point++) {
      const {x, y, direction} = pointAt(point);
      const stack = points[point];
      const origin = moves.has(point);
      label('point_' + point, String(point + 1), x - 8,
        BOARD_TOP + (direction === 1 ? 5 : 420), 14, '#fff8ea');
      if (view.last?.from === point || view.last?.to === point) {
        box('last_' + point, x, y + direction * 51, 37, 136, LAST, 2);
      }
      if (!stack.n) continue;
      const values = {name: names[stack.o], count: stack.n, point: point + 1, pinned: names[stack.pin]};
      const name = t(stack.pin >= 0 ? 'pinned_stack' : 'race_stack', values);
      if (stack.n > 1) piece('stack_' + point, 'checker' + stack.o, x, y + direction * 8);
      piece('checker_' + point, 'checker' + stack.o, x, y, {text: String(stack.n), aria_label: name});
      if (stack.pin >= 0) {
        piece('pinned_' + point, 'pin' + stack.pin, x, y + direction * 32,
          {text: '×', aria_label: name});
      }
      if (origin) {
        box('origin_' + point, x, y + direction * 11, 38, 64, ORIGIN, selected === point ? 4 : 2.5);
        target('from_' + point, x, y + direction * 11, 39, 64, name, ORIGIN);
      }
    }
    for (const [id, action] of destinations) {
      const point = action.at[1];
      if (point === 24) continue;
      const die = action.move.die;
      const {x, y, direction} = pointAt(point);
      // Leave an occupied destination's outer checker available as a different origin.
      const origin = moves.has(point);
      const center = y + direction * (origin ? 108 : 77);
      const height = origin ? 112 : 166;
      box('dest_' + point, x, center, 37, height - 4, DESTINATION, 3);
      piece('pip_' + point, 'pip', x, y + direction * 124,
        {asset: 'die' + die, aria_label: t('die', {n: die})});
      target(id, x, center, 39, height, t(points[point].o === 1 - view.cur ? 'pin_move' : 'race_move', {point: point + 1, die}), DESTINATION);
    }
    const off = [...destinations].filter(([, action]) => action.at[1] === 24);
    if (view.last?.to === 24) box('last_off', 562, BOARD_TOP + 220, 45, 141, LAST, 2);
    off.forEach(([id, action], index) => {
      const die = action.move.die;
      const y = BOARD_TOP + (off.length === 1 ? 220 : 184 + 72 * index);
      box('dest_off_' + index, 562, y, 42, 64, DESTINATION, 3);
      label('pip_off_' + index, '+' + die, 551, y - 12, 21, DESTINATION);
      target(id, 562, y, 44, 68, t('bear_off', {d: die}), DESTINATION);
    });

    if (!done && roll) {
      label('dice', t('race_dice'), 16, 565, 23, '#fff8ea', 166);
      roll.remaining.forEach((d, i) => piece('die_' + i, 'die', 204 + i * 46, 579,
        {asset: 'die' + d, aria_label: t('die', {n: d})}));
    }
    if (view.last) {
      const {seat, from, to, die, blocked, pinned, released} = view.last;
      const values = {name: names[seat], from: from + 1, to: to + 1, die};
      label('last', t(to === 24 ? 'race_last_off' : 'race_last_move', values), 16, done ? 568 : 605, 20, LAST);
      const feedback = [
        pinned ? t('did_pin') : '',
        released ? t('did_release') : '',
        blocked && !done ? t('blocked_roll') : '',
      ].filter(Boolean);
      if (feedback.length) label('feedback', feedback.join(' · '), 16, done ? 600 : 632, 19);

    }
    return {scene, local_state: {key, selected: move ? null : selected}, ...(move ? {make_move: move} : {})};
  },
};
