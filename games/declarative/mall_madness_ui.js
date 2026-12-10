const TRACK = [
  ...Array.from({length: 5}, (_, i) => ({x: 44 + 83 * i, y: 149})),
  ...Array.from({length: 4}, (_, i) => ({x: 376, y: 149 + 62 * (i + 1)})),
  ...Array.from({length: 4}, (_, i) => ({x: 293 - 83 * i, y: 397})),
  ...Array.from({length: 3}, (_, i) => ({x: 44, y: 335 - 62 * i})),
];
const COLORS = ['#ffd993', '#a6d5ef', '#d9c4f5', '#ffc3b6'];

function pawnPosition(space, seat) {
  return {x: TRACK[space].x - 27 + seat * 18, y: TRACK[space].y + 19};
}

function shortName(name, width) {
  const letters = Array.from(name);
  let used = 0;
  for (const [index, letter] of letters.entries()) {
    used += letter.codePointAt(0) >= 0x2e80 ? 2 : 1;
    if (used > width) return letters.slice(0, index).join('') + '…';
  }
  return name;
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const names = state.players.map(player => player.name);
    const name = seat => shortName(names[seat], 15);
    const over = view.over || state.status === 'over';
    const roll = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.seat && view.options.find(move => move.go);
    const scene = {labels: [], pieces: [], controls: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#fff4e3') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, text, extra = {}) =>
      scene.pieces.push({id, type, position, text, board: 'main', actions: [], ...extra});

    let status = t('turn_for', {name: name(view.seat)});
    if (view.over) status = view.winner === null ? t('draw') : t('wins', {name: name(view.winner)});
    else if (roll) status = t('your_turn', {name: name(view.seat)});
    if (!over || view.over) label('status', status, 16, 11, 24);

    const last = view.last_move;
    if (last) {
      const space = view.pos[last.seat];
      piece('die', 'die', {x: 37, y: 78}, '', {
        die_value: last.roll,
        aria_label: t('die_result', {n: last.roll}),
        animation: {kind: 'roll', key: 'roll_' + view.plies_left},
      });
      label('last_roll', t('rolled', {name: name(last.seat), n: last.roll}), 66, 47, 21, COLORS[last.seat]);
      const detail = last.home ? t('reached_home') : last.paid ?
        t('bought', {space, price: last.paid}) : t('arrived', {space});
      label('last_result', detail, 66, 77, 18);
    } else if (!over) {
      label('start', t('start'), 16, 52, 19);
    }
    if (view.over && !last?.home && view.plies_left === 0) {
      label('limit', t('turn_limit'), 16, 102, 17, '#f2d69d');
    }

    scene.paths.push({id: 'loop', points: [...TRACK, TRACK[0]], color: '#8da79f', width: 4});
    for (const [space, point] of TRACK.entries()) {
      const onList = view.left.includes(space);
      const type = onList ? 'listed' : space === 0 ? 'entrance' : 'store';
      piece('space_' + space, type, {x: point.x, y: point.y - 6}, String(space), {
        aria_label: space === 0 ? t('entrance') : t('store_number', {space}),
      });
    }
    view.pos.forEach((space, seat) => {
      piece('pawn_' + seat, 'pawn_' + seat, pawnPosition(space, seat), String(seat + 1), {
        aria_label: t('position', {name: names[seat], space}),
      });
    });

    label('entrance_key', t('entrance'), 110, 202, 21);
    label('goal', t('goal'), 110, 231, 19);
    label('finish_goal', t('finish_goal'), 110, 256, 18);
    if (view.your_seat >= 0) {
      label('list_heading', t('list_heading'), 110, 299, 18, '#ffd993');
      label('list', view.left.length ? view.left.join('  ·  ') : t('list_complete'), 110, 327, 21, '#ffd993');
    }

    names.forEach((player, seat) => {
      const x = 16 + (seat % 2) * 203;
      const y = 436 + Math.floor(seat / 2) * 50;
      const current = over ? view.winner === seat : view.seat === seat;
      piece('seat_' + seat, 'pawn_' + seat, {x: x + 8, y: y + 12}, String(seat + 1));
      label('name_' + seat, shortName(player, 12), x + 23, y, 20, COLORS[seat]);
      label('score_' + seat, t('progress', {cash: view.cash[seat], n: view.left_counts[seat]}),
        x + 23, y + 23, 17, current ? '#fff4e3' : '#c9ded6');
    });

    if (roll) scene.controls.push({id: 'roll', kind: 'button', label: t('go_word')});
    const event = message.event;
    return {scene, ...(roll && event?.type === 'tap' && event.id === 'roll' ? {make_move: roll} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return [];
    return [{
      piece_id: 'pawn_' + last.seat,
      duration_ms: last.roll * 105,
      path: Array.from({length: last.roll + 1}, (_, offset) => ({
        board: 'main', position: pawnPosition((last.from + offset) % TRACK.length, last.seat),
      })),
    }];
  },
};
