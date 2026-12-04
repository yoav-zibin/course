const LENGTH = 32;
const CELL = 54;
const INSET = 12;
const TRACK_TOP = 118;
const SAFE = [0, 8, 16, 24];
const COLORS = ['#f2cb83', '#9cd7c1'];

function tile(index) {
  const offset = index % 8;
  const [col, row] = [[offset, 0], [8, offset], [8 - offset, 8], [0, 8 - offset]][Math.floor(index / 8)];
  return {x: INSET + (col + 0.5) * CELL, y: TRACK_TOP + (row + 0.5) * CELL};
}

function physical(seat, progress) {
  return (seat * 16 + progress) % LENGTH;
}

function tray(seat, index, finished) {
  return {x: 228 + 62 * index, y: 253 + seat * 178 + (finished ? 54 : 0)};
}

function pawnId(seat, index) {
  return `pawn_${seat}_${index}`;
}

function pawnPositions(rows) {
  const squares = new Map();
  const result = {};
  for (const [seat, row] of rows.entries()) {
    for (const [index, progress] of row.entries()) {
      const id = pawnId(seat, index);
      if (progress < 0 || progress === LENGTH) {
        result[id] = {position: tray(seat, index, progress === LENGTH), size: 'tray'};
      } else {
        const square = physical(seat, progress);
        if (!squares.has(square)) squares.set(square, []);
        squares.get(square).push(id);
      }
    }
  }
  for (const [square, ids] of squares) {
    const center = tile(square);
    const columns = Math.min(ids.length, ids.length > 4 ? 3 : 2);
    const rows = Math.ceil(ids.length / columns);
    ids.forEach((id, i) => {
      const row = Math.floor(i / columns);
      const column = i % columns;
      const rowSize = Math.min(columns, ids.length - row * columns);
      const gap = ids.length > 4 ? 17 : 25;
      result[id] = {
        position: {x: center.x + (column - (rowSize - 1) / 2) * gap,
          y: center.y + (row - (rows - 1) / 2) * gap},
        size: ids.length === 1 ? 'single' : ids.length > 4 ? 'dense' : 'stack',
      };
    });
  }
  return result;
}

function destination(seat, index, progress) {
  return progress === LENGTH
    ? {id: `home_${index}`, position: tray(seat, index, true)}
    : {id: `square_${physical(seat, progress)}`, position: tile(physical(seat, progress))};
}

const gameUI = {
  reduce(message, local) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const rows = view.pieces || [];
    const active = state.status === 'ongoing' && !view.over && !state.replay &&
      state.acting_for_player_index === view.seat && state.turn_of_player_indices?.includes(view.seat);
    const event = message.state_changed && active ? message.event : null;
    const options = active ? view.options || [] : [];
    const choices = new Map();
    for (const move of options) {
      if (move.pass) continue;
      const progress = rows[view.seat][move.piece] + view.die;
      choices.set(pawnId(view.seat, move.piece), {
        move, target: destination(view.seat, move.piece, progress), finished: progress === LENGTH,
      });
    }
    let selected = event && choices.has(local?.selected) ? local.selected : null;
    let move;
    if (event?.type === 'tap') {
      if (choices.has(event.id)) selected = selected === event.id ? null : event.id;
      else if (selected && choices.get(selected).target.id === event.id) move = choices.get(selected).move;
      else if (event.id === 'pass' && options.some(option => option.pass)) move = {pass: true};
      else selected = null;
    }
    if (event?.type === 'drop' && choices.get(event.piece_id)?.target.id === event.target_id) {
      move = choices.get(event.piece_id).move;
    }
    if (move) selected = null;

    const scene = {pieces: [], labels: [], controls: [], targets: []};
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const label = (id, value, x, y, font_size, color = '#fff4e1') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, position, board: 'race', actions: [], ...extra});
    const playerName = seat => {
      const name = [...(state.players?.[seat]?.name || String(seat + 1))];
      return name.length > 16 ? name.slice(0, 15).join('') + '…' : name.join('');
    };

    const over = view.over || state.status === 'over';
    if (rows.length) {
      const status = over
        ? view.winner == null ? text('board_draw') : text('board_wins', {name: playerName(view.winner)})
        : active ? text('board_turn') : text('seat_turn', {name: playerName(view.seat)});
      label('status', status, 15, 10, 30, over ? '#fff4e1' : COLORS[view.seat]);
      if (!over) {
        const bonus = view.last_move?.seat === view.seat;
        label('throw', text(bonus ? 'bonus_throw' : 'throw_label', {die: view.die}), 15, 49, 24);
      }
      const recent = view.last_move;
      if (recent) {
        const args = {name: playerName(recent.seat), pawn: recent.piece + 1, die: recent.die};
        const action = recent.piece === null ? 'passed' : recent.taken.length ? 'capture'
          : recent.to === LENGTH ? 'finished' : 'advanced';
        label('feedback', text(action, args), 15, over ? 52 : 84, 21, '#ded6d1');
      }
      if (over && view.plies_left === 0 && !rows.some(row => row.every(value => value === LENGTH))) {
        label('limit', text('throw_limit'), 15, 84, 21, '#ded6d1');
      }
      if (!over && options.some(option => option.pass)) {
        scene.controls.push({id: 'pass', kind: 'button', label: text('circuit_pass')});
      }
      const hint = selected ? text(choices.get(selected).finished ? 'tap_home' : 'tap_destination')
        : choices.size ? text('pick_piece', {die: view.die})
        : options.length ? text('blocked') : text('safe_note');
      label('hint', hint, 15, 617, 21, '#ded6d1');
    }

    for (let i = 0; i < LENGTH; i++) {
      const start = i === 0 || i === 16;
      const type = start ? `start_${i / 16}` : SAFE.includes(i) ? 'safe' : i % 2 ? 'track_a' : 'track_b';
      piece('tile_' + i, type, tile(i), {text: ({0: '→', 8: '↓', 16: '←', 24: '↑'})[i]});
    }
    for (const [seat, row] of rows.entries()) {
      const completed = row.filter(value => value === LENGTH).length;
      label('player_' + seat, text('circuit_home', {name: playerName(seat), count: `${completed}/4`}),
        82, 196 + seat * 178, 24, COLORS[seat]);
      for (const [finished, key] of [[false, 'reserve'], [true, 'finish']]) {
        label(key + '_' + seat, text(key), 82, tray(seat, 0, finished).y - 12, 21, '#ded6d1');
        for (let i = 0; i < row.length; i++) {
          piece(`${key}_${seat}_${i}`, 'slot', tray(seat, i, finished));
        }
      }
    }

    const positions = pawnPositions(rows);
    for (const [seat, row] of rows.entries()) {
      for (const [index] of row.entries()) {
        const id = pawnId(seat, index);
        const {position, size} = positions[id];
        const choice = choices.get(id);
        piece(id, `${size}_${seat}`, position, {
          text: String(index + 1), aria_label: text('pawn_label', {name: playerName(seat), pawn: index + 1}),
          ...(choice ? {actions: ['tap', 'move'], move_targets: [choice.target.id], selected: selected === id} : {}),
        });
      }
    }

    const targets = new Map();
    for (const {target, finished} of choices.values()) {
      targets.set(target.id, {...target, board: 'race', color: '#fff3a3',
        aria_label: text(finished ? 'tap_home' : 'tap_destination'),
        hit_area: {x: -25, y: -25, width: 50, height: 50}});
    }
    scene.targets = [...targets.values()];
    return {scene, local_state: {selected}, ...(move ? {make_move: move} : {})};
  },

  getLastMoveAnimations(view, scene) {
    const last = view.last_move;
    if (!last || last.piece === null) return [];
    const {seat, piece, from, to, taken} = last;
    const enemy = 1 - seat;
    const before = view.pieces.map(row => row.slice());
    before[seat][piece] = from;
    for (const index of taken) before[enemy][index] = (physical(seat, to) - enemy * 16 + LENGTH) % LENGTH;
    const starts = pawnPositions(before);
    const ends = Object.fromEntries(scene.pieces.map(item => [item.id, item.position]));
    const waypoint = position => ({board: 'race', position});
    const id = pawnId(seat, piece);
    const route = [starts[id].position];
    for (let progress = from + 1; progress < to; progress++) route.push(tile(physical(seat, progress)));
    route.push(ends[id]);
    const animations = [{piece_id: id, duration_ms: 130 * last.die, path: route.map(waypoint)}];
    for (const index of taken) {
      const captured = pawnId(enemy, index);
      animations.push({piece_id: captured, duration_ms: 180, path: [starts[captured].position, ends[captured]].map(waypoint)});
    }
    return animations;
  },
};
