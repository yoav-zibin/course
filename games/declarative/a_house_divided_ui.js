// Numbered regions and routes of the BuildPlay map, in the order used by areaSpec.
const REGIONS = [
  {x: 64, y: 226}, {x: 207, y: 226}, {x: 352, y: 226}, {x: 382, y: 333},
  {x: 382, y: 441}, {x: 207, y: 441}, {x: 265, y: 333},
];
const ROUTES = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [1, 5], [2, 6]];
const COLORS = ['#a4d4fe', '#ffce93'];

function shortName(name) {
  const letters = Array.from(name);
  return letters.length <= 14 ? name : letters.slice(0, 13).join('') + '…';
}

function labelLines(scene, id, text, x, y, color, size = 18, limit = 36) {
  const words = text.split(/\s+/u);
  let line = '';
  let index = 0;
  for (const word of words) {
    if (line && line.length + word.length + 1 > limit) {
      scene.labels.push({id: id + '_' + index, text: line, x, y: y + index * (size + 2), font_size: size, color});
      line = '';
      index++;
    }
    line = line ? line + ' ' + word : word;
  }
  if (line) scene.labels.push({id: id + '_' + index, text: line, x, y: y + index * (size + 2), font_size: size, color});
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (token, arg) => String(values[arg] ?? token));
    const names = state.players.map(player => shortName(player.name));
    const done = view.over || state.status === 'over';
    const active = !done && !state.replay && state.status === 'ongoing' && view.cur !== null &&
      state.acting_for_player_index === view.cur && (state.turn_of_player_indices || []).includes(view.cur);
    const legal = active ? view.legal.map(entry => entry.move) : [];
    const places = new Map(legal.filter(move => move.place !== undefined).map(move => [move.place, move]));
    const attacks = legal.filter(move => move.from !== undefined);
    const origins = new Set(attacks.map(move => move.from));
    const key = (state.move_count ?? 0) + ':' + view.cur;
    let attack = attacks.length > 0 && (!places.size || (previous?.key === key && previous.attack));
    let from = attack && previous?.key === key && origins.has(previous.from) ? previous.from : null;
    let move;
    if (active && event?.type === 'tap') {
      if (event.id === 'attack' && attacks.length) attack = true;
      if (event.id === 'place' && places.size) { attack = false; from = null; }
      if (event.id === 'cancel') from = null;
      if (event.id === 'pass') move = legal.find(action => action.pass);
      const match = /^region_(\d)$/.exec(event.id);
      if (match) {
        const region = Number(match[1]);
        if (!attack) move = places.get(region);
        else if (from === null && origins.has(region)) from = region;
        else move = attacks.find(action => action.from === from && action.to === region);
      }
    }

    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#f0f4f7') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const control = (id, key) => scene.controls.push({id, kind: 'button', label: t(key)});
    const winners = view.winners.map(seat => names[seat]);
    const status = state.replay ? t('replay', state.replay) :
      done ? winners.length === 1 ? t('over_wins', {name: winners[0]})
        : winners.length > 1 ? t('map_draw') : t('over_none') :
      view.cur === null ? t('waiting_platform') :
      t('map_turn', {name: names[view.cur], round: 10 - view.status.p.count});
    labelLines(scene, 'status', status, 16, 9, '#ffe4ac', 22, 33);

    const reserve = view.panels.find(panel => panel.id === 'reserve').items;
    for (let seat = 0; seat < names.length; seat++) {
      const x = 16 + 218 * seat;
      label('name_' + seat, (seat + 1) + ' · ' + names[seat], x, 63, 20, COLORS[seat]);
      const count = Number(reserve[seat].t.split(':')[1]);
      labelLines(scene, 'score_' + seat, t('map_score', {score: view.scores[seat], reserve: count}),
        x, 89, COLORS[seat], 17, 24);
    }

    let hint = '';
    if (active) {
      hint = from !== null ? t('map_target', {from: from + 1}) :
        attack ? t('map_source') :
        places.size ? t('map_place_hint') : t('map_pass_hint');
      if (!attack && attacks.length) control('attack', 'map_attack');
      if (attack && places.size) control('place', 'map_place');
      if (from !== null) control('cancel', 'map_cancel');
      control('pass', 'pass');
    }
    if (hint) labelLines(scene, 'hint', hint, 16, 132, '#ffe4ac', 20, 34);

    const last = view.last;
    const destinations = new Set(attacks.filter(action => action.from === from).map(action => action.to));
    ROUTES.forEach(([start, end]) => {
      const aimed = attack && ((start === from && destinations.has(end)) || (end === from && destinations.has(start)));
      scene.paths.push({id: 'route_' + start + '_' + end, points: [REGIONS[start], REGIONS[end]],
        width: aimed ? 6 : 4, color: aimed ? '#ffdc86' : '#8aabba'});
    });
    view.panels.find(panel => panel.id === 'map').items.forEach((item, region) => {
      const tile = /^(\d+): (?:P(\d) x(\d+)|-) ★(\d)$/.exec(item.t);
      const [, number, owner, units, stars] = tile;
      const {x, y} = REGIONS[region];
      const selected = attack && from === region;
      const legalTap = !attack ? places.has(region) : from === null ? origins.has(region) : destinations.has(region);
      const recent = last && (last.place === region || last.from === region || last.to === region);
      const detail = owner ? owner + ' · ×' + units : '—';
      const color = owner ? '#142432' : '#f1f5fa';
      const aria = owner ? t('map_owned', {region: number, name: names[Number(owner) - 1], units, stars})
        : t('map_empty', {region: number, stars});
      scene.pieces.push({id: 'tile_' + region, type: 'region_' + (owner || 'empty'),
        board: 'table', position: {x, y}, aria_label: aria, actions: []});
      label('region_name_' + region, number + ' · ★' + stars, x - 36, y - 29, 19, color);
      label('region_units_' + region, detail, x - 36, y - 3, 20, color);
      if (legalTap) scene.targets.push({id: 'region_' + region, board: 'table', position: {x, y},
        aria_label: t(!attack ? 'map_place_on' : from === null ? 'map_attack_from' : 'map_attack_to', {region: number}),
        color: '#ffdc86', hit_area: {x: -49, y: -38, width: 98, height: 76}});
      if (selected || recent) scene.paths.push({id: 'mark_' + region,
        points: [{x: x - 40, y: y + 40}, {x: x + 40, y: y + 40}],
        width: 5, color: selected ? '#ffdc86' : '#a0c2d2'});
    });

    if (last) {
      const name = names[last.seat];
      if (last.place !== undefined) labelLines(scene, 'last', t('map_placed', {name, region: last.place + 1}), 16, 494, '#e0eef2');
      else if (last.pass) labelLines(scene, 'last', t('map_passed', {name}), 16, 494, '#e0eef2');
      else {
        const values = {from: last.from + 1, to: last.to + 1, name, attack: last.attack, defense: last.defense};
        const key = last.captured === undefined ? 'map_attacked' : last.captured ? 'map_captured' : 'map_held';
        labelLines(scene, 'last', t(key, values), 16, 494, '#e0eef2', 18, 39);
        if (last.captured !== undefined) label('rolls', t('map_rolls', values), 16, 538, 17);
      }
    }
    return {scene, local_state: {key, attack, from}, ...(move ? {make_move: move} : {})};
  },
};
