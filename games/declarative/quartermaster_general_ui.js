const REGIONS = [
  [210, 153], [312, 185], [366, 257], [312, 329],
  [210, 361], [108, 329], [54, 257], [108, 185],
];
const SEAT_COLORS = ['#ffcf97', '#a8ebdf', '#c9caff'];
const GOLD = '#ffd281';

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const {view} = state;
    const t = (key, values = {}) =>
      state.strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg]));
    const name = seat => {
      const chars = Array.from(state.players[seat]?.name ?? String(seat + 1));
      return chars.length <= 11 ? chars.join('') : chars.slice(0, 10).join('') + '…';
    };
    const active = !view.over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.cur && (state.turn_of_player_indices ?? []).includes(view.cur);
    const legal = active ? view.legal.map(entry => entry.move) : [];
    const placements = legal.filter(move => move.place !== undefined);
    const attacks = legal.filter(move => move.from !== undefined);
    const sources = new Set(attacks.map(move => move.from));
    const key = state.move_count + ':' + view.cur;
    let attackMode = attacks.length > 0 && (!placements.length || (previous?.key === key && previous.attackMode));
    let source = attackMode && previous?.key === key && sources.has(previous.source) ? previous.source : null;
    const tap = event?.type === 'tap' ? event.id : null;
    if (tap === 'attack_mode' && attacks.length) attackMode = true;
    if (tap === 'place_mode' && placements.length) {
      attackMode = false;
      source = null;
    }
    if (tap === 'cancel_source') source = null;
    if (attackMode && tap?.startsWith('region_')) {
      const region = Number(tap.slice('region_'.length));
      if (sources.has(region)) source = source === region ? null : region;
    }

    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const moves = new Map();
    const label = (id, text, x, y, font_size, color = '#edf6f1') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const lines = (id, text, y, color, columns = 36) => {
      const wrapped = [''];
      for (const word of text.split(/\s+/u)) {
        const i = wrapped.length - 1;
        if (wrapped[i] && wrapped[i].length + word.length >= columns) wrapped.push(word);
        else wrapped[i] += (wrapped[i] ? ' ' : '') + word;
      }
      wrapped.forEach((line, i) => label(id + '_' + i, line, 12, y + i * 21, 18, color));
    };
    const control = (id, text, move) => {
      scene.controls.push({id, kind: 'button', label: t(text)});
      if (move) moves.set(id, move);
    };
    const target = (id, region, text, move) => {
      const [x, y] = REGIONS[region];
      scene.targets.push({id, board: 'map', position: {x, y}, color: GOLD, aria_label: text,
        hit_area: {x: -44, y: -31, width: 88, height: 62}});
      if (move) moves.set(id, move);
    };

    const winners = view.winners.map(name);
    const outcome = winners.length === 1 ? t('over_wins', {name: winners[0]}) :
      winners.length ? t('over_draw', {names: winners.join(', ')}) : t('over_none');
    const status = state.replay ? t('replay', state.replay) :
      view.over || state.status === 'over' ? outcome :
      active ? t('round_your_turn', {round: view.round}) :
      t('round_other_turn', {round: view.round, name: name(view.cur)});
    lines('status', status, 9, GOLD);
    view.scores.forEach((score, seat) => {
      const x = 12 + seat * 138;
      const color = SEAT_COLORS[seat];
      label('seat_' + seat, (view.cur === seat && !view.over ? '▸ ' : '') + name(seat), x, 55, 17, color);
      label('score_' + seat, t('seat_stats', {seat: seat + 1, score, reserve: view.reserve[seat]}),
        x, 77, 15, color);
    });

    const last = view.last;
    const destinations = attackMode ? attacks.filter(move => move.from === source) : [];
    for (const [from, to] of view.links) {
      const selected = destinations.some(move => move.to === (from === source ? to : to === source ? from : -1));
      const fought = last && ((last.from === from && last.to === to) || (last.from === to && last.to === from));
      scene.paths.push({id: 'link_' + from + '_' + to, points: [from, to].map(i => {
        const [x, y] = REGIONS[i];
        return {x, y};
      }), width: selected || fought ? 5 : 3, color: selected ? GOLD : fought ? '#ef996c' : '#617a79'});
    }

    const drops = destinations.map(move => 'attack_to_' + move.to);
    REGIONS.forEach(([x, y], i) => {
      const owner = view.owner[i];
      const id = 'region_' + i;
      const text = (i + 1) + '  ★' + view.stars[i];
      const garrison = owner < 0 ? '—' : t('garrison', {seat: owner + 1, units: view.units[i]});
      scene.pieces.push({id, type: owner < 0 ? 'neutral' : 'owner_' + owner, board: 'map',
        position: {x, y}, aria_label: text + ' · ' + garrison,
        ...(attackMode && sources.has(i) ? {actions: ['tap', ...(source === i ? ['move'] : [])],
          ...(source === i ? {move_targets: drops} : {})} : {actions: []})});
      label(id + '_stars', text, x - 32, y - 24, 20, '#142825');
      label(id + '_units', garrison, x - 32, y + 1, 16, '#142825');
      if (attackMode && sources.has(i)) {
        scene.paths.push({id: id + '_marker', width: 4, color: GOLD,
          points: [{x: x - 37, y: y + 26}, {x: x + 37, y: y + 26}]});
      }
    });

    if (active) {
      if (attackMode) {
        for (const move of destinations) target('attack_to_' + move.to, move.to,
          t('attack_region', {from: move.from + 1, to: move.to + 1}), move);
        if (source !== null) control('cancel_source', 'clear_source');
        if (placements.length) control('place_mode', 'place_mode');
      } else {
        for (const move of placements) target('place_' + move.place, move.place,
          t('place_region', {region: move.place + 1}), move);
        if (attacks.length) control('attack_mode', 'attack_mode');
      }
      control('pass', 'pass', legal.find(move => move.pass));
      const hint = attackMode ? source === null ? 'choose_source' : 'choose_target' :
        placements.length ? 'choose_placement' : 'only_pass';
      lines('hint', t(hint), 99, '#d7e9e6', 43);
    }
    if (last) {
      const player = name(last.seat);
      const feedback = last.from !== undefined ? t(last.captured ? 'last_capture' : 'last_hold', {
        player, from: last.from + 1, to: last.to + 1, attack: last.attack, defense: last.defense,
      }) : last.place !== undefined ? t('last_place', {player, region: last.place + 1}) :
        t('last_pass', {player});
      lines('feedback', feedback, 405, '#ffe2b6', 42);
    }

    const drag = event?.type === 'drop' && source !== null && event.piece_id === 'region_' + source;
    const move = moves.get(drag ? event.target_id : tap);
    return {scene, local_state: {key, attackMode, source}, ...(move ? {make_move: move} : {})};
  },
};
