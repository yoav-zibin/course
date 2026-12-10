const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
    const active = state.status === 'ongoing' && state.acting_for_player_index === view.seat && !state.replay;
    const options = active ? view.options : [];
    const origins = new Set(options.filter(move => move.from !== undefined).map(move => move.from));
    const key = state.move_count ?? view.plies_left;
    let selected = previous?.key === key && origins.has(previous.origin) ? previous.origin : null;
    if (event?.type === 'tap' && event.id.startsWith('race_from_')) {
      const origin = Number(event.id.slice('race_from_'.length));
      if (origins.has(origin)) selected = origin === selected ? null : origin;
    }

    const selectedMoves = options.filter(move => move.from !== undefined && move.from === selected);
    const sameDestination = (move) => selectedMoves.some(other => other.to === move.to && other.die !== move.die);
    const needsDieChoice = selectedMoves.length > 0 && selectedMoves.every(sameDestination);
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const moves = new Map();
    const colors = ['#ffe1ab', '#91d7ce'];
    const names = [0, 1].map(seat => Array.from(state.players[seat]?.name || String(seat + 1)).slice(0, 15).join(''));
    const label = (id, text, x, y, font_size = 15, color = '#fff5de') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, text, style = {}) =>
      scene.pieces.push({id, type, board: 'table', position, text, actions: [], ...style});
    const target = (id, position, aria_label, color, height = 54) =>
      scene.targets.push({id, board: 'table', position, aria_label, color,
        hit_area: {x: -15, y: -height / 2, width: 30, height}});
    const control = (id, label, move) => {
      scene.controls.push({id, kind: 'button', label});
      moves.set(id, move);
    };
    const pointNumber = (seat, point) => (seat === 0 ? point + 1 : 24 - point);
    const spot = (seat, point) => {
      const y = seat === 0 ? 101 : 342;
      if (point === -2) return {x: 239, y};
      if (point === -1) return {x: 294, y};
      if (point === 24) return {x: 349, y};
      const p = pointNumber(seat, point);
      return {x: 22 + 30.9 * (p <= 12 ? p - 1 : 24 - p), y: p <= 12 ? 180 : 255};
    };
    const spotName = (seat, point) => point === -2 ? t('reserve_word') :
      point === -1 ? t('bar_word') : point === 24 ? t('off_word') : String(pointNumber(seat, point));
    const mark = (id, pos, color, offset) => scene.paths.push({
      id, color, width: 4, points: [{x: pos.x - 10, y: pos.y + offset}, {x: pos.x + 10, y: pos.y + offset}],
    });

    const turnName = names[view.seat];
    const status = view.over ? view.draw ? t('draw') : t('wins', {name: names[view.winner], score: view.score}) :
      t('turn_label', {name: turnName});
    label('status', status, 13, 9, view.draw ? 15 : 21, view.over ? '#fff5de' : colors[view.seat]);
    let hint;
    if (state.replay) hint = t('replay', {index: state.replay.index, total: state.replay.total});
    else if (!view.over) {
      if (view.phase === 'ready') hint = t('start_prompt');
      else if (view.phase === 'opening') hint = t('one_die');
      else if (view.phase === 'roll') hint = t('two_dice');
      else if (view.phase === 'bonus') hint = t('choose_prompt');
      else if (view.options.some(move => move.pass)) hint = t('blocked_prompt');
      else if (view.bar[view.seat] && selected === null) hint = t('bar_prompt');
      else if (needsDieChoice) hint = t('choose_die');
      else hint = selected === null ? t('source_prompt') : t('destination_prompt');
    }
    if (hint) label('prompt', hint, 13, 39, 16);

    for (const seat of [0, 1]) {
      const y = spot(seat, -2).y;
      piece('seat_' + seat, 'checker_' + seat, {x: 26, y});
      label('seat_name_' + seat, names[seat], 48, y - 11, 17, colors[seat]);
      label('direction_' + seat, seat === 0 ? '1 → 24' : '24 → 1', 48, y + 10, 13, colors[seat]);
      for (const [point, name, counts] of [[-2, 'reserve', view.reserve], [-1, 'bar', view.bar], [24, 'off', view.off]]) {
        const position = spot(seat, point);
        piece(name + '_' + seat, 'well', position, String(counts[seat]));
        label(name + '_label_' + seat, t(name + '_word'), position.x - 22, y - 35, 12);
      }
    }
    for (let point = 0; point < 24; point++) {
      const pos = spot(0, point);
      piece('point_' + point, point % 2 ? 'felt_light' : 'felt_dark', pos);
      label('point_no_' + point, String(point + 1), pos.x - (point >= 9 ? 8 : 4), pos.y + (point < 12 ? -48 : 29), 14);
      const first = view.pos[0][point], second = view.pos[1][23 - point];
      const seat = first ? 0 : 1;
      const count = first || second;
      if (count) piece('checker_' + seat + '_' + point, 'checker_' + seat, pos, count > 1 ? String(count) : undefined, {
        aria_label: t('point_label', {point: point + 1, name0: names[0], count0: first, name1: names[1], count1: second}),
      });
    }
    view.dice.forEach((value, i) =>
      piece('die_' + i, 'die', {x: 127 + 43 * i, y: 392}, undefined, {die_value: value}));
    if (view.opening.some(value => value !== null) && ['opening', 'roll'].includes(view.phase)) {
      label('opening', t('opening_result', {a: view.opening[0] ?? '—', b: view.opening[1] ?? '—'}), 13, 382, 16);
    }
    if (view.last_move) {
      const {seat, from, to, die} = view.last_move;
      const pos = spot(seat, to);
      const text = t(view.last_move.hit ? 'last_hit' : 'last_step', {
        name: names[seat], from: spotName(seat, from), to: spotName(seat, to), die,
      });
      mark('last_source', spot(seat, from), colors[seat], -20);
      mark('last_destination', pos, colors[seat], -20);
      label('last_move', text, 13, 424, 15, colors[seat]);
    }

    const destinations = new Set(selectedMoves.map(move => move.to));
    for (const from of origins) {
      if (!destinations.has(from)) target('race_from_' + from, spot(view.seat, from),
        t('source_label', {point: spotName(view.seat, from)}), '#f1c783', from < 0 ? 34 : 54);
    }
    if (selected !== null) mark('selected', spot(view.seat, selected), '#ffffff', 20);
    for (const move of selectedMoves) {
      const id = 'race_to_' + move.to + '_' + move.die;
      const description = t('move_label', {
        from: spotName(view.seat, move.from), to: spotName(view.seat, move.to), die: move.die,
      });
      if (sameDestination(move)) control(id, description, move);
      else {
        target(id, spot(view.seat, move.to), description, '#7ee6bf', move.to === 24 ? 34 : 54);
        moves.set(id, move);
      }
    }
    for (const move of options) {
      if (move.prepare) control('prepare', t('prepare'), move);
      else if (move.roll) control('roll', t(view.phase === 'opening' ? 'one_die' : 'roll'), move);
      else if (move.pass) control('pass', t('pass_word'), move);
      else if (move.bonus) control('bonus_' + move.bonus, t('bonus_label', {n: move.bonus}), move);
    }
    const move = active && event?.type === 'tap' ? moves.get(event.id) : undefined;
    return {scene, local_state: {key, origin: move ? null : selected}, ...(move ? {make_move: move} : {})};
  },
};
