const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg] ?? ''));
    const active = state.status === 'ongoing' && state.acting_for_player_index === view.seat && !state.replay;
    const options = active ? view.options ?? (view.legal.length ? view.legal : [{pass: true}]) : [];
    const key = (state.move_count ?? view.plies_left) + ':' + view.seat;
    let selected = active && previous?.key === key ? previous.origin : null;
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const moves = new Map();
    const origins = new Set(options.filter(option => option.from !== undefined).map(option => option.from));
    const toPoint = (seat, progress) => progress < 0 ? BOARD.points + seat :
      progress === BOARD.points ? BOARD.points + 2 + seat :
      BOARD.absolute || seat === 0 ? progress : BOARD.points - 1 - progress;
    const at = point => {
      const track = Math.floor(point / 12);
      const lane = point % 12;
      return {x: 49 + 48 * (track % 2 ? 11 - lane : lane), y: 214 + 96 * track};
    };
    const originName = point => point === -2 ? t('reserve_word') : point === -1 ? t('bar_word') :
      String(toPoint(view.seat, point) + 1);
    const destName = point => point === BOARD.points ? t('off_word') : originName(point);
    const names = [0, 1].map(seat => Array.from(state.players[seat]?.name || String(seat + 1)).slice(0, 15).join(''));
    const label = (id, text, x, y, font_size, color = '#fff5de') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, text) =>
      scene.pieces.push({id, type, board: 'frame', position, text, actions: []});
    const control = (id, label, move) => {
      scene.controls.push({id, kind: 'button', label});
      moves.set(id, move);
    };
    if (event?.type === 'tap' && event.id.startsWith('race_from_')) {
      const origin = Number(event.id.slice('race_from_'.length));
      if (origins.has(origin)) selected = selected === origin ? null : origin;
    }
    const highlights = (id, position, aria_label) => scene.targets.push({
      id, board: 'frame', position, aria_label, color: '#f1c783',
      hit_area: {x: -20, y: -28, width: 40, height: 56},
    });
    label('title', t('title'), 24, 18, 28);
    const winner = view.winner ?? (view.winners?.length === 1 ? view.winners[0] : null);
    label('status', view.over ? view.draw || winner == null ? t('draw') :
      t('wins', {name: names[winner], score: view.score}) : active ? t('your_move') :
      t('waiting_for', {name: names[view.seat]}), 24, 56, 19, '#aedbce');
    [0, 1].forEach(seat => {
      const start = seat * 306;
      piece('seat_' + seat, 'checker_' + seat, {x: 40 + start, y: 114});
      label('name_' + seat, names[seat], 67 + start, 104, 19);
      if (view.reserve) {
        const position = {x: 258 + start, y: 114};
        piece('reserve_' + seat, 'well', position, String(view.reserve[seat]));
        label('reserve_label_' + seat, t('reserve_word'), position.x - 26, 137, 14);
      }
    });
    for (let point = 0; point < BOARD.points; point++) {
      const position = at(point);
      piece('point_' + point, point % 2 ? 'felt_light' : 'felt_dark', position);
      label('point_no_' + point, String(point + 1), position.x - (point >= 9 ? 10 : 5), position.y - 38, 15);
      [0, 1].forEach(seat => {
        const count = BOARD.absolute ? Math.max(0, view.board[point] * (seat ? -1 : 1)) :
          view.pos[seat][seat ? BOARD.points - 1 - point : point];
        if (count) {
          const top = Math.min(count, 3);
          for (let i = 0; i < top; i++) piece('checker_' + seat + '_' + point + '_' + i, 'checker_' + seat,
            {x: position.x, y: position.y + 14 - i * 9}, i === top - 1 && count > 1 ? String(count) : undefined);
        }
      });
    }
    const barAt = seat => ({x: 69 + 406 * seat, y: BOARD.bottom + 36});
    const offAt = seat => ({x: 138 + 408 * seat, y: BOARD.bottom + 36});
    const originAt = origin => origin === -2 ? {x: 258 + 306 * view.seat, y: 114} :
      origin === -1 ? barAt(view.seat) : at(toPoint(view.seat, origin));
    [0, 1].forEach(seat => {
      piece('bar_' + seat, 'well', barAt(seat), String(view.bar[seat]));
      label('bar_label_' + seat, t('bar_word'), barAt(seat).x - 17, BOARD.bottom + 62, 15);
      if (view.off) {
        piece('off_' + seat, 'well', offAt(seat), String(view.off[seat]));
        label('off_label_' + seat, t('off_word'), offAt(seat).x - 16, BOARD.bottom + 62, 15);
      }
    });
    view.dice.forEach((value, i) => scene.pieces.push({
      id: 'die_' + i, type: 'die', board: 'frame', position: {x: 222 + 53 * i, y: BOARD.bottom + 40},
      die_value: value, actions: [],
    }));
    const destinations = new Set(options.filter(move => move.from === selected).map(move => move.to));
    for (const origin of origins) {
      if (!destinations.has(origin)) highlights('race_from_' + origin,
        originAt(origin), originName(origin));
    }
    if (view.opening?.some(die => die !== null) && view.phase !== 'play') {
      label('opening', t('opening_result', {a: view.opening[0] ?? '—', b: view.opening[1] ?? '—'}),
        205, BOARD.bottom + 35, 16);
    }
    for (const move of options) {
      if (move.pass) control('pass', t('pass_word'), move);
      else if (move.prepare) control('prepare', t('prepare'), move);
      else if (move.roll) control('roll', t('roll'), move);
      else if (move.bonus) control('bonus_' + move.bonus, t('bonus_label', {n: move.bonus}), move);
      else if (move.from === selected) {
        const id = 'race_to_' + move.to + '_' + move.die;
        const label = t('move_label', {from: originName(move.from), to: destName(move.to), die: move.die});
        const ambiguous = options.some(other => other.from === move.from && other.to === move.to && other.die !== move.die);
        if (ambiguous) control(id, label, move);
        else {
          highlights(id, move.to === BOARD.points ? offAt(view.seat) : at(toPoint(view.seat, move.to)), label);
          moves.set(id, move);
        }
      }
    }
    const move = active && event?.type === 'tap' ? moves.get(event.id) : null;
    if (selected !== null && !move) {
      const position = originAt(selected);
      scene.paths = [{id: 'selected', points: [{x: position.x - 15, y: position.y + 28},
        {x: position.x + 15, y: position.y + 28}], width: 4, color: '#f1c783'}];
    }
    return {scene, local_state: {key, origin: selected}, ...(move ? {make_move: move} : {})};
  },
};
