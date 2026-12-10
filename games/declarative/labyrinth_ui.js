const UNIT = 66;
const X = 55;
const Y = 146;
const TEAM = ['#eec078', '#a2d4ab', '#b8b8ec', '#e89e92'];
const HOMES = {2: [0, 48], 3: [0, 6, 48], 4: [0, 6, 48, 42]};
const ENTRANCE_WORDS = ['north', 'east', 'south', 'west'];
const ARROWS = ['↓', '←', '↑', '→'];
const VECTORS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function turned(mask, rotation) {
  for (let i = 0; i < rotation; i++) mask = ((mask << 1) & 15) | (mask >> 3);
  return mask;
}

function tileCenter(col, row) {
  return {x: X + (col + 0.5) * UNIT, y: Y + (row + 0.5) * UNIT};
}

function entrance(entry) {
  const side = Math.floor(entry / 3);
  const offset = entry % 3 * 2 + 1;
  const [col, row] = [[offset, -0.88], [6.88, offset], [offset, 6.88], [-0.88, offset]][side];
  return {side, offset, position: tileCenter(col, row)};
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const legal = active ? view.legal || [] : [];
    const pushing = view.phase === 'push';
    const key = state.move_count + ':' + seat;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    let rotation = pushing && active && key === previous?.key ? previous.rotation : 0;
    if (pushing && event === 'rotate') rotation = (rotation + 1) % 4;

    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f8ead4') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position, text, z = 0) => scene.pieces.push({id, type, position, z,
      actions: [], board: 'background',
      ...(text === undefined ? {} : {text})});
    const target = (id, position, aria_label, size) => scene.targets.push({id, position, aria_label, board: 'background',
      color: '#00000000', hit_area: {x: -size / 2, y: -size / 2, width: size, height: size}});
    const corridor = (id, mask, center, style) => {
      const radius = style === 'spare' ? 28 : UNIT / 2;
      piece(id + '_center', style + '_center', center, undefined, -10);
      for (const [i, [x, y]] of VECTORS.entries()) {
        if (mask & (1 << i)) {
          piece(id + '_' + i, style + (x ? '_horizontal' : '_vertical'),
            {x: center.x + x * radius / 2, y: center.y + y * radius / 2}, undefined, -10);
        }
      }
    };

    const homes = HOMES[view.positions?.length] || [];
    const name = i => {
      const value = state.players?.[i]?.name || t('player', {n: i + 1});
      const chars = Array.from(value);
      return chars.length > 18 ? chars.slice(0, 17).join('') + '…' : value;
    };
    const winner = view.winner >= 0 ? view.winner : null;
    const over = state.status === 'over';
    if (over && winner !== null) {
      label('status', t('wins', {name: name(winner)}), 16, 12, 25, TEAM[winner]);
      label('feedback', t('finished_home'), 16, 45, 19);
    } else if (!over && turn !== undefined) {
      label('status', active ? t(pushing ? 'phase_push' : 'phase_walk') : t('waiting', {name: name(turn)}),
        16, 12, 25, TEAM[turn]);
      if (active) label('help', t(pushing ? 'tap_arrow' : 'tap_path'), 16, 45, 19);
    }

    const watching = view.target === -2;
    if (!over && view.target >= 0) {
      label('goal', t('goal_card', {n: view.target + 1}), 16, 76, 22, '#ffd58b');
      if (view.spare?.t === view.target) label('goal_location', t('on_spare'), 16, 104, 18, '#ffd58b');
    } else if (!over && view.target === -1) {
      label('goal', t('return_home'), 16, 76, 22, '#ffd58b');
    } else if (!over && watching) {
      label('goal', t('spectator_note'), 16, 76, 19);
    }

    let makeMove;
    const destinations = new Map(legal.filter(move => move.type === 'walk').map(move => [move.to, move]));
    const ownSquare = view.positions?.[seat];
    const lastWalker = view.turns > 0 && pushing && homes.length
      ? ((view.seat ?? 0) + homes.length - 1) % homes.length : null;
    for (const [i, tile] of (view.board || []).entries()) {
      const row = Math.floor(i / 7);
      const col = i % 7;
      const center = tileCenter(col, row);
      const wanted = !over && ((view.target >= 0 && tile.t === view.target) || (view.target === -1 && i === view.home));
      const walking = destinations.has(i);
      const floor = wanted ? 'goal_tile' : walking ? 'walk_tile' : row % 2 === 0 && col % 2 === 0 ? 'fixed' : 'tile';
      piece('tile_' + i, floor, center, undefined, -20);
      corridor('hall_' + i, tile.m, center, wanted ? 'goal' : walking ? 'walk' : 'hall');
      if (tile.t >= 0) piece('treasure_' + i, wanted ? 'wanted' : 'treasure', center, String(tile.t + 1));
      const home = homes.indexOf(i);
      if (home >= 0) piece('home_' + home, 'home_' + home, center, String(home + 1));
      if (walking) {
        piece('reachable_' + i, 'reachable', {x: center.x + 22, y: center.y - 22});
        const id = 'walk_' + i;
        target(id, center, i === ownSquare ? t('stay') : t('walk_action', {row: row + 1, col: col + 1}), UNIT - 2);
        if (event === id) makeMove = destinations.get(i);
      }
      if (lastWalker !== null && i === view.positions[lastWalker]) {
        piece('last_walk', 'recent', {x: center.x - 22, y: center.y - 22});
      }
      const players = (view.positions || []).flatMap((square, player) => square === i ? [player] : []);
      for (const [j, player] of players.entries()) {
        const x = center.x + 14 * (j % 2 ? 1 : -1);
        const y = center.y + 15 * (j < 2 ? 1 : -1);
        piece('pawn_' + player, 'pawn_' + player, {x, y}, String(player + 1));
      }
    }

    if (view.spare) {
      const position = {x: 526, y: 64};
      const wanted = !over && view.target >= 0 && view.spare.t === view.target;
      label('spare', t('spare'), 421, 15, 17);
      piece('spare_tile', wanted ? 'spare_goal' : 'spare_tile', position, undefined, -20);
      corridor('spare_hall', turned(view.spare.m, rotation), position, 'spare');
      if (view.spare.t >= 0) piece('spare_treasure', wanted ? 'wanted' : 'treasure', position, String(view.spare.t + 1));
      if (active && pushing) {
        const button = {x: 459, y: 64};
        piece('rotate_button', 'rotate', button, '↻');
        target('rotate', button, t('rotate_spare', {n: rotation * 90}), 54);
      }
    }

    if (view.blocked >= 0 && !over) {
      const exit = entrance(view.blocked);
      piece('blocked', 'blocked', exit.position, '×');
      if (!pushing) {
        const entered = entrance((view.blocked + 6) % 12);
        piece('last_push', 'recent_entry', entered.position, ARROWS[entered.side]);
      }
    }
    for (const move of legal.filter(move => move.type === 'push' && move.rotation === rotation)) {
      const {side, offset, position} = entrance(move.entry);
      const id = 'push_' + move.entry;
      piece('arrow_' + move.entry, 'entrance', position, ARROWS[side]);
      const edge = t(ENTRANCE_WORDS[side], {n: offset + 1});
      target(id, position, t('push_action', {edge, angle: rotation * 90}), 54);
      if (event === id) makeMove = move;
    }
    if (destinations.has(ownSquare)) {
      scene.controls.push({id: 'stay', kind: 'button', label: t('stay')});
      if (event === 'stay') makeMove = destinations.get(ownSquare);
    }

    for (const [i, count] of (view.found || []).entries()) {
      const progress = t('progress', {n: count, total: 24 / view.found.length});
      const marker = i === (over ? winner : turn) ? '▶ ' : '';
      label('player_' + i, `${marker}${i + 1}. ${name(i)} · ${progress}`, 16 + i % 2 * 286,
        664 + Math.floor(i / 2) * 30, 18, TEAM[i]);
    }
    if (!over && lastWalker !== null) {
      const square = view.positions[lastWalker];
      label('last_action', t('last_walk', {n: lastWalker + 1, row: Math.floor(square / 7) + 1, col: square % 7 + 1}),
        16, 729, 19, '#f3c88b');
    } else if (!over && !pushing && view.blocked >= 0) {
      const {side, offset} = entrance((view.blocked + 6) % 12);
      label('last_action', t('last_shift', {edge: t(ENTRANCE_WORDS[side], {n: offset + 1})}),
        16, 729, 19, '#f3c88b');
    }
    return {scene, local_state: {key, rotation}, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
