const FINISH = 18;
const COLUMNS = 5;
const BOARD = 'track';
const COLORS = ['#ffd080', '#8de2cf', '#c1caff', '#f6aace'];

function squareAt(square) {
  const row = Math.floor(square / COLUMNS);
  const column = square % COLUMNS;
  return {x: 52 + 94 * (row % 2 ? COLUMNS - 1 - column : column), y: 186 + 81 * row};
}

function pawnId(seat, index) {
  return 'pawn_' + seat + '_' + index;
}

function pawnAt(positions, seat, index) {
  const square = positions[seat][index];
  const {x, y} = squareAt(square);
  if (square === 0 || square === FINISH) {
    return {x: x - 29 + seat * 19, y: y + (index ? 18 : -1)};
  }
  const peer = positions[seat][1 - index] === square;
  return {x: x + (peer ? (index ? 14 : -14) : 0), y: y + 8};
}

function shortName(name, limit) {
  const letters = Array.from(name);
  return letters.length <= limit ? name : letters.slice(0, limit - 1).join('') + '…';
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const t = (key, args = {}) =>
      state.strings[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    const players = state.players.map(player => player.name);
    const name = seat => shortName(players[seat] || String(seat + 1), 14);
    const positions = view.panels.filter(panel => /^p\d+$/.test(panel.id))
      .map(panel => panel.items.slice(1).map(item => Number(item.t)));
    const last = view.last;
    const die = Number(view.panels[0].items[0].t) || 0;
    const done = view.over || state.status === 'over';
    const active = !done && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.cur && (state.turn_of_player_indices || []).includes(view.cur);
    const legal = active ? view.legal : [];
    const canRoll = legal.some(entry => entry.move.roll === 1);
    const options = new Map();
    for (const {move} of legal) {
      if (move.piece !== undefined) options.set(move.piece, Math.min(FINISH, positions[view.cur][move.piece] + die));
    }
    const key = String(state.move_count ?? 0) + ':' + view.cur + ':' + die;
    let selected = previous?.key === key && options.has(previous.selected) ? previous.selected : null;
    const source = Array.from(options.keys()).find(index => pawnId(view.cur, index) === (event?.piece_id ?? event?.id));
    if (event?.type === 'tap' && source !== undefined) selected = selected === source ? null : source;
    const dragged = options.has(source) && event?.type === 'drop' &&
      event.target_id === 'landing_' + options.get(source);
    const tapped = selected !== null && event?.type === 'tap' && event.id === 'landing_' + options.get(selected);
    const button = Array.from(options.keys()).find(index => 'piece_' + index === event?.id);
    let move;
    if (dragged) move = {piece: source};
    else if (tapped) move = {piece: selected};
    else if (event?.type === 'tap' && button !== undefined) move = {piece: button};
    else if (event?.type === 'tap' && canRoll && event.id === 'roll_1') move = {roll: 1};
    if (move) selected = null;

    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position, actions: [], ...extra});
    const label = (id, text, x, y, font_size, color = '#f1f5f8') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const control = (id, label) => scene.controls.push({id, label, kind: 'button'});
    const point = square => square === 0 ? t('start') : square === FINISH ? t('finish') : String(square);
    const winner = view.winners[0];
    const status = done ? winner === undefined ? t('over_none') : t('over_wins', {name: name(winner)})
      : t('race_turn', {name: name(view.cur)});
    label('status', status, 16, 10, 25, COLORS[done ? winner : view.cur]);
    const heading = state.replay ? t('replay', state.replay)
      : done ? '' : die ? t(active ? 'race_choose' : 'race_choosing')
        : t(active ? 'race_roll' : 'race_rolling');
    if (heading) label('prompt', heading, 16, 42, 18);
    const displayDie = die || last?.die;
    if (displayDie) piece('die', 'die', {x: 441, y: 43}, {die_value: displayDie});

    if (last?.piece !== undefined) {
      const args = {name: name(last.seat), piece: last.piece + 1, to: point(last.to), count: last.captures?.length || 0};
      const summary = args.count ? 'race_capture' : last.to === FINISH ? 'race_finished' : 'race_moved';
      label('recap', t(summary, args), 16, 68, 16, '#f5d9b2');
      if (!done && last.die === 6) label('bonus', t('race_bonus'), 16, 90, 16, '#f5d9b2');
    }

    positions.forEach((squares, seat) => {
      const x = 16 + 237 * (seat % 2);
      const y = 112 + 23 * Math.floor(seat / 2);
      const count = squares.filter(square => square === FINISH).length;
      const tag = seat === state.my_player_index ? t('player_you', {name: shortName(players[seat], 11)}) : name(seat);
      piece('seat_' + seat, 'seat_' + seat, {x: x + 7, y: y + 9});
      label('player_' + seat, tag, x + 20, y, 16, COLORS[seat]);
      label('finish_count_' + seat, count + '/2', x + 179, y, 16);
    });

    const landings = new Set(options.values());
    for (let square = 0; square <= FINISH; square++) {
      const position = squareAt(square);
      const type = landings.has(square) ? 'landing' : last?.to === square ? 'latest'
        : square === 0 || square === FINISH ? 'endpoint' : 'square';
      piece('square_' + square, type, position);
      label('number_' + square, point(square), position.x - 36, position.y - 32, 15, '#f1f5f8');
      if (square < FINISH) {
        const next = squareAt(square + 1);
        const arrow = next.y > position.y ? '↓' : next.x > position.x ? '→' : '←';
        label('arrow_' + square, arrow, (position.x + next.x) / 2 - 6, (position.y + next.y) / 2 - 9, 13, '#9bb3be');
      }
      if (landings.has(square)) {
        scene.targets.push({id: 'landing_' + square, board: BOARD, position,
          aria_label: t('race_destination', {to: point(square)}),
          color: '#ffcf78', hit_area: {x: -40, y: -33, width: 80, height: 66}});
      }
    }

    positions.forEach((squares, seat) => squares.forEach((square, index) => {
      const available = seat === view.cur && options.has(index);
      piece(pawnId(seat, index), 'pawn_' + seat, pawnAt(positions, seat, index), {
        text: String(index + 1), scale: square === 0 || square === FINISH ? 0.75 : 1,
        aria_label: t('race_pawn_at', {name: players[seat], piece: index + 1, from: point(square)}),
        selected: available && index === selected,
        ...(available ? {actions: ['tap', 'move'], move_targets: ['landing_' + options.get(index)]} : {}),
      });
    }));
    if (canRoll) control('roll_1', t('roll'));
    for (const [index, to] of options) {
      control('piece_' + index, t('race_move', {
        piece: index + 1, from: point(positions[view.cur][index]), to: point(to),
      }));
    }
    return {scene, local_state: {key, selected}, ...(move ? {make_move: move} : {})};
  },

  getLastMoveAnimations(view, scene) {
    const last = view.last;
    if (last?.from === undefined) return [];
    const id = pawnId(last.seat, last.piece);
    const endpoint = pieceId => scene.pieces.find(piece => piece.id === pieceId).position;
    const from = squareAt(last.from);
    const path = [last.from === 0
      ? {x: from.x - 29 + last.seat * 19, y: from.y + (last.piece ? 18 : -1)}
      : {x: from.x + (last.shared ? (last.piece ? 14 : -14) : 0), y: from.y + 8}];
    for (let square = last.from + 1; square < last.to; square++) path.push(squareAt(square));
    path.push(endpoint(id));
    const waypoints = points => points.map(position => ({board: BOARD, position}));
    const animations = [{piece_id: id, path: waypoints(path), duration_ms: 240}];
    for (const [seat, index] of last.captures) {
      const captured = pawnId(seat, index);
      const at = squareAt(last.to);
      const shared = last.captures.some(([peerSeat, peerIndex]) => peerSeat === seat && peerIndex !== index);
      animations.push({piece_id: captured, path: waypoints([
        {x: at.x + (shared ? (index ? 14 : -14) : 0), y: at.y + 8}, endpoint(captured),
      ]), duration_ms: 135});
    }
    return animations;
  },
};
