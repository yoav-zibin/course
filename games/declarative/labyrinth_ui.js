const UNIT = 66;
const X = 79;
const Y = 166;
const TEAM = ['#eec078', '#a2d4ab', '#b8b8ec', '#e89e92'];
const ENTRANCE_WORDS = ['north', 'east', 'south', 'west'];
const ARROWS = ['↓', '←', '↑', '→'];

function turned(mask, rotation) {
  for (let i = 0; i < rotation; i++) mask = ((mask << 1) & 15) | (mask >> 3);
  return mask;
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
    const change = /^rotate_([0-3])$/.exec(event);
    if (pushing && change) rotation = Number(change[1]);
    const point = (col, row) => ({x: X + (col + .5) * UNIT, y: Y + (row + .5) * UNIT});
    const scene = {labels: [], pieces: [], paths: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f8ead4') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position, text) => scene.pieces.push({id, type, position, board: 'background',
      ...(text === undefined ? {} : {text})});
    const target = (id, position, aria_label, size) => scene.targets.push({id, position, aria_label, board: 'background',
      color: '#00000000', hit_area: {x: -size / 2, y: -size / 2, width: size, height: size}});
    const corridor = (id, mask, center, color) => {
      const points = [];
      for (const [i, [x,y]] of [[0,-1],[1,0],[0,1],[-1,0]].entries()) {
        if (mask & (1 << i)) {
          const radius = id === 'spare_hall' ? 29 : UNIT / 2;
          points.push({x: center.x + x * radius, y: center.y + y * radius}, center);
        }
      }
      if (points.length > 1) scene.paths.push({id, points, width: 16, color});
    };
    const name = i => state.players?.[i]?.name;
    label('title', t('title'), 24, 16, 34);
    if (state.status === 'over') {
      const winner = name(view.winner);
      if (winner) label('status', t('winner', {name: winner}), 24, 60, 20);
    } else if (turn !== undefined) {
      label('status', active ? t(pushing ? 'phase_push' : 'phase_walk') : t('waiting', {name: name(turn)}), 24, 60, 22);
    }
    const destination = view.target >= 0 ? t('treasure', {n: view.target + 1}) :
      view.target === -1 ? t('return_home') : '';
    if (destination) label('goal', destination, 24, 97, 19, '#e9cc95');

    const destinations = new Map(legal.filter(move => move.type === 'walk').map(move => [move.to, move]));
    let makeMove;
    for (const [i, tile] of (view.board || []).entries()) {
      const row = Math.floor(i / 7), col = i % 7;
      const center = point(col,row);
      const wanted = (view.target >= 0 && tile.t === view.target) || (view.target === -1 && i === view.home);
      const walking = destinations.has(i);
      const floor = wanted ? 'goal_tile' : walking ? 'walk_tile' : row % 2 === 0 && col % 2 === 0 ? 'fixed' : 'tile';
      piece('tile_' + i, floor, center);
      corridor('hall_' + i, tile.m, center, wanted ? '#f8dbaa' : walking ? '#9ed0ae' : '#e0c8a3');
      if (tile.t >= 0) piece('treasure_' + i, wanted ? 'wanted' : 'treasure', center, String(tile.t + 1));
      if (walking) {
        const id = 'walk_' + i;
        target(id, center, t('walk_action', {row: row + 1, col: col + 1}), UNIT - 2);
        if (event === id) makeMove = destinations.get(i);
      }
      const players = (view.positions || []).flatMap((square, player) => square === i ? [player] : []);
      for (const [j, player] of players.entries()) {
        const x = center.x + 13 * (j % 2 ? 1 : -1);
        const y = center.y + 13 * (j < 2 ? 1 : -1);
        piece('pawn_' + player, 'pawn_' + player, {x, y}, String(player + 1));
      }
    }

    if (view.spare) {
      const position = {x: 493, y: 720};
      label('spare', t('spare'), 451, 661, 18);
      piece('spare_tile', 'tile', position);
      corridor('spare_hall', turned(view.spare.m, rotation), position, '#e0c8a3');
      if (view.spare.t >= 0) piece('spare_treasure', 'treasure', position, String(view.spare.t + 1));
    }
    if (active && pushing) {
      for (let i = 0; i < 4; i++) scene.controls.push({id: 'rotate_' + i, kind: 'button',
        label: (rotation === i ? '✓ ' : '') + t('angle', {n: i * 90})});
      for (const move of legal.filter(move => move.rotation === rotation)) {
        const side = Math.floor(move.entry / 3);
        const offset = move.entry % 3 * 2 + 1;
        const position = [
          point(offset, -.88), point(6.88, offset), point(offset, 6.88), point(-.88, offset),
        ][side];
        const id = 'push_' + move.entry;
        piece('arrow_' + move.entry, 'entrance', position, ARROWS[side]);
        const edge = t(ENTRANCE_WORDS[side], {n: offset + 1});
        target(id, position, t('push_action', {edge, angle: rotation * 90}), 43);
        if (event === id) makeMove = move;
      }
    }
    for (const [i, count] of (view.found || []).entries()) {
      const progress = t('progress', {n: count, total: 24 / view.found.length});
      label('player_' + i, `${i + 1}. ${name(i)} · ${progress}`, 25, 678 + i * 28, 16, TEAM[i]);
    }
    return {scene, local_state: {key, rotation}, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
