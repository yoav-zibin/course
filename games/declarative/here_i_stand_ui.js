
const REGIONS = [
  {x: 72, y: 324}, {x: 210, y: 324}, {x: 348, y: 324}, {x: 348, y: 414},
  {x: 348, y: 510}, {x: 210, y: 510}, {x: 72, y: 510}, {x: 72, y: 414},
];
const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [0, 4], [2, 6]];
const SEAT_COLORS = ['#edbd77', '#9bddcf', '#c4bbf8', '#f1a9a3'];

function link(a, b) {
  if (a === 0 && b === 4) return [REGIONS[0], {x: 14, y: 324}, {x: 14, y: 558},
    {x: 348, y: 558}, REGIONS[4]];
  if (a === 4 && b === 0) return link(0, 4).reverse();
  return [REGIONS[a], REGIONS[b]];
}

function lines(text, limit) {
  const result = [''];
  for (const word of text.split(/\s+/u)) {
    const i = result.length - 1;
    const combined = result[i] ? result[i] + ' ' + word : word;
    if (result[i] && combined.length > limit) result.push(word);
    else result[i] = combined;
  }
  return result;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) =>
      (strings[key] ?? key).replace(/\{(\w+)\}/g, (token, arg) => String(values[arg] ?? token));
    const names = state.players.map(player => {
      const name = Array.from(player.name);
      return name.length > 14 ? name.slice(0, 13).join('') + '…' : name.join('');
    });
    const done = view.over || state.status === 'over';
    const active = !done && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.cur && (state.turn_of_player_indices || []).includes(view.cur);
    const legal = active ? view.legal.map(entry => entry.move) : [];
    const places = new Map(legal.filter(move => move.place !== undefined).map(move => [move.place, move]));
    const attacks = legal.filter(move => move.from !== undefined);
    const sources = new Set(attacks.map(move => move.from));
    const key = (state.move_count ?? 0) + ':' + view.cur;
    const saved = active && previous?.key === key ? previous : {};
    let mode = places.size ? saved.mode || 'place' : 'attack';
    let source = mode === 'attack' && sources.has(saved.source) ? saved.source : null;
    let move;
    if (active && event?.type === 'tap') {
      if (event.id === 'attack' && attacks.length) {
        mode = 'attack';
      } else if (event.id === 'place' && places.size) {
        mode = 'place';
        source = null;
      } else if (event.id === 'pass') {
        move = legal.find(action => action.pass === 1);
      } else if (/^region_[0-7]$/.test(event.id)) {
        const region = Number(event.id.slice(7));
        if (mode === 'place') {
          move = places.get(region);
        } else if (sources.has(region)) {
          source = source === region ? null : region;
        } else {
          move = attacks.find(action => action.from === source && action.to === region);
        }
      }
    }

    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#e6eef1') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const wrap = (id, text, y, size, limit, color) =>
      lines(text, limit).forEach((line, i) => label(id + '_' + i, line, 16, y + i * (size + 3), size, color));
    const path = (id, points, color, width) => scene.paths.push({id, points, color, width});
    const button = (id, key) => scene.controls.push({id, label: t(key), kind: 'button'});
    const winnerSeats = view.winners.map(seat => seat + 1).join(', ');
    let status = t('waiting_platform');
    if (done) {
      status = view.winners.length === 1 ? t('over_wins', {name: names[view.winners[0]]}) :
        view.winners.length > 1 ? t('tie_result', {names: winnerSeats}) : t('over_none');
    } else if (active) {
      status = t('your_action');
    } else if (view.cur !== null && names[view.cur]) {
      status = t('waiting_for', {names: names[view.cur]});
    }
    wrap('status', state.replay ? t('replay', state.replay) : status, 12, 20, 34, '#fff6e5');
    const hint = mode === 'place' ? 'place_hint' :
      source !== null ? 'target_hint' : attacks.length ? 'source_hint' : 'pass_hint';
    if (state.replay && done) {
      wrap('instruction', status, 54, 17, 40);
    } else if (active) {
      wrap('instruction', t(hint, {region: source + 1}), 54, 17, 40);
    }
    if (!done && view.status?.p) {
      label('round', t('round_left', view.status.p), 16, 96, 15, '#b7cfd5');
    }

    for (let seat = 0; seat < view.n; seat++) {
      const x = 16 + 202 * (seat % 2);
      const y = 122 + 55 * Math.floor(seat / 2);
      const name = t(seat === state.my_player_index ? 'player_you' : 'player_plain', {name: names[seat]});
      label('seat_' + seat, (seat + 1) + ' · ' + name, x, y, 15, SEAT_COLORS[seat]);
      label('score_' + seat, t('seat_points', {score: view.scores[seat]}), x, y + 21, 15);
      label('reserve_' + seat, t('seat_reserve', {count: view.territory.reserve[seat]}), x + 88, y + 21, 15);
      if (done ? view.winners.includes(seat) : seat === view.cur) {
        path('marked_seat_' + seat, [{x, y: y + 43}, {x: x + 185, y: y + 43}], SEAT_COLORS[seat], 3);
      }
    }

    const last = view.last;
    const lastY = view.n > 2 ? 233 : 189;
    if (last?.place !== undefined) {
      wrap('last', t('last_place', {name: names[last.seat], region: last.place + 1}), lastY, 17, 40);
    } else if (last?.from !== undefined) {
      wrap('last', t(last.captured ? 'last_capture' : 'last_defend', {from: last.from + 1, to: last.to + 1}),
        lastY, 17, 40);
      label('battle', t('battle_totals', last), 16, lastY + 41, 15, '#b7cfd5');
    } else if (last?.pass) {
      wrap('last', t('last_pass', {name: names[last.seat]}), lastY, 17, 40);
    }

    LINKS.forEach(([a, b]) => path('link_' + a + '_' + b, link(a, b), '#789198', 3));
    if (last?.from !== undefined) {
      path('last_route', link(last.from, last.to), '#f5a489', 6);
    }
    attacks.filter(action => action.from === source).forEach(action =>
      path('attack_route_' + action.to, link(source, action.to), '#fff2ab', 6));

    view.territory.regions.forEach(({owner, units, stars}, region) => {
      const position = REGIONS[region];
      const id = 'region_' + region;
      const {x, y} = position;
      const place = mode === 'place' && places.has(region);
      const from = mode === 'attack' && sources.has(region);
      const target = mode === 'attack' && attacks.some(action => action.from === source && action.to === region);
      const regionParams = {region: region + 1, stars, name: names[owner], units};
      const description = t(owner < 0 ? 'region_empty' : 'region_held', regionParams);
      const action = place ? 'place_region' : target ? 'attack_region' :
        from ? region === source ? 'cancel_source' : 'choose_source' : null;
      const border = region === source ? 'selected' :
        region === last?.place || region === last?.from || region === last?.to ? 'last' : 'base';
      scene.pieces.push({id: 'land_' + region, type: 'land_' + (owner + 1) + '_' + border, board: 'table', position,
        aria_label: description, actions: []});
      label(id + '_stars', (region + 1) + ' · ' + '★'.repeat(stars), x - 35, y - 19, 15, '#172631');
      label(id + '_units', owner < 0 ? '—' : (owner + 1) + ' · ×' + units, x - 35, y + 3, 15, '#172631');
      if (action) {
        scene.targets.push({id, board: 'table', position, color: '#fff2ab',
          aria_label: t(action, {region: region + 1}) + '. ' + description,
          hit_area: {x: -44, y: -28, width: 88, height: 56}});
      }
    });
    if (active) {
      if (mode === 'place' && attacks.length) button('attack', 'attack_action');
      if (mode === 'attack' && places.size) button('place', 'place_action');
      button('pass', 'pass');
    }
    return {scene, local_state: {key, mode, source}, ...(move ? {make_move: move} : {})};
  },
};
