const EDGE_COLORS = ['edge_q', 'edge_r', 'edge_s'];

function boardPoint(index) {
  const {q, r} = CELLS[index];
  return {x: 340 + (q + r / 2) * 42, y: 420 + r * 36.4};
}

function winningChain(stacks, pieces, winner) {
  if (winner == null) return [];
  for (let axis = 0; axis < 3; axis++) {
    const parents = new Map();
    const queue = SIDES[axis * 2].filter(cell => pieces[stacks.topIdx[cell]]?.o === winner);
    for (const source of queue) parents.set(source, null);
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i];
      if (CELL_SIDE_MASK[cell] & (1 << (axis * 2 + 1))) {
        const path = [];
        for (let step = cell; step != null; step = parents.get(step)) path.push(step);
        return path;
      }
      for (const next of NEIGHBORS[cell]) {
        if (parents.has(next) || pieces[stacks.topIdx[next]]?.o !== winner) continue;
        parents.set(next, cell);
        queue.push(next);
      }
    }
  }
  return [];
}

function destinations(view, actor, local, stacks) {
  const choices = new Map();
  if (!local.mode) return choices;
  const moving = local.mode === 'm';
  const source = moving ? view.pieces[local.source] : null;
  const kind = moving ? source.k : local.source;
  const support = moving ? buildStacks(view.pieces, local.source) : stacks;
  const anchors = moving ? (kind === 5 ? source.c : [source.p]) : [];
  const line = new Set(anchors.flatMap(cell => RAYS[cell].flat()));
  for (const [punct, cells] of DEST[kind][local.orientation].entries()) {
    if (!cells) continue;
    const sorted = cells.slice().sort((a, b) => a - b);
    if (moving) {
      if (!line.has(punct)) continue;
      if (source.c.every((cell, i) => cell === sorted[i]) && (kind === 5 || source.p === punct)) continue;
      const rest = evaluateRest(support, cells, MID[kind][local.orientation]);
      const below = view.pieces[support.topIdx[punct]];
      if (!rest || (rest.level > 1 && (support.tops[punct] !== rest.level - 1 || below?.o !== actor))) continue;
    } else if (cells.some(cell => support.tops[cell] || (view.moves === 0 && CENTRE[cell]))) continue;
    choices.set(punct, {[moving ? 'move' : 'place']: local.source, cells: sorted, punct});
  }
  return choices;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const tap = event?.type === 'tap' ? event.id : '';
    const {view, acting_for_player_index: actor} = state;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const key = view.moves + ':' + actor;
    const local = active && previous?.key === key
      ? {...previous}
      : {key, mode: null, source: null, orientation: 0};
    const scene = {pieces: [], targets: [], labels: [], controls: [], paths: []};
    const words = {...WORDS, ...state.strings};
    const t = (id, args = {}) => words[id].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const name = i => {
      const chars = Array.from(state.players[i]?.name ?? '');
      return chars.length > 18 ? chars.slice(0, 17).join('') + '…' : chars.join('');
    };
    const label = (id, text, x, y, font_size, color = '#f5eee2') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, fields = {}) =>
      scene.pieces.push({id, type, board: 'main', position, actions: [], ...fields});
    const hit = (id, position, aria_label, width = 40, height = 35, extra = {}) =>
      scene.targets.push({id, board: 'main', position, color: '#00000000', aria_label,
        hit_area: {x: -width / 2, y: -height / 2, width, height}, ...extra});

    const stacks = buildStacks(view.pieces, -1);
    const movable = view.pieces.map((p, i) => active && p.o === actor && !pieceCovered(view.pieces, i, stacks));
    const pick = /^pick_([pm])_(\d+)(?:_\d+)?$/.exec(tap);
    if (active && pick) {
      const source = Number(pick[2]);
      if (pick[1] === 'p' ? view.supply[actor][source] > 0 : movable[source]) {
        Object.assign(local, {mode: pick[1], source, orientation: 0});
      }
    }
    if (tap === 'clear' || (local.mode === 'm' && !movable[local.source])) {
      Object.assign(local, {mode: null, source: null, orientation: 0});
    }
    const kind = local.mode === 'p' ? local.source : local.mode === 'm' ? view.pieces[local.source].k : null;
    if (active && kind != null && tap === 'rotate') local.orientation = (local.orientation + 1) % ORIENTS[kind].length;
    const choices = destinations(view, actor, local, stacks);
    const chain = winningChain(stacks, view.pieces, view.winner);
    const winning = new Set(chain);
    const recent = view.pieces[view.last_move?.piece];

    const status = state.status === 'over'
      ? view.winner != null ? t('wins', {name: name(view.winner)}) : t(view.draw ? 'draw' : 'over')
      : state.replay ? t('replay', {index: state.replay.index, total: state.replay.total})
      : turn == null ? t('waiting_platform')
      : active ? t('your_move', {name: name(turn)}) : t('waiting_for', {names: name(turn)});
    label('status', status, 18, 12, 29, '#fff0c8');
    for (let i = 0; i < view.supply.length; i++) {
      const x = 18 + i * 331;
      const supply = view.supply[i].reduce((a, b) => a + b, 0);
      piece('seat_dot_' + i, 'faction_' + i, {x: x + 13, y: 62}, {scale: .72});
      label('seat_' + i, t('seat_supply', {name: name(i), supply}), x + 31, 49, 22);
    }
    const hint = !active
      ? view.winner != null && chain.length ? 'connection_won' : null
      : local.mode ? choices.size ? 'choose_target' : 'rotate_for_targets'
      : view.moves === 0 ? 'choose_opening' : 'choose_piece';
    if (hint) label('hint', t(hint), 18, 88, 20, '#a5ebda');

    if (chain.length) {
      scene.paths.push({id: 'winning_chain', points: chain.map(boardPoint), color: '#ffe47b', width: 5});
    }
    for (let i = 0; i < CELLS.length; i++) {
      const position = boardPoint(i);
      const {q, r, s} = CELLS[i];
      const edge = [q, r, s].findIndex(n => Math.abs(n) === 8);
      const index = stacks.topIdx[i];
      const dot = view.pieces[index];
      const choice = choices.get(i);
      const selected = local.mode === 'm' && local.source === index;
      const canPick = !local.mode && movable[index];
      const base = edge >= 0 ? EDGE_COLORS[edge] : CENTRE[i] ? 'center' : 'base';
      piece('base_' + i, base, position);
      if (choice || selected || winning.has(i) || (dot && recent === dot) || canPick) {
        const ring = winning.has(i) ? 'win_ring' : choice || canPick ? 'legal_ring' : 'move_ring';
        piece('ring_' + i, ring, position);
      }
      if (dot) {
        const role = dot.p === i ? 0 : dot.c.filter(cell => cell !== dot.p).indexOf(i) + 1;
        piece('stone_' + index + '_' + role, 'faction_' + dot.o, position, {
          text: dot.l > 1 ? String(dot.l) : undefined,
          aria_label: t('dot_space_level', {space: i + 1, level: dot.l}),
        });
        if (dot.p === i) piece('mark_' + index, 'mark', {x: position.x + 9, y: position.y - 9});
      }
      if (choice) {
        hit('punct_to_' + i, position, t('target_space', {space: i + 1}), 40, 35, {
          preview: choice.cells.map(cell => ({position: boardPoint(cell),
            color: cell === i ? '#f9d776' : '#85f2d5'})),
        });
      } else if (canPick) {
        const suffix = dot.p === i ? '' : '_' + i;
        hit('pick_m_' + index + suffix, position, t('your_dot_level', {space: i + 1, level: dot.l}));
      }
    }

    if (active) {
      if (!local.mode) {
        for (const [i, count] of view.supply[actor].entries()) {
          const x = 63 + i * 111;
          const position = {x, y: 756};
          piece('tray_' + i, 'tray', position, {opacity: count ? 1 : .45});
          this.drawSample(piece, 'sample_' + i, i, 0, actor, {x, y: 744});
          label('count_' + i, t('kind_count', {count}), x - 12, 768, 18);
          if (count) hit('pick_p_' + i, position, t('kind_' + i) + ' · ' + t('kind_count', {count}), 102, 81);
        }
      } else {
        this.drawSample(piece, 'sample', kind, local.orientation, actor, {x: 340, y: 750}, 1.45);
        for (const [id, word] of [['rotate', 'rotate'], ['clear', 'cancel']]) {
          scene.controls.push({id, kind: 'button', label: t(word)});
        }
      }
    }
    const makeMove = /^punct_to_(\d+)$/.exec(tap);
    const move = makeMove && choices.get(Number(makeMove[1]));
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  },

  drawSample(piece, id, kind, orientation, actor, center, scale = 1) {
    const dots = [[0, 0], ...ORIENTS[kind][orientation]];
    const offsets = dots.map(([q, r]) => ({x: (q + r / 2) * 20 * scale, y: r * 17.3 * scale}));
    const midX = (Math.min(...offsets.map(p => p.x)) + Math.max(...offsets.map(p => p.x))) / 2;
    const midY = (Math.min(...offsets.map(p => p.y)) + Math.max(...offsets.map(p => p.y))) / 2;
    for (const [i, offset] of offsets.entries()) {
      const position = {x: center.x + offset.x - midX, y: center.y + offset.y - midY};
      piece(id + '_' + i, 'faction_' + actor, position, {scale: .65 * scale});
      if (i === 0) piece(id + '_mark', 'mark', position, {scale: .8 * scale});
    }
  },
};
