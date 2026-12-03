const REGIONS = [[61, 235], [184, 235], [312, 235], [365, 325], [311, 414], [184, 414], [283, 325]];
const SEAT_COLORS = ['#ffcf97', '#a8ebdf', '#c9caff', '#f8bdd7'];
const GOLD = '#ffd281';
const COPPER = '#f1a577';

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
    const done = view.over || state.status === 'over';
    const active = !done && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.cur && (state.turn_of_player_indices ?? []).includes(view.cur);
    const legal = active ? view.legal.map(entry => entry.move) : [];
    const placements = legal.filter(move => move.place !== undefined);
    const attacks = legal.filter(move => move.from !== undefined);
    const sources = new Set(attacks.map(move => move.from));
    const key = state.move_count + ':' + view.cur;
    const tap = event?.type === 'tap' ? event.id : null;
    let attackMode = attacks.length > 0 && (!placements.length || (previous?.key === key && previous.attackMode));
    let source = attackMode && previous?.key === key && sources.has(previous.source) ? previous.source : null;
    if (tap === 'attack_mode' && attacks.length) attackMode = true;
    if (tap === 'place_mode' && placements.length) {
      attackMode = false;
      source = null;
    }
    if (tap === 'clear_source') source = null;
    if (attackMode && tap?.startsWith('source_')) {
      const region = Number(tap.slice('source_'.length));
      if (sources.has(region)) source = source === region ? null : region;
    }

    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const moves = new Map();
    const label = (id, text, x, y, font_size, color = '#edf6f1') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const lines = (id, text, y, color, width = 43) => {
      const wrapped = [''];
      for (const word of text.split(/\s+/u)) {
        const i = wrapped.length - 1;
        if (wrapped[i] && wrapped[i].length + word.length >= width) wrapped.push(word);
        else wrapped[i] += (wrapped[i] ? ' ' : '') + word;
      }
      wrapped.forEach((line, i) => label(id + '_' + i, line, 14, y + i * 18, 17, color));
    };
    const control = (id, key, move) => {
      scene.controls.push({id, kind: 'button', label: t(key)});
      if (move) moves.set(id, move);
    };
    const point = i => ({x: REGIONS[i][0], y: REGIONS[i][1]});
    const target = (id, i, text, move) => {
      scene.targets.push({id, board: 'map', position: point(i), color: GOLD, aria_label: text,
        hit_area: {x: -38, y: -31, width: 76, height: 62}});
      if (move) moves.set(id, move);
    };
    const winners = view.winners.map(name);
    const outcome = winners.length === 1 ? t('over_wins', {name: winners[0]}) :
      winners.length ? t('over_draw', {names: winners.join(', ')}) : t('over_none');
    const round = Math.floor(view.actions / view.n) + 1;
    const status = state.replay ? t('replay', state.replay) : done ? outcome :
      t(active ? 'active_round' : 'waiting_round', {round, name: name(view.cur)});
    lines('status', status, 12, GOLD);
    view.scores.forEach((score, seat) => {
      const x = 14 + (seat % 2) * 204;
      const y = 55 + Math.floor(seat / 2) * 44;
      const marked = done ? view.winners.includes(seat) : view.cur === seat;
      label('seat_' + seat, (marked ? '▸ ' : '') + (seat + 1) + ' · ' +
        t(state.my_player_index === seat ? 'player_you' : 'player_plain', {name: name(seat)}),
        x, y, 17, SEAT_COLORS[seat]);
      label('score_' + seat, t(done ? 'final_score' : 'seat_stats', {score, reserve: view.reserve[seat]}),
        x, y + 20, 15, SEAT_COLORS[seat]);
    });

    const destinations = attacks.filter(move => move.from === source);
    const last = view.last;
    for (const [from, to] of view.links) {
      const linked = destinations.some(move => move.to === (from === source ? to : to === source ? from : -1));
      const fought = last && ((last.from === from && last.to === to) || (last.from === to && last.to === from));
      scene.paths.push({id: 'link_' + from + '_' + to, points: [point(from), point(to)],
        width: linked || fought ? 5 : 3, color: linked ? GOLD : fought ? COPPER : '#6f9290'});
    }
    REGIONS.forEach(([x, y], i) => {
      const owner = view.owner[i];
      const id = 'region_' + i;
      const stars = (i + 1) + ' · ★' + view.stars[i];
      const units = owner < 0 ? '—' : t('garrison', {seat: owner + 1, units: view.units[i]});
      scene.pieces.push({id, type: owner < 0 ? 'neutral' : 'owner_' + owner,
        board: 'map', position: point(i), aria_label: stars + ' · ' + units, actions: []});
      label(id + '_stars', stars, x - 29, y - 23, 17, '#182725');
      label(id + '_units', units, x - 29, y + 2, 15, '#182725');
      if (i === source || i === last?.place || i === last?.to) {
        scene.paths.push({id: id + '_mark', width: 4, color: i === source ? GOLD : COPPER,
          points: [{x: x - 34, y: y + 36}, {x: x + 34, y: y + 36}]});
      }
      if (attackMode && sources.has(i)) {
        target('source_' + i, i, t('select_source', {region: i + 1}) + ' · ' + stars + ' · ' + units);
      }
      const move = attackMode ? destinations.find(m => m.to === i) : placements.find(m => m.place === i);
      if (move) target((attackMode ? 'attack_' : 'place_') + i, i,
        t(attackMode ? 'select_target' : 'select_place', {region: i + 1}) + ' · ' + stars + ' · ' + units, move);
    });

    if (active) {
      const hint = attackMode ? source === null ? 'choose_source' : 'choose_target' :
        placements.length ? 'choose_placement' : 'only_pass';
      lines('hint', t(hint), 153, '#d7e9e6');
      if (attackMode && placements.length) control('place_mode', 'place_mode');
      if (!attackMode && attacks.length) control('attack_mode', 'attack_mode');
      if (source !== null) control('clear_source', 'clear_source');
      control('pass', 'pass', legal.find(move => move.pass));
    }
    if (last) {
      const player = name(last.seat);
      const text = last.from !== undefined ? t(last.captured ? 'last_capture' : 'last_hold', {
        player, from: last.from + 1, to: last.to + 1,
      }) : last.place !== undefined ? t('last_place', {player, region: last.place + 1}) :
        t('last_pass', {player});
      lines('feedback', text, 460, COPPER);
      if (last.from !== undefined) label('battle', t('battle_totals', last), 14, 500, 15, '#edf6f1');
    }

    const move = moves.get(tap);
    return {scene, local_state: {key, attackMode, source}, ...(move ? {make_move: move} : {})};
  },
};
