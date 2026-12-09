// GO_SIZE and GO_TEXT are supplied by the package builder.
const GO_COLUMNS = 'ABCDEFGHJKLMNOPQRST';
const GO_MARGIN = 40;
const GO_STEP = 600 / (GO_SIZE - 1);
const GO_TOP = 100;
const GO_STARS = GO_SIZE === 9 ? [2, 4, 6] : GO_SIZE === 13 ? [3, 6, 9] : [3, 9, 15];

function goPoint(cell) {
  return { x: GO_MARGIN + (cell % GO_SIZE) * GO_STEP,
    y: GO_MARGIN + Math.floor(cell / GO_SIZE) * GO_STEP };
}

function goCoordinate(cell) {
  return GO_COLUMNS[cell % GO_SIZE] + (GO_SIZE - Math.floor(cell / GO_SIZE));
}

function goBoard(scene) {
  function line(id, x1, y1, x2, y2, width) {
    scene.paths.push({ id, points: [{ x: x1, y: GO_TOP + y1 }, { x: x2, y: GO_TOP + y2 }],
      width, color: '#51351e' });
  }
  for (let i = 0; i < GO_SIZE; i++) {
    const at = GO_MARGIN + i * GO_STEP;
    const width = i === 0 || i === GO_SIZE - 1 ? 2.2 : 1.4;
    line('column_' + i, at, GO_MARGIN, at, 640, width);
    line('row_' + i, GO_MARGIN, at, 640, at, width);
    const letter = GO_COLUMNS[i];
    const number = String(GO_SIZE - i);
    const color = '#51351e';
    for (const [side, y] of [['top', 9], ['bottom', 652]]) {
      scene.labels.push({ id: side + '_' + i, text: letter, x: at - 5, y: GO_TOP + y,
        font_size: 16, color });
    }
    for (const [side, x] of [['left', 12], ['right', 659]]) {
      scene.labels.push({ id: side + '_' + i, text: number, x: x - 4 * number.length,
        y: GO_TOP + at - 10, font_size: 16, color });
    }
  }
  for (const row of GO_STARS) for (const col of GO_STARS) {
    const middle = GO_STARS[1];
    if (GO_SIZE !== 19 && (row === middle) !== (col === middle)) continue;
    const cell = row * GO_SIZE + col;
    scene.pieces.push({ id: 'star_' + cell, type: 'star', board: 'go', position: goPoint(cell) });
  }
}

const gameUI = {
  reduce(message, local) {
    const event = message.type === 'ui_event' ? message.event : null;
    const current = event ? message.state_changed : message;
    const view = current.view || current.state;
    const t = (key, values = {}) => ((current.strings || {})[key] || GO_TEXT[key])
      .replace(/\{(\w+)\}/g, (all, name) => values[name] === undefined ? all : values[name]);
    const color = seat => t(seat === 0 ? 'black' : 'white');
    const scene = { pieces: [], targets: [], controls: [], labels: [], paths: [] };
    goBoard(scene);
    if (!view || !view.board) return { scene };
    const active = current.status === 'ongoing' && !current.replay && current.acting_for_player_index === view.turn;
    const legal = active ? view.legal : [];
    const confirming = legal.some(move => move.action === 'resign') &&
      local && local.confirm !== null && local.confirm === current.move_count;
    const output = { scene, local_state: { confirm: confirming ? current.move_count : null } };

    const marks = new Set(view.dead);
    for (const [cell, seat] of view.board.entries()) {
      const position = goPoint(cell);
      if (seat !== -1) {
        scene.pieces.push({ id: 'stone_' + cell + '_' + seat, type: seat === 0 ? 'black' : 'white',
          board: 'go', position, z: 2, opacity: marks.has(cell) ? 0.42 : 1,
          aria_label: t('stone_at', { color: color(seat), point: goCoordinate(cell) }) });
      }
      const owner = view.territory[cell];
      if (owner === 0 || owner === 1) {
        scene.pieces.push({ id: 'area_' + cell, type: owner === 0 ? 'black_area' : 'white_area',
          board: 'go', position, z: 1 });
      }
      if (marks.has(cell)) {
        scene.pieces.push({ id: 'dead_' + cell, type: 'dead', board: 'go', position, z: 3 });
      }
    }
    if (view.last && view.last.action === 'place') {
      const { seat, cell } = view.last;
      scene.pieces.push({ id: 'last_' + cell, type: seat === 0 ? 'white_area' : 'black_area',
        board: 'go', position: goPoint(cell), z: 3 });
    }

    const label = (id, text, x, y, size, ink) =>
      scene.labels.push({ id, text, x, y, font_size: size, color: ink });
    const ink = '#f9efdd';
    const accent = '#ebbe80';
    label('black_captures', t('captures', { color: color(0), n: view.captures[0] }), 24, 18, 22, ink);
    label('white_captures', t('captures', { color: color(1), n: view.captures[1] }), 350, 18, 22, ink);

    let status;
    if (view.phase === 'finished') {
      if (view.scores) {
        status = t('won_by', { color: color(view.winner), n: Math.abs(view.scores[0] - view.scores[1]) });
      } else {
        status = t(view.last.action === 'resign' ? 'won_resign' : 'won', { color: color(view.winner) });
      }
    } else if (current.status === 'over') {
      status = t('ended');
    } else if (view.phase === 'scoring') {
      status = t(view.approved ? 'review_score' : 'scoring', { color: color(view.turn) });
    } else {
      status = t(view.passes ? 'after_pass' : 'turn', { color: color(view.turn), other: color(1 - view.turn) });
    }
    label('status', status, 24, 57, 24, accent);

    const footer = view.scores
      ? t('score', { black: view.scores[0], white: view.scores[1] })
      : t(active ? 'place_hint' : 'komi');
    label('score_or_hint', footer, 24, 797, 21, ink);

    const intents = new Map();
    for (const move of legal) {
      const { action, cell } = move;
      if (confirming) continue;
      if (action === 'place' || action === 'mark') {
        const id = 'action_' + action + '_cell_' + cell;
        const hit = GO_STEP * 0.94;
        scene.targets.push({ id, board: 'go', position: goPoint(cell),
          hit_area: { x: -hit / 2, y: -hit / 2, width: hit, height: hit },
          asset: action === 'place' ? (view.turn === 0 ? 'black_hint' : 'white_hint') : 'mark_hint',
          aria_label: t(action === 'place' ? 'place_at' : marks.has(cell) ? 'restore_at' : 'mark_at',
            { point: goCoordinate(cell) }) });
        intents.set(id, move);
      } else {
        scene.controls.push({ id: action, kind: 'button', label: t(action) });
        intents.set(action, move);
      }
    }
    if (confirming) {
      scene.controls.push({ id: 'cancel', kind: 'button', label: t('cancel') },
        { id: 'confirm_resign', kind: 'button', label: t('confirm_resign') });
      intents.set('confirm_resign', { action: 'resign' });
    }
    if (event && event.type === 'tap') {
      if (event.id === 'resign' && intents.has('resign')) output.local_state.confirm = current.move_count;
      else if (event.id === 'cancel') output.local_state.confirm = null;
      else if (intents.has(event.id)) {
        output.make_move = intents.get(event.id);
        output.local_state.confirm = null;
      }
    }
    return output;
  }
};
