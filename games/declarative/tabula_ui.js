const POINTS = 24;
const COLUMNS = 6;
const COLORS = ['#ffe1ab', '#9ce7dc'];

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg] ?? ''));
    const active = state.status === 'ongoing' && !view.over && !state.replay &&
      state.acting_for_player_index === view.seat;
    const options = active ? view.options : [];
    const key = state.move_count ?? view.plies_left;
    const origins = new Set(options.filter(option => option.from !== undefined).map(option => option.from));
    let selected = previous?.key === key && origins.has(previous.origin) ? previous.origin : null;
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const moves = new Map();
    const pointIndex = (seat, progress) => seat === 0 ? progress : POINTS - 1 - progress;
    const at = point => {
      const row = Math.floor(point / COLUMNS);
      const column = point % COLUMNS;
      return {x: 40 + 76 * (row % 2 ? COLUMNS - 1 - column : column), y: 144 + 60 * row};
    };
    const barAt = seat => ({x: 34 + 294 * seat, y: 381});
    const offAt = seat => ({x: 88 + 294 * seat, y: 381});
    function atProgress(seat, progress) {
      if (progress === -1) return barAt(seat);
      if (progress === POINTS) return offAt(seat);
      return at(pointIndex(seat, progress));
    }
    function pointName(seat, progress) {
      if (progress === -1) return t('bar_word');
      if (progress === POINTS) return t('off_word');
      return String(pointIndex(seat, progress) + 1);
    }
    const names = [0, 1].map(seat => {
      const name = state.players[seat]?.name || String(seat + 1);
      const chars = Array.from(name);
      return chars.length <= 11 ? name : chars.slice(0, 10).join('') + '…';
    });
    const label = (id, text, x, y, font_size, color = '#fff5de') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, text = undefined) =>
      scene.pieces.push({id, type, board: 'frame', position, text, actions: []});
    function target(id, progress, aria_label, color) {
      const tray = progress === -1 || progress === POINTS;
      scene.targets.push({id, board: 'frame', position: atProgress(view.seat, progress), aria_label, color,
        hit_area: tray ? {x: -25, y: -25, width: 50, height: 50}
          : {x: -37, y: -30, width: 74, height: 60}});
    }
    function control(id, label, move) {
      scene.controls.push({id, kind: 'button', label});
      moves.set(id, move);
    }
    if (event?.type === 'tap' && event.id.startsWith('race_from_')) {
      const origin = Number(event.id.slice('race_from_'.length));
      if (origins.has(origin)) selected = selected === origin ? null : origin;
    }

    const chosen = options.filter(move => move.from === selected);
    const bearOff = chosen.filter(move => move.to === POINTS);
    const pass = options.find(move => move.pass);
    const status = view.over
      ? view.winner == null ? t('draw') : t('wins', {name: names[view.winner]})
      : t('turn', {name: names[view.seat]});
    label('status', status, 14, 10, 24, view.draw ? '#fff5de' : COLORS[view.winner ?? view.seat]);

    if (active) {
      const prompt = pass ? 'prompt_pass' : bearOff.length > 1 ? 'prompt_die'
        : selected !== null ? 'prompt_target' : view.bar[view.seat] ? 'prompt_bar' : 'prompt_piece';
      label('prompt', t(prompt), 14, 39, 19);
    }
    const last = view.last_move;
    if (last) {
      const values = {name: names[last.seat]};
      if (!last.pass) Object.assign(values, {
        from: pointName(last.seat, last.from), to: pointName(last.seat, last.to), die: last.die,
      });
      const summary = last.pass ? 'last_pass' : last.hit ? 'last_hit' : 'last_step';
      label('last', t(summary, values), 14, active ? 65 : 39, 17, '#f0d5bc');
    }
    [0, 1].forEach(seat => {
      const x = 25 + 228 * seat;
      piece('seat_' + seat, 'checker_' + seat, {x, y: 97});
      label('name_' + seat, names[seat], x + 18, 90, 16, COLORS[seat]);
      label('route_' + seat, seat ? '24 → 1' : '1 → 24', x + 148, 90, 15, COLORS[seat]);
    });
    for (let point = 0; point < POINTS; point++) {
      const position = at(point);
      piece('point_' + point, point < 6 ? 'home_teal' : point >= 18 ? 'home_gold' : 'track', position);
      label('point_no_' + point, String(point + 1), position.x - 30, position.y - 23, 17);
      [0, 1].forEach(seat => {
        const count = view.pos[seat][pointIndex(seat, point)];
        if (count) piece('checker_' + seat + '_' + point, 'checker_' + seat,
          {x: position.x + 9, y: position.y + 4}, String(count));
      });
    }
    [0, 1].forEach(seat => {
      piece('bar_' + seat, 'well_' + seat, barAt(seat), String(view.bar[seat]));
      piece('off_' + seat, 'well_' + seat, offAt(seat), String(view.off[seat]));
      label('bar_label_' + seat, t('bar_word'), barAt(seat).x - 18, 405, 17, COLORS[seat]);
      label('off_label_' + seat, t('off_word'), offAt(seat).x - 18, 405, 17, COLORS[seat]);
    });
    view.dice.forEach((value, i) => scene.pieces.push({
      id: 'die_' + i, type: 'die', board: 'frame', position: {x: 165 + 44 * i, y: 381},
      die_value: value, actions: [],
    }));
    if (pass) control('pass', t('pass_word'), pass);
    const destinations = new Set(chosen.map(move => move.to));
    for (const origin of origins) {
      if (!destinations.has(origin)) target('race_from_' + origin, origin, pointName(view.seat, origin),
        origin === selected ? '#ffffff' : '#a5d4fb');
    }
    for (const move of chosen) {
      const id = 'race_to_' + move.to + '_' + move.die;
      const description = t('move_label', {from: pointName(view.seat, move.from),
        to: pointName(view.seat, move.to), die: move.die});
      if (move.to === POINTS && bearOff.length > 1) control(id, description, move);
      else {
        target(id, move.to, description, '#ffcc69');
        moves.set(id, move);
      }
    }
    if (selected !== null) {
      const position = atProgress(view.seat, selected);
      scene.paths.push({id: 'selected', points: [{x: position.x - 15, y: position.y + 22},
        {x: position.x + 15, y: position.y + 22}], width: 4, color: '#ffffff'});
    }
    const move = active && event?.type === 'tap' ? moves.get(event.id) : null;
    return {scene, local_state: {key, origin: move ? null : selected}, ...(move ? {make_move: move} : {})};
  },
};
