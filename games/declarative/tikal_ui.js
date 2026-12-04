const COLORS = ['#acd9fc', '#ffd28e', '#a6e0b7', '#e3c2fa'];

function shortName(name) {
  const chars = Array.from(name);
  return chars.length > 12 ? chars.slice(0, 11).join('') + '…' : name;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, params = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(params[name]));
    const names = state.players.map(player => shortName(player.name));
    const done = view.over || state.status === 'over';
    const current = (state.turn_of_player_indices || [])[0];
    const active = !done && !state.replay && state.status === 'ongoing' &&
      current === view.cur && state.acting_for_player_index === current;
    const legal = active ? view.legal.map(entry => entry.move) : [];
    const places = new Map(legal.filter(move => move.place !== undefined).map(move => [move.place, move]));
    const attacks = legal.filter(move => move.from !== undefined);
    const origins = new Set(attacks.map(move => move.from));
    const key = (state.move_count ?? 0) + ':' + current;
    let attack = attacks.length > 0 && (!places.size || (previous?.key === key && previous.attack));
    let from = attack && previous?.key === key && origins.has(previous.from) ? previous.from : null;
    let move;

    if (active && event?.type === 'tap') {
      if (event.id === 'attack' && attacks.length) attack = true;
      if (event.id === 'place' && places.size) { attack = false; from = null; }
      if (event.id === 'cancel') from = null;
      if (event.id === 'pass') move = legal.find(option => option.pass);
      const match = /^region_(\d)$/.exec(event.id);
      if (match) {
        const region = Number(match[1]);
        if (!attack) move = places.get(region);
        else if (from === null && origins.has(region)) from = region;
        else move = attacks.find(option => option.from === from && option.to === region);
      }
    }

    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#f7f3e6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const lines = (id, text, x, y, size, width, color) => {
      const chars = Array.from(text);
      let index = 0;
      while (chars.length) {
        const limit = Math.min(width, chars.length);
        const space = chars.slice(0, limit + 1).lastIndexOf(' ');
        const length = chars.length > limit && space >= width / 2 ? space : limit;
        label(id + '_' + index, chars.splice(0, length).join(''), x, y + index * (size + 3), size, color);
        if (chars[0] === ' ') chars.shift();
        index++;
      }
    };
    const control = (id, key) => scene.controls.push({id, kind: 'button', label: t(key)});
    const winners = view.winners.map(seat => names[seat]);
    const status = state.replay ? t('replay', state.replay) :
      done ? winners.length === 1 ? t('over_wins', {name: winners[0]})
        : t(winners.length > 1 ? 'map_tie' : 'over_none') :
      current === undefined ? t('waiting_platform') :
      t(active ? 'map_your_turn' : 'map_turn', {name: names[current], round: 9 - view.status.p.count});
    lines('status', status, 13, 8, 19, 35, '#ffe3a3');

    const reserves = view.panels.find(panel => panel.id === 'reserve').items;
    names.forEach((name, seat) => {
      const x = 16 + (seat % 2) * 190;
      const y = 56 + Math.floor(seat / 2) * 42;
      const marker = done ? (view.winners.includes(seat) ? '★ ' : '') : current === seat ? '› ' : '';
      label('player_' + seat, marker + (seat + 1) + ' · ' + name, x, y, 16, COLORS[seat]);
      label('score_' + seat, t(done ? 'map_final' : 'map_score',
        {score: view.scores[seat], reserve: reserves[seat].p.reserve}), x, y + 20, 14);
    });

    if (active) {
      const hint = from !== null ? t('map_choose_target', {region: from + 1}) :
        attack ? t('map_choose_source') : places.size ? t('map_choose_place') : t('map_choose_pass');
      lines('hint', hint, 13, 144, 16, 41, '#ffe3a3');
      if (!attack && attacks.length) control('attack', 'map_attack');
      if (attack && places.size) control('place', 'map_place');
      if (from !== null) control('cancel', 'map_cancel');
      control('pass', 'pass');
    }

    const last = view.last;
    const destinations = new Set(attacks.filter(option => option.from === from).map(option => option.to));
    const regions = view.panels.find(panel => panel.id === 'map').items;
    regions.forEach(({p}, index) => {
      const x = 67 + (index % 3) * 128;
      const y = 214 + Math.floor(index / 3) * 72;
      const selected = attack && from === index;
      const legalTap = !attack ? places.has(index) : from === null ? origins.has(index) : destinations.has(index);
      const recent = last && (last.place === index || last.from === index || last.to === index);
      const occupied = p.owner >= 0;
      const darkText = occupied || legalTap;
      const ink = darkText ? '#182b22' : '#e5f6e7';
      const region = index + 1;
      const detail = occupied ? t('map_region_owner', {name: names[p.owner], units: p.units}) : t('map_empty');
      const action = !attack ? 'map_place_on' : from === null ? 'map_attack_from' : 'map_attack_to';
      scene.pieces.push({id: 'tile_' + index, type: selected ? 'selected' :
        legalTap ? 'available' : occupied ? 'seat_' + p.owner : 'open',
        board: 'table', position: {x, y}, aria_label: t('map_region_label', {region, stars: p.stars, detail}), actions: []});
      label('region_' + index + '_stars', region + ' · ' + '★'.repeat(p.stars), x - 46, y - 21, 17, ink);
      label('region_' + index + '_units', occupied ? (p.owner + 1) + ' · ×' + p.units : t('map_empty'),
        x - 46, y + 2, 16, ink);
      if (legalTap) {
        label('region_' + index + '_ready', '✓', x + 35, y + 1, 17, ink);
        scene.targets.push({id: 'region_' + index, board: 'table', position: {x, y},
          aria_label: t(action, {region, stars: p.stars, detail}),
          color: '#ffe3a3', hit_area: {x: -55, y: -29, width: 110, height: 58}});
      }
      if (selected || recent) scene.paths.push({id: 'mark_' + index,
        points: [{x: x - 46, y: y + 31}, {x: x + 46, y: y + 31}],
        width: 4, color: selected ? '#ffde94' : '#b2e5d9'});
    });

    if (last) {
      const name = names[last.seat];
      const params = {name, region: last.place + 1, from: last.from + 1, to: last.to + 1,
        attack: last.attack, defense: last.defense};
      const action = last.place !== undefined ? 'map_placed' : last.pass ? 'map_passed' :
        last.captured === undefined ? 'map_attacked' : last.captured ? 'map_captured' : 'map_held';
      lines('last', t(action, params), 13, 394, 16, 41, '#d0efe5');
      if (last.captured !== undefined) label('combat', t('map_totals', params), 13, 436, 15);
    } else if (!done) {
      lines('scoring', t('map_scoring'), 13, 394, 16, 41, '#d0efe5');
    }
    return {scene, local_state: {key, attack, from}, ...(move ? {make_move: move} : {})};
  },
};
