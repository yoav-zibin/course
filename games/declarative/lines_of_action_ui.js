const SQUARE = 50;
const FILES = 'abcdefgh';
const MARKS = ['', '●', '◆'];
const ACCENT = '#ffe196';

function position(cell) {
  return {x: 41 + SQUARE * (cell % 8), y: 108 + SQUARE * Math.floor(cell / 8)};
}

function coordinate(cell) {
  return FILES[cell % 8] + (8 - Math.floor(cell / 8));
}

function checkerId(cell, side) {
  return 'checker_' + side + '_' + cell;
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state;
    const t = (key, args = {}) =>
      state.strings[key].replace(/\{(\w+)\}/g, (token, name) => String(args[name] ?? token));
    const done = view.over || state.status === 'over';
    const seat = state.acting_for_player_index;
    const active = !done && !state.replay && state.status === 'ongoing' &&
      seat === view.seat && state.turn_of_player_indices?.includes(seat);
    const options = active ? view.options : [];
    const sources = new Set(options.map(move => move.from));
    const local = {turn: state.move_count, seat, from: null};
    if (local.turn === previous?.turn && seat === previous?.seat && sources.has(previous.from)) {
      local.from = previous.from;
    }

    const tap = message.event?.type === 'tap' ? message.event.id : '';
    const target = /^(source|to)_(\d+)$/.exec(tap);
    const cell = Number(target?.[2]);
    if (target?.[1] === 'source' && sources.has(cell)) local.from = cell === local.from ? null : cell;
    const makeMove = target?.[1] === 'to'
      ? options.find(move => move.from === local.from && move.to === cell) : undefined;
    const destinations = new Set(options.filter(move => move.from === local.from).map(move => move.to));
    const scene = {pieces: [], targets: [], labels: [], paths: [], controls: []};
    const rtl = state.direction === 'rtl';
    const label = (id, text, x, y, font_size, color = '#fff8eb') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const caption = (id, content, y, size, color) =>
      label(id, content, rtl ? 417 : 15, y, size, color);
    const piece = (id, type, cell, text) => {
      scene.pieces.push({id, type, board: 'board', position: position(cell), text, actions: []});
    };
    const name = index => {
      const chars = Array.from(state.players?.[index]?.name || '');
      return chars.length > 18 ? chars.slice(0, 17).join('') + '…' : chars.join('');
    };
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const status = done
      ? view.draw ? t('board_draw') : view.winner == null ? t('board_finished')
        : t('board_wins', {name: name(view.winner) || MARKS[view.winner + 1]})
      : state.replay ? t('history')
        : active ? t('your_side', {mark: MARKS[seat + 1]})
          : t('other_side', {name: name(turn) || MARKS[turn + 1], mark: MARKS[turn + 1]});
    caption('status', status, 11, 23, ACCENT);

    const last = view.last_move;
    if (last) {
      caption('last', t(last.captured ? 'capture_feedback' : 'move_feedback', {
        mark: MARKS[last.seat + 1], from: coordinate(last.from), to: coordinate(last.to)
      }), 44, 19);
    } else {
      caption('goal', t('goal'), 44, 19);
    }

    if (active) {
      caption('hint', local.from == null ? t('pick_piece') : t('pick_destination'), 513, 19);
    } else if (view.end_reason) {
      caption('result', t(view.end_reason), 513, 19);
    }

    for (let index = 0; index < 8; index++) {
      label('file_' + index, FILES[index], position(index).x + (rtl ? 4 : -4), 487, 15);
      label('rank_' + index, String(8 - index), rtl ? 12 : 5, position(8 * index).y - 10, 15);
    }

    view.board.forEach((side, index) => {
      const dark = (index + Math.floor(index / 8)) % 2;
      const previousSquare = last?.from === index || last?.to === index;
      piece('square_' + index, previousSquare ? 'last' : dark ? 'dark' : 'light', index);
      if (done && view.end_reason === 'connected' && side === view.winner + 1) {
        piece('win_' + index, 'win', index);
      }
      if (sources.has(index)) {
        piece('source_mark_' + index, index === local.from ? 'selected' : 'source', index);
      }
      if (side) piece(checkerId(index, side), side === 1 ? 'first' : 'second', index, MARKS[side]);
      if (destinations.has(index)) {
        piece('option_' + index, side ? 'capture' : 'destination', index, side ? '×' : undefined);
      }
      if (sources.has(index) || destinations.has(index)) {
        const from = sources.has(index);
        const key = from ? index === local.from ? 'deselect_square' : 'select_square'
          : side ? 'capture_square' : 'move_square';
        scene.targets.push({
          id: (from ? 'source_' : 'to_') + index, board: 'board', position: position(index),
          hit_area: {x: -25, y: -25, width: SQUARE, height: SQUARE},
          color: '#00000000', aria_label: t(key, {square: coordinate(index)})
        });
      }
    });
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return [];
    return [{
      piece_id: checkerId(last.to, last.seat + 1),
      path: [last.from, last.to].map(cell => ({board: 'board', position: position(cell)})),
      duration_ms: 240
    }];
  }
};
