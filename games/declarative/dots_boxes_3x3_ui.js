// The authoring script supplies SOURCE_STRINGS before this reducer.
const COLORS = ['#a7f070', '#ff9dca'];
const BOARD = {x: 12, y: 96, inset: 26, gap: 108};
const HORIZONTAL_EDGES = 12;
// An outlined capsule keeps a measurable 44-unit tap area on both axes.
const SIDE_TARGET = [
  [-22, -22], [22, -22], [37, -16], [44, 0], [37, 16],
  [22, 22], [-22, 22], [-37, 16], [-44, 0], [-37, -16],
];
const HORIZONTAL_TARGET = SIDE_TARGET.map(([x, y]) => ({x, y}));
const VERTICAL_TARGET = SIDE_TARGET.map(([x, y]) => ({x: -y, y: x}));

function dot(row, col) {
  return {x: BOARD.inset + col * BOARD.gap, y: BOARD.inset + row * BOARD.gap};
}

function edgeGeometry(edge) {
  const horizontal = edge < HORIZONTAL_EDGES;
  const index = horizontal ? edge : edge - HORIZONTAL_EDGES;
  const stride = horizontal ? 3 : 4;
  const row = Math.floor(index / stride), col = index % stride;
  return {horizontal, row, col, from: dot(row, col),
    to: dot(row + (horizontal ? 0 : 1), col + (horizontal ? 1 : 0))};
}

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const m = event ? message.state_changed : message;
    const s = m.view || m.state;
    const strings = {...SOURCE_STRINGS, ...m.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name]));
    const finished = m.status === 'over' || s.over;
    const legal = m.status === 'ongoing' && !finished && !m.replay &&
      m.acting_for_player_index === s.turn ? s.legal : [];
    const absolute = point => ({x: BOARD.x + point.x, y: BOARD.y + point.y});
    const pieces = [], paths = [], targets = [], labels = [];
    const counts = [0, 0];
    let newlyClaimed = 0;
    const recent = Number.isInteger(s.last_edge) ? edgeGeometry(s.last_edge) : null;

    s.edges.forEach((owner, edge) => {
      const {from, to} = edgeGeometry(edge);
      const points = [absolute(from), absolute(to)];
      if (s.last_edge === edge) {
        paths.push({id: 'last_outline', points, color: '#ffffff', width: 16});
      }
      paths.push({id: 'line_' + edge, points,
        color: owner < 0 ? '#7387a2' : COLORS[owner], width: owner < 0 ? 3 : 8});
    });

    s.boxes.forEach((owner, box) => {
      if (owner < 0) return;
      const row = Math.floor(box / 3), col = box % 3;
      const corner = dot(row, col);
      counts[owner]++;
      // A box touching the newly drawn edge could only have closed on this move.
      if (recent && (recent.horizontal
        ? col === recent.col && (row === recent.row || row + 1 === recent.row)
        : row === recent.row && (col === recent.col || col + 1 === recent.col))) {
        newlyClaimed++;
      }
      pieces.push({id: 'box_' + box, type: 'box' + owner, board: 'main',
        position: {x: corner.x + BOARD.gap / 2, y: corner.y + BOARD.gap / 2},
        text: String(owner + 1), actions: []});
    });

    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        pieces.push({id: 'dot_' + (row * 4 + col), type: 'dot', board: 'main',
          position: dot(row, col), actions: []});
      }
    }

    const label = (id, text, x, y, font_size, color) => labels.push({id, text, x, y, font_size, color});
    const status = s.over ? t('winner', {n: s.winner + 1})
      : finished ? t('finished')
        : t(newlyClaimed ? 'extra_turn' : 'to_play', {n: s.turn + 1});
    label('status', status, 18, 7, 25, finished ? COLORS[s.winner] || '#e4edf4' : COLORS[s.turn]);
    counts.forEach((count, seat) => {
      label('score_' + seat, t('seat_score', {n: seat + 1, count}), 18 + seat * 188, 40, 19, COLORS[seat]);
    });
    if (newlyClaimed) {
      label('feedback', t('boxes_claimed', {count: newlyClaimed}), 18, 69, 18, '#e4edf4');
    } else if (legal.length) {
      label('feedback', t('open_side'), 18, 69, 18, '#e4edf4');
    }

    legal.forEach(({edge}) => {
      const {horizontal, row, col, from, to} = edgeGeometry(edge);
      targets.push({id: 'edge_' + edge, board: 'main',
        position: {x: (from.x + to.x) / 2, y: (from.y + to.y) / 2},
        aria_label: t(horizontal ? 'horizontal_side' : 'vertical_side', {row: row + 1, col: col + 1}),
        color: '#7387a244',
        hit_shape: {kind: 'polygon', points: horizontal ? HORIZONTAL_TARGET : VERTICAL_TARGET}});
    });

    const out = {scene: {pieces, paths, targets, labels}, local_state: {}};
    if (event?.type === 'tap') {
      const move = legal.find(({edge}) => event.id === 'edge_' + edge);
      if (move) out.make_move = move;
    }
    return out;
  }
};
