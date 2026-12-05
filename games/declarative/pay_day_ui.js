const COLORS = ['#ffd993', '#a6d5ef', '#dfc8fa', '#ffc3b6'];
const DAY_MARKS = {bill: '−', windfall: '+', deal: '*'};
const TRACK = Array.from({length: 32}, (_, day) => {
  const row = Math.floor(day / 8);
  const col = day % 8;
  return {x: 33 + (row % 2 ? 7 - col : col) * 51, y: 169 + row * 58};
});

function pawnPosition(day, seat) {
  const {x, y} = TRACK[day];
  return {x: x - 19.5 + seat * 13, y: y + 16};
}

function shortName(name) {
  let width = 0;
  const letters = Array.from(name);
  for (const [index, letter] of letters.entries()) {
    width += letter.codePointAt(0) >= 0x2e80 ? 2 : 1;
    if (width > 13) return letters.slice(0, index).join('') + '…';
  }
  return name;
}

function dayKind(day) {
  if (day === 0 || day === 31) return 'endpoint';
  return ['quiet', 'bill', 'windfall', 'deal', 'bill', 'quiet'][day % 6];
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const names = state.players.map(player => player.name);
    const over = view.over || state.status === 'over';
    const roll = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.seat && view.options.find(move => move.go);
    const scene = {labels: [], pieces: [], controls: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#fff4e3') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, text, extra = {}) =>
      scene.pieces.push({id, type, position, text, board: 'main', actions: [], ...extra});

    let status = t(roll ? 'turn_now' : 'turn_for', {name: shortName(names[view.seat])});
    if (view.over) {
      status = view.draw ? t('draw') : t('wins', {name: shortName(names[view.winner])});
    } else if (over) {
      const reason = state.end_reason;
      const resigned = reason === 'player_left' && state.local_play_mode === 'computer';
      status = t(resigned ? 'resigned' : reason === 'timed_out' ? 'timed_out' : 'match_ended');
    }
    label('status', status, 13, 10, 24);

    const last = view.last_move;
    if (last) {
      const day = view.pos[last.seat];
      const kind = day === 31 ? 'salary' : dayKind(day);
      piece('die', 'die', {x: 31, y: 74}, '', {
        die_value: last.roll,
        aria_label: t('die_result', {n: last.roll}),
        animation: {kind: 'roll', key: 'roll_' + view.plies_left},
      });
      label('last_roll', t('rolled', {name: shortName(names[last.seat]), n: last.roll}),
        59, 44, 20, COLORS[last.seat]);
      const event = kind === 'deal' && last.cash_delta === 0 ? 'missed_deal' : kind + '_result';
      label('last_result', t(event, {day, amount: Math.abs(last.cash_delta)}), 59, 73, 18);
    } else if (!over) {
      label('goal', t('goal'), 13, 48, 20);
      label('start', t('start'), 13, 77, 18);
    }

    const finishedMonth = view.done.every(Boolean);
    if (view.over) label('finish', t(finishedMonth ? 'month_over' : 'turn_limit'), 13, 108, 18);
    else {
      for (const [i, kind] of ['bill', 'windfall', 'deal', 'endpoint'].entries()) {
        const x = 16 + i * 101;
        piece('key_' + kind, kind + '_key', {x, y: 122}, DAY_MARKS[kind] || '');
        label('legend_' + kind, t(kind + '_key'), x + 11, 108, 18);
      }
    }

    scene.paths.push({id: 'route', points: TRACK, color: '#b3bb9e', width: 4});
    for (const [day, point] of TRACK.entries()) {
      const kind = dayKind(day);
      const dayLabel = day === 0 ? t('start_day') : day === 31 ? t('pay_day') : t('day', {day});
      piece('day_' + day, kind, point, String(day) + (DAY_MARKS[kind] || ''), {
        selected: last != null && view.pos[last.seat] === day,
        aria_label: kind === 'endpoint' || kind === 'quiet' ? dayLabel :
          t('day_event', {day, event: t(kind + '_key')}),
      });
    }

    view.pos.forEach((day, seat) => {
      const position = pawnPosition(day, seat);
      const dayLabel = day === 0 ? t('start_day') : day === 31 ? t('pay_day') : t('day', {day});
      piece('pawn_' + seat, 'pawn_' + seat, position, String(seat + 1), {
        aria_label: t('position', {name: names[seat], location: dayLabel}),
      });
      const x = 17 + (seat % 2) * 204;
      const y = 385 + Math.floor(seat / 2) * 61;
      piece('seat_' + seat, 'seat_' + seat, {x: x + 9, y: y + 14}, String(seat + 1));
      label('player_' + seat, shortName(names[seat]), x + 25, y, 21, COLORS[seat]);
      label('wallet_' + seat, t('wallet', {cash: view.cash[seat], location: dayLabel}),
        x + 25, y + 27, 18);
    });

    if (roll) scene.controls.push({id: 'roll', kind: 'button', label: t('go_word')});
    const event = message.event;
    return {scene, ...(roll && event?.type === 'tap' && event.id === 'roll' ? {make_move: roll} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return [];
    const distance = view.pos[last.seat] - last.from;
    return [{
      piece_id: 'pawn_' + last.seat,
      duration_ms: distance * 100,
      path: Array.from({length: distance + 1}, (_, offset) => ({
        board: 'main', position: pawnPosition(last.from + offset, last.seat),
      })),
    }];
  },
};
