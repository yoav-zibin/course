const FINISH = 16;
const COLORS = ['#ffcb72', '#9ce4df', '#bdd2ff', '#f1bede'];
const WAYPOINTS = {4: '+2', 8: '−3', 12: '+2'};

function square(index) {
  const row = Math.floor(index / 4);
  const column = row % 2 ? 3 - index % 4 : index % 4;
  return {x: 54 + 92 * column, y: 154 + 60 * row};
}

function truck(index, seat) {
  const {x, y} = square(index);
  return index === 0
    ? {x: x - 2 + (seat % 2) * 23, y: y - 12 + Math.floor(seat / 2) * 23}
    : {x: x + 18, y};
}

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const {view, players} = state;
    const t = (key, values = {}) =>
      (state.strings[key] ?? key).replace(/\{(\w+)\}/g, (token, arg) => String(values[arg] ?? token));
    const names = players.map(player => {
      const letters = Array.from(player.name);
      return letters.length > 14 ? letters.slice(0, 13).join('') + '…' : player.name;
    });
    const turn = state.turn_of_player_indices || [];
    const done = view.over || state.status === 'over';
    const active = !done && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.cur && turn.includes(view.cur);
    const action = active ? view.legal[0] : null;
    const destination = action?.at?.[1];
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#f0f6f4') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, text, aria_label) =>
      scene.pieces.push({id, type, board: 'table', position, text, aria_label, actions: []});

    const winner = names[view.winners[0]];
    const heading = state.replay ? t('replay', state.replay)
      : done ? winner ? t('over_wins', {name: winner}) : t('over_none')
        : t(active ? 'race_your_turn' : 'race_turn', {name: names[view.cur] ?? '–'});
    label('turn', heading, 18, 14, 22);

    const last = view.last;
    if (last?.to != null && last.die) {
      label('feedback', t('race_moved', {name: names[last.seat], die: last.die, to: last.to}),
        18, 49, 17);
      const detail = last.landed !== last.to
        ? t(last.to > last.landed ? 'race_boost' : 'race_delay', {square: last.landed})
        : null;
      let y = 73;
      if (detail) {
        label('road_effect', detail, 18, y, 16, '#ffcb72');
        y += 19;
      }
      if (last.bumped.length) {
        label('bump', t('race_bumped', {seats: last.bumped.map(seat => seat + 1).join(', ')}),
          18, y, 16, '#ffcb72');
        y += 19;
      }
      if (last.die === 6 && !done) label('extra_roll', t('race_again'), 18, y, 16, '#ffcb72');
    } else if (last?.die) {
      label('feedback', t('race_rolled', {name: names[last.seat], die: last.die}), 18, 49, 17);
    } else {
      label('feedback', t('race_goal'), 18, 49, 17);
    }

    scene.paths.push({id: 'road', points: Array.from({length: FINISH + 1}, (_, index) => square(index)),
      width: 12, color: '#526a70'});
    for (let index = 0; index <= FINISH; index++) {
      const position = square(index);
      const endpoint = index === 0 || index === FINISH;
      const type = index === destination ? 'destination' : endpoint ? 'endpoint' : 'road_tile';
      const text = String(index);
      const aria = index === 0 ? t('race_start') : index === FINISH ? t('race_finish') : String(index);
      piece('square_' + index, type, position, undefined, aria);
      label('number_' + index, text, position.x - 27, position.y - 12, 20, '#15262d');
      if (WAYPOINTS[index]) {
        label('effect_' + index, WAYPOINTS[index], position.x - 27, position.y + 8, 13, '#15262d');
      }
    }

    view.scores.forEach((index, seat) => {
      const name = names[seat];
      piece('truck_' + seat, index === 0 ? 'start_truck_' + seat : 'truck_' + seat,
        truck(index, seat), String(seat + 1), name);
      const x = 110 + (seat % 2) * 135;
      const y = 381 + Math.floor(seat / 2) * 28;
      label('seat_' + seat, (seat + 1) + '  ' + name, x, y, 15, COLORS[seat]);
    });
    label('finish', t('race_finish'), 18, 427, 15);

    if (action?.move.roll) {
      scene.controls.push({id: 'roll', kind: 'button', label: t('race_roll')});
    } else if (destination != null) {
      const caption = t('race_drive', {to: destination});
      scene.controls.push({id: 'drive', kind: 'button', label: caption});
      scene.targets.push({id: 'landing', board: 'table', position: square(destination),
        aria_label: caption, color: '#ffd067', hit_area: {x: -36, y: -27, width: 72, height: 54}});
    }
    const tapped = event?.type === 'tap' ? event.id : null;
    const accepted = (action?.move.roll && tapped === 'roll') ||
      (destination != null && (tapped === 'drive' || tapped === 'landing'));
    return accepted ? {scene, make_move: action.move} : {scene};
  },

  getLastMoveAnimations(view) {
    const last = view.last;
    if (last?.from == null) return [];
    const point = position => ({board: 'table', position});
    const source = truck(last.from, last.seat);
    const stops = Array.from({length: last.landed - last.from},
      (_, offset) => truck(last.from + offset + 1, last.seat));
    if (last.to !== last.landed) stops.push(truck(last.to, last.seat));
    const moves = [{piece_id: 'truck_' + last.seat, path: [source, ...stops].map(point), duration_ms: 420}];
    for (const seat of last.bumped) {
      moves.push({piece_id: 'truck_' + seat,
        path: [truck(last.to, seat), truck(0, seat)].map(point), duration_ms: 300});
    }
    return moves;
  },
};
