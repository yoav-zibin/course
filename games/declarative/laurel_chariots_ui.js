const LAP_LENGTH = 24;
const BOX_LANE = 3;
const column = progress => progress % LAP_LENGTH;

function point(progress, lane) {
  if (progress < 0) return [112 + progress * 43, 242 - lane * 40];
  const col = column(progress);
  return col < 12 ? [128 + col * 46, 242 - lane * 40]
                  : [128 + (23 - col) * 46, 325 + lane * 40];
}

function renderRace({ view, players, acting_for_player_index: actor, move_count: count, status, replay, strings }, event, previous) {
  const t = (key, args = {}) => (strings?.[key] ?? WORDS[key])
    .replace(/\{(\w+)\}/g, (_, arg) => args[arg] ?? '');
  const names = players.map(player => Array.from(player.name).slice(0, 14).join(''));
  const seat = view.my_seat;
  const turn = view.to_move;
  const active = status === 'ongoing' && !replay && actor != null && actor === turn && actor === seat;
  const hand = (seat == null ? null : view.cars[seat]?.hand) ?? [];
  const legal = active ? view.moves : [];
  const playable = new Set(legal.map(move => move.card));
  const tap = event?.type === 'tap' ? event.id : '';
  const key = count + ':' + actor;
  let selected = active && previous?.key === key && playable.has(previous.card) ? previous.card : null;
  const picked = /^race_card_([1-6])$/.exec(tap);
  if (picked && playable.has(+picked[1])) selected = selected === +picked[1] ? null : +picked[1];
  const destinations = legal.filter(move => move.card === selected);
  const goal = view.lap * view.laps;

  const scene = { pieces: [], labels: [], paths: [], targets: [], controls: [] };
  const actions = new Map();
  const label = (id, text, x, y, font_size, color = '#fff1db') =>
    scene.labels.push({ id, text, x, y, font_size, color });
  const piece = (id, type, [x, y], text) =>
    scene.pieces.push({ id, type, text, board: 'main', position: { x, y }, actions: [] });
  const path = (id, points) => scene.paths.push({ id, points: points.map(([x, y]) => ({ x, y })), color: '#c9ac87', width: 3 });
  const button = (id, label, move, disabled = false) => {
    scene.controls.push({ id, kind: 'button', label, disabled });
    if (move) actions.set(id, move);
  };
  const target = (id, aria_label, [x, y], move) => {
    scene.targets.push({ id, aria_label, board: 'main', position: { x, y }, color: '#00000000',
      hit_area: { x: -22, y: -19, width: 44, height: 38 } });
    actions.set(id, move);
  };

  const statusText = view.over ? (view.winner == null ? t('nobody') : view.winner === seat ? t('you_win')
    : t('player_wins', { name: names[view.winner] }))
    : active ? t(selected == null ? 'your_turn' : 'card_selected', { card: selected })
    : turn == null ? t('watching') : t('waiting', { name: names[turn] });
  label('title', t('title'), 20, 10, 33);
  message('status', statusText, 20, 53, 24, '#ffe09b');
  label('round', t('meta', { round: view.round, laps: view.laps }), 20, 105, 19);

  // Keep the grid outside the loop so a staged car never covers a racing car.
  path('right_bend', [[634, 242], [660, 242], [660, 325], [634, 325]]);
  path('left_bend', [[128, 325], [107, 325], [107, 242], [128, 242]]);
  label('forward_top', '→', 315, 263, 29);
  label('forward_bottom', '←', 315, 287, 29);
  label('grid', t('grid'), 18, 265, 17);
  label('box', t('emperor_box'), 292, 125, 20);
  label('line', t('start_finish'), 117, 269, 17);
  for (let progress = -2; progress < view.lap; progress++) {
    for (let lane = 0; lane <= BOX_LANE; lane++) {
      const open = progress < 0 ? lane < BOX_LANE
        : lane === BOX_LANE ? view.box.includes(progress) : Boolean(view.open[progress] & (1 << lane));
      if (!open) continue;
      const move = destinations.find(choice => choice.to < goal &&
        column(choice.to) === progress && choice.lane === lane);
      const type = move ? 'track_active' : lane === BOX_LANE ? 'box' :
        progress < 0 ? 'grid' : progress === 0 ? 'finish_line' : progress % 2 ? 'track_light' : 'track_dark';
      const position = point(progress, lane);
      piece('track_' + progress + '_' + lane, type, position,
        progress >= 0 && lane === 0 ? String(progress + 1) : undefined);
      if (move) {
        const caption = progress < 0 ? t('grid') + ' · ' + t('destination_lane', { lane: lane + 1 })
          : t(lane === BOX_LANE ? 'emperor_box' : 'square', { col: progress + 1, lane: lane + 1 });
        target('race_lane_' + lane, move.salutes ? t('salute_destination', { destination: caption }) : caption,
          position, { card: move.card, lane });
      }
    }
  }

  for (const [i, car] of view.cars.entries()) {
    const marker = String(i + 1);
    if (car.status === 'racing') {
      piece('car_' + i, 'team_' + i, point(car.progress, car.lane), marker);
      if (!view.over && turn === i) {
        const [x, y] = point(car.progress, car.lane);
        piece('turn_marker', 'turn_marker', [x + 15, y - 14]);
      }
    }
    const x = 26 + i % 2 * 326;
    const y = 433 + Math.floor(i / 2) * 53;
    piece('seat_' + i, 'team_' + i, [x + 14, y + 13], marker);
    label('driver_' + i, i === seat ? t('your_driver', { name: names[i] }) : names[i],
      x + 35, y, 20, i === turn ? '#ffe09b' : '#fff1db');
    const category = car.status === 'racing' ? car.saluted ? 'standing_saluted' : 'standing_racing'
      : car.status === 'finished' ? 'chip_finished' : 'chip_out';
    const lap = Math.min(view.laps, 1 + Math.floor(Math.max(0, car.progress) / view.lap));
    label('standing_' + i, t(category, { name: names[i], lap, cards: car.cards_left }), x + 35, y + 24, 16);
  }

  const last = view.log[0];
  if (last) {
    const feedback = last.event === 'move' && last.salutes ? 'salute' : last.event;
    message('last_move', t('ev_' + feedback, { name: names[last.seat], card: last.card }), 20, 595, 22);
  }
  if (!view.over && hand.length) {
    label('hand', t('hand_label') + ' · ' + hand.join('  '), 20, last ? 650 : 595, 23);
  }

  if (active) {
    if (!legal.length) {
      button('pass', t('pass_discard', { card: Math.max(...hand) }), { pass: true });
      message('hint', t('no_move'), 20, 682, 20);
    } else {
      for (const card of new Set(hand)) {
        button('race_card_' + card, t(card === selected ? 'selected_card_button' : 'card_button', { card }),
          null, !playable.has(card));
      }
      for (const move of destinations) {
        const lane = move.lane + 1;
        const caption = move.to >= goal ? t(view.cars[seat].saluted ? 'finish_lane' : 'finish_out', { lane })
          : move.lane === BOX_LANE ? t('emperor_box')
          : t(move.salutes ? 'salute_lane' : 'destination_lane', { lane });
        button((move.to >= goal ? 'race_lane_' : 'race_button_') + move.lane,
          caption, { card: move.card, lane: move.lane });
      }
      const progress = view.cars[seat].progress;
      const leading = view.cars.every((car, i) => i === seat || car.status !== 'racing' || progress > car.progress);
      if (hand.includes(6) && leading) message('hint', t('leader_hint'), 20, 682, 20);
    }
  }
  const move = actions.get(tap);
  return { scene, local_state: { key, card: selected }, ...(move ? { make_move: move } : {}) };

  function message(id, text, x, y, size, color) {
    // SVG labels are single lines. Split localized feedback at word boundaries
    // where possible and at characters in languages that do not use spaces.
    const lines = [];
    let line = '';
    const limit = Math.floor((660 - x) / (size * .61));
    for (const word of text.match(/[^\s]+\s*/gu) ?? []) {
      if (line && line.length + word.length > limit) {
        lines.push(line.trimEnd());
        line = '';
      }
      line += word;
      while (line.length > limit) {
        lines.push(line.slice(0, limit).trimEnd());
        line = line.slice(limit);
      }
    }
    if (line) lines.push(line.trimEnd());
    lines.forEach((part, i) => label(i ? id + '_' + i : id, part, x, y + size * i, size, color));
  }
}

const gameUI = {
  reduce(message, previous) {
    return message.type === 'ui_event'
      ? renderRace(message.state_changed, message.event, previous)
      : renderRace(message, null, previous);
  },
};
