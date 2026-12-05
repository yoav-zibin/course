const BOARD = 'track';
const FINISH = 14;
const SEAT_COLORS = ['#ffd48b', '#89e7d3', '#a9ccff', '#f6b9e3'];

function spacePosition(space) {
  const row = Math.floor(space / 4);
  const column = space % 4;
  return {x: 57 + 102 * (row % 2 ? 3 - column : column), y: 153 + 78 * row};
}

function shipPosition(space, seat) {
  const {x, y} = spacePosition(space);
  if (space !== 0) return {x, y: y + 12};
  return {x: x + (seat % 2 ? 20 : -20), y: y + (seat < 2 ? 0 : 23)};
}

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const t = (key, values = {}) => state.strings[key].replace(/\{(\w+)\}/g,
      (_, arg) => String(values[arg] ?? ''));
    const trim = (value, max) => {
      const chars = Array.from(value);
      return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : value;
    };
    const names = state.players.map(player => trim(player.name, 17));
    const name = seat => names[seat] || String(seat + 1);
    const done = view.over || state.status === 'over';
    const active = !done && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.cur && state.turn_of_player_indices?.includes(view.cur);
    const actions = active ? view.legal : [];
    const roll = actions.find(entry => entry.move.roll);
    const sail = actions.find(entry => entry.move.piece === 0);
    const last = view.last;
    const landed = last?.from !== undefined;
    const labelSpace = space => space === 0 ? t('start') : space === FINISH ? t('finish') : String(space);

    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#f2fcf8') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, text, aria_label, scale = 1) =>
      scene.pieces.push({id, type, board: BOARD, position, text, aria_label, scale, actions: []});

    const heading = state.replay ? t('replay', state.replay)
      : done ? view.winners.length === 1 ? t('over_wins', {name: name(view.winners[0])}) : t('over_none')
      : view.cur === null ? t('waiting_platform')
      : t('captain_turn', {name: name(view.cur)});
    label('turn', trim(heading, 37), 16, 7, 24, '#ffdc95');

    let prompt = '';
    if (roll) prompt = landed && last.die === 6 && last.seat === view.cur ? t('roll_again') : t('roll_prompt');
    if (sail) prompt = t('sail_prompt', {space: labelSpace(sail.p.to)});
    if (!active && !done && !state.replay && view.cur !== null) prompt = t('waiting_for', {names: name(view.cur)});
    if (done && view.winners.length === 1) prompt = t('finish_reached');
    if (prompt) label('prompt', trim(prompt, 42), 16, 40, 20);

    if (last?.die) {
      const route = !landed ? '' : [last.from, last.land, ...(last.land === last.to ? [] : [last.to])].join(' → ');
      const recap = landed ? t('sail_recap', {die: last.die, name: name(last.seat), route})
        : t('roll_recap', {die: last.die, name: name(last.seat)});
      label('recap', trim(recap, 44), 16, 68, 18, '#b8e9e3');
    }
    if (landed && last.bumped.length) {
      label('bump', trim(t('bumped', {name: last.bumped.map(name).join(', ')}), 47), 16, 93, 17, '#ffdc95');
    }

    scene.paths.push({id: 'route', points: Array.from({length: FINISH + 1}, (_, i) => spacePosition(i)),
      color: '#5d9e99', width: 5});
    for (let space = 0; space <= FINISH; space++) {
      const position = spacePosition(space);
      const special = space === 6 || space === 10;
      const target = sail?.p.to === space;
      const routeStop = sail?.p.land === space && !target;
      const caption = space === 6 || space === 10 ? space + ' → 8' : labelSpace(space);
      const type = target ? 'available' : routeStop ? 'waypoint'
        : special || space === FINISH || space === 0 ? 'marked' : 'space';
      piece('space_' + space, type, position, undefined, caption);
      label('number_' + space, caption, position.x - 34, position.y - 30, 16, '#f2fcf8');
    }
    view.scores.forEach((space, seat) => {
      piece('ship_' + seat, 'ship_' + seat, shipPosition(space, seat), String(seat + 1),
        t('ship_at', {name: name(seat), space: labelSpace(space)}), space === 0 ? 0.66 : 1);
      const x = 32 + (seat % 2) * 204;
      const y = 416 + Math.floor(seat / 2) * 29;
      piece('key_' + seat, 'ship_' + seat, {x, y: y + 10}, String(seat + 1), name(seat));
      const isViewer = seat === state.my_player_index;
      label('captain_' + seat, trim(isViewer ? t('player_you', {name: name(seat)}) : name(seat), 19),
        x + 19, y, 17, SEAT_COLORS[seat]);
    });

    if (roll) scene.controls.push({id: 'roll', kind: 'button', label: t('roll')});
    if (sail) {
      scene.targets.push({id: 'sail', board: BOARD, position: spacePosition(sail.p.to),
        color: '#00000000', aria_label: t('sail_prompt', {space: labelSpace(sail.p.to)}),
        hit_area: {x: -45, y: -34, width: 90, height: 68}});
    }
    const action = event?.type === 'tap' ? {roll, sail}[event.id] : null;
    return {scene, ...(action?.move ? {make_move: action.move} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last;
    if (last?.from === undefined) return [];
    const waypoints = points => points.map(position => ({board: BOARD, position}));
    const route = [shipPosition(last.from, last.seat)];
    for (let space = last.from + 1; space < last.land; space++) route.push(spacePosition(space));
    if (last.land !== last.to) route.push(shipPosition(last.land, last.seat));
    route.push(shipPosition(last.to, last.seat));
    return [{piece_id: 'ship_' + last.seat, path: waypoints(route)},
      ...last.bumped.map(seat => ({piece_id: 'ship_' + seat,
        path: waypoints([shipPosition(last.to, seat), shipPosition(0, seat)])}))];
  }
};
