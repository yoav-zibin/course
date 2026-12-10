function pawnCell(side, step, index) {
  if (step < 0) return rotatePoint([1.7 + 2.45 * (index % 2), 1.7 + 2.45 * Math.floor(index / 2)], side);
  if (step > 50) return rotatePoint([step - 50, 7], side);
  return track[trackIndex(side, step)];
}

function pawnId(seat, pawn) {
  return 'pawn_' + seat + '_' + pawn;
}

function boardPoint(side, step, pawn) {
  const [x, y] = pawnCell(side, step, pawn);
  return {x: 15 + 30 * x, y: 15 + 30 * y};
}

function pawnPositions(sides, rows) {
  const groups = new Map();
  rows.forEach((pawns, seat) => pawns.forEach((step, pawn) => {
    const center = boardPoint(sides[seat], step, pawn);
    const key = center.x + ',' + center.y;
    if (!groups.has(key)) groups.set(key, {center, pawns: []});
    groups.get(key).pawns.push({seat, pawn});
  }));
  return [...groups.values()].flatMap(({center, pawns}) => {
    const columns = Math.ceil(Math.sqrt(pawns.length));
    const rows = Math.ceil(pawns.length / columns);
    const spacing = Math.min(13, 27 / columns);
    return pawns.map(({seat, pawn}, index) => {
      const row = Math.floor(index / columns);
      const rowLength = Math.min(columns, pawns.length - row * columns);
      return {seat, pawn, x: center.x + (index % columns - (rowLength - 1) / 2) * spacing,
        y: center.y + (row - (rows - 1) / 2) * spacing,
        scale: pawns.length === 1 ? 1 : (spacing - 1) / 23};
    });
  });
}

function lastAction(last, t) {
  const details = {n: last.seat + 1, pawn: last.pawn + 1};
  if (last.pawn < 0) return t('last_pass', details);
  if (last.capture) return t('last_capture', {...details, other: last.capture.seat + 1, captured: last.capture.pawn + 1});
  if (last.to === finish) return t('last_home', details);
  return t(last.from < 0 ? 'last_entry' : 'last_move', details);
}

const gameUI = {
  reduce(message) {
    const frame = messageState(message);
    const state = frame.view || frame.state;
    const t = translate(frame);
    const moves = canInteract(frame) ? state.legal : [];
    const activePawns = new Set(moves.map(move => move.pawn));
    const finished = state.winner !== null || frame.status === 'over';
    const last = state.last;
    const moveKey = frame.move_count || 0;
    const pieces = finished ? [] : [piece('die', 'die', 'status', 24, 24, '', {
      die_value: state.die, aria_label: t('rolled', {n: state.die}), actions: [],
      animation: {kind: 'roll', key: 'roll-' + moveKey},
    })];
    const shownSeat = finished ? state.winner : state.turn;
    if (Number.isInteger(shownSeat) && shownSeat >= 0) {
      pieces.push(piece('turn_seat', 'pawn' + state.sides[shownSeat], 'status', finished ? 40 : 62, 24, shownSeat + 1,
        {actions: [], scale: 1.2}));
    }
    for (const {seat, pawn, x, y, scale} of pawnPositions(state.sides, state.pawns)) {
      const playable = seat === state.turn && activePawns.has(pawn);
      const recent = last && last.seat === seat && last.pawn === pawn;
      pieces.push(piece(pawnId(seat, pawn), 'pawn' + state.sides[seat], 'main', x, y, pawn + 1, {
        scale, actions: playable ? ['tap'] : [], z: playable ? 2 : recent ? 1 : 0,
        aria_label: t('pawn', {seat: seat + 1, n: pawn + 1}),
        ...(recent ? {animation: {kind: 'pulse', key: 'pawn-' + moveKey}} : {}),
      }));
    }
    const controls = moves.map(({pawn}) => {
      const step = state.pawns[state.turn][pawn];
      const key = pawn < 0 ? 'pass' : step < 0 ? 'enter_pawn' :
        step + state.die === finish ? 'finish_pawn' : 'move_pawn';
      return button('move_' + pawn, t(key, {n: pawn + 1}));
    });
    const hint = finished ? (state.winner !== null && state.winner >= 0 ? 'win_reason' : null) :
      frame.replay ? 'history' : moves.length === 0 ? 'waiting' :
      activePawns.has(-1) ? (state.pawns[state.turn].every(step => step < 0) ? 'need_six' : 'no_move') : 'choose_pawn';
    const title = finished && state.winner === null ? t('match_ended') : status(state, t);
    const labels = [text('turn', title, 106, 12, 24)];
    if (hint) labels.push(text('hint', t(hint), 106, 43, 17, muted));
    if (last) {
      labels.push(text('last_roll', t('last_roll', {n: last.die}), 19, 71, 16, muted));
      labels.push(text('last_action', lastAction(last, t), 19, 91, 17));
    } else {
      labels.push(text('auto_roll', t('auto_roll'), 19, 81, 17, muted));
    }
    state.pawns.forEach((pawns, seat) => {
      const x = 15 + (seat % 2) * 223;
      const y = 13 + 26 * Math.floor(seat / 2);
      pieces.push(piece('seat_' + seat, 'pawn' + state.sides[seat], 'scores', x, y, seat + 1,
        {actions: [], scale: 0.86}));
      labels.push(text('home_' + seat, t('home', {n: seat + 1, count: pawns.filter(step => step === finish).length}),
        15 + x + 15, 577 + y - 10, 17));
    });
    const output = {scene: {pieces, controls, labels}, local_state: {}};
    const id = tapped(message);
    const selected = moves.find(({pawn}) => id === 'move_' + pawn || (pawn >= 0 && id === pawnId(state.turn, pawn)));
    if (selected) output.make_move = selected;
    return output;
  },

  getLastMoveAnimations(view, scene) {
    const last = view.last;
    if (!last || last.pawn < 0) return [];
    const side = view.sides[last.seat];
    const previous = view.pawns.map(row => row.slice());
    previous[last.seat][last.pawn] = last.from;
    if (last.capture) {
      const {seat, pawn} = last.capture;
      previous[seat][pawn] = (trackIndex(side, last.to) + 52 - view.sides[seat] * 13) % 52;
    }
    const positions = pawnPositions(view.sides, previous);
    const animation = (seat, pawn, stops, duration_ms) => {
      const piece_id = pawnId(seat, pawn);
      const {x, y} = positions.find(entry => entry.seat === seat && entry.pawn === pawn);
      const end = scene.pieces.find(entry => entry.id === piece_id).position;
      return {piece_id, duration_ms, z: 3,
        path: [{x, y}, ...stops, end].map(position => ({board: 'main', position}))};
    };
    const stops = [];
    if (last.from >= 0) {
      for (let step = last.from + 1; step < last.to; step++) stops.push(boardPoint(side, step, last.pawn));
    }
    const animations = [animation(last.seat, last.pawn, stops, 150 + 65 * (stops.length + 1))];
    if (last.capture) animations.push(animation(last.capture.seat, last.capture.pawn, [], 230));
    return animations;
  },
};
