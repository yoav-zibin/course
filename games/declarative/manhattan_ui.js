const COLOR = {
  ink: '#172531', paper: '#edf2f5', quiet: '#b9cad4', gold: '#ffd87b',
  place: '#51d9ad', attack: '#ffab82', link: '#718799',
};
const SEATS = ['#ffcc89', '#9be5cd', '#a9caff', '#e9c0fa'];

function shortName(name, length) {
  const characters = Array.from(name);
  return characters.length <= length ? name : characters.slice(0, length - 1).join('') + '…';
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    if (!view?.panels) return {scene};
    const t = (key, args = {}) => (state.strings?.[key] ?? WORDS[key]).replace(/\{(\w+)\}/g, (_, name) => String(args[name]));
    const tap = event?.type === 'tap' ? event.id : null;
    const done = view.over || state.status === 'over';
    const active = !done && !state.replay && state.status === 'ongoing'
      && state.acting_for_player_index === view.cur && (state.turn_of_player_indices || []).includes(view.cur);
    const playerName = (seat, size = 14) => shortName(state.players[seat].name, size);
    const map = view.panels.find(panel => panel.id === 'map').items.map(item => item.p);
    const reserves = view.panels.find(panel => panel.id === 'reserve').items.map(item => item.p.units);
    const legal = active ? view.legal.map(entry => entry.move) : [];
    const placements = new Map(legal.filter(move => move.place !== undefined).map(move => [move.place, move]));
    const attacks = legal.filter(move => move.from !== undefined);
    const pass = legal.find(move => move.pass);
    const sources = new Set(attacks.map(move => move.from));
    const key = [state.move_count, view.cur, state.acting_for_player_index, active].join(':');
    let mode = placements.size ? 'place' : 'attack';
    let source = null;
    if (active && previous?.key === key) {
      mode = previous.mode;
      source = sources.has(previous.source) ? previous.source : null;
    }
    if (active && ((tap === 'attack_mode' && attacks.length) || (tap === 'place_mode' && placements.size))) {
      mode = tap === 'attack_mode' ? 'attack' : 'place';
      source = null;
    }
    if (mode === 'attack' && tap?.startsWith('from_')) {
      const region = Number(tap.slice(5));
      if (sources.has(region)) source = region === source ? null : region;
    }
    const destinations = new Map(attacks.filter(move => move.from === source).map(move => [move.to, move]));
    const moves = new Map();
    const label = (id, text, x, y, font_size, color = COLOR.paper) => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    function wrapped(id, text, y, size, limit, color) {
      const lines = [];
      let line = '';
      for (const word of text.split(/\s+/u)) {
        if (line && Array.from(line + ' ' + word).length > limit) {
          lines.push(line);
          line = '';
        }
        line += (line ? ' ' : '') + word;
      }
      if (line) lines.push(line);
      lines.forEach((part, index) => label(id + '_' + index, part, 14, y + index * (size + 3), size, color));
    }
    function button(id, text, move) {
      scene.controls.push({id, kind: 'button', label: text});
      if (move) moves.set(id, move);
    }
    function piece(id, type, position, aria_label) {
      scene.pieces.push({id, type, position, board: 'table', actions: [], ...(aria_label ? {aria_label} : {})});
    }
    function path(id, points, color, width) {
      scene.paths.push({id, points, color, width});
    }

    let status;
    if (state.replay) status = t('replay', state.replay);
    else if (done) {
      status = view.winners.length === 1 ? t('over_wins', {name: playerName(view.winners[0])})
        : view.winners.length > 1 ? t('shared_win') : t('over_none');
    } else if (active) status = t('turn_count', view.status.p);
    else if (view.cur !== null) status = t('waiting_for', {names: playerName(view.cur)});
    else status = t('waiting_platform');
    wrapped('status', status, 8, 22, 29, COLOR.gold);

    let hint = t('score_rule');
    if (active) {
      if (mode === 'place') hint = t('place_hint');
      else if (source !== null) hint = t('target_hint', {region: source + 1});
      else hint = t(attacks.length ? 'source_hint' : 'pass_hint');
    }
    wrapped('hint', hint, 61, 17, 39, COLOR.paper);

    const center = region => ({x: 72 + region % 3 * 123, y: 137 + Math.floor(region / 3) * 106});
    for (let region = 0; region < map.length; region++) {
      const here = center(region);
      if (region % 3 < 2) path('east_' + region, [{x: here.x + 51, y: here.y}, {x: here.x + 72, y: here.y}], COLOR.link, 4);
      if (region < 6) path('south_' + region, [{x: here.x, y: here.y + 42}, {x: here.x, y: here.y + 64}], COLOR.link, 4);
    }

    const last = view.last;
    const lastRegion = last?.place ?? last?.to;
    for (const region of map) {
      const {index, owner, units, stars} = region;
      const position = center(index);
      const placement = mode === 'place' && placements.get(index);
      const readySource = mode === 'attack' && sources.has(index);
      const destination = mode === 'attack' && destinations.get(index);
      const marked = lastRegion === index || last?.from === index;
      piece('district_' + index, owner < 0 ? 'district_empty' : 'district_' + owner, position,
        t(owner < 0 ? 'empty_summary' : 'held_summary', {region: index + 1, stars, units, seat: owner + 1}));
      if (marked || index === source) {
        const {x, y} = position;
        const border = [{x:x-51,y:y-42},{x:x+51,y:y-42},{x:x+51,y:y+42},{x:x-51,y:y+42},{x:x-51,y:y-42}];
        path('marker_' + index, border, index === source ? COLOR.attack : COLOR.gold, 3);
      }
      const left = position.x - 42;
      label('number_' + index, String(index + 1), left, position.y - 35, 20, COLOR.ink);
      label('stars_' + index, '★'.repeat(stars), left + 26, position.y - 32, 16, COLOR.ink);
      label('owner_' + index, owner < 0 ? t('empty') : '#' + (owner + 1) + ' · ×' + units,
        left, position.y - 4, 19, COLOR.ink);

      let target;
      if (placement) target = {id: 'place_' + index, key: 'place_at', marker: '＋', color: COLOR.place, move: placement};
      else if (destination) target = {id: 'to_' + index, key: 'attack_at', marker: '↗', color: COLOR.attack, move: destination};
      else if (readySource) target = {id: 'from_' + index, key: 'select_source', marker: index === source ? '✓' : '↗', color: COLOR.attack};
      if (target) {
        const anchor = {x: position.x + 33, y: position.y + 26};
        scene.targets.push({id: target.id, board: 'table', position: anchor,
          aria_label: t(target.key, {region: index + 1}), color: target.color,
          hit_area: {x: -84, y: -68, width: 102, height: 84}});
        label('action_' + index, target.marker, anchor.x - 8, anchor.y - 11, 17, COLOR.ink);
        if (target.move) moves.set(target.id, target.move);
      }
    }

    if (last) {
      const name = playerName(last.seat, 10);
      if (last.place !== undefined) wrapped('last', t('last_place', {name, region: last.place + 1}), 396, 17, 39, COLOR.quiet);
      else if (last.pass) wrapped('last', t('last_pass', {name}), 396, 17, 39, COLOR.quiet);
      else {
        const captured = last.captured ?? map[last.to].owner === last.seat;
        const result = captured ? 'last_capture' : 'last_defended';
        wrapped('last', t(result, {name, from: last.from + 1, to: last.to + 1}), 396, 17, 39, COLOR.quiet);
        if (last.attack !== undefined) label('battle', t('battle_totals', {attack: last.attack, defense: last.defense}), 14, 439, 16, COLOR.quiet);
      }
    }

    for (let seat = 0; seat < view.n; seat++) {
      const x = 14 + 187 * (seat % 2);
      const y = 475 + Math.floor(seat / 2) * 44;
      const win = done && view.winners.includes(seat);
      const onTurn = !done && view.cur === seat;
      const mark = win ? '◆ ' : onTurn ? '▶ ' : '';
      const own = state.my_player_index === seat;
      label('seat_' + seat, mark + '#' + (seat + 1) + ' ' + (own ? t('you') : playerName(seat, 11)),
        x, y, 17, SEATS[seat]);
      label('score_' + seat, t('seat_score', {points: view.scores[seat], units: reserves[seat]}),
        x, y + 20, 15, COLOR.paper);
    }
    if (active) {
      if (mode === 'place' && attacks.length) button('attack_mode', t('attack_mode'));
      if (mode === 'attack' && placements.size) button('place_mode', t('place_mode'));
      if (pass) button('pass_1', t('pass'), pass);
    }
    const move = moves.get(tap);
    return {scene, local_state: {key, mode, source}, ...(move ? {make_move: move} : {})};
  },
};
