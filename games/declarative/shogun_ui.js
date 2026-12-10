const REGION_POINTS = [
  [49, 423], [111, 267], [210, 171], [309, 267],
  [371, 423], [300, 358], [210, 308], [120, 358]
];
const SEATS = ['①', '②', '③', '④'];
const COLORS = ['#ffd185', '#91e3dc', '#b5ccff', '#ecb6e9'];
const BOARD = 'map';
const TEXT = '#f3ece0';
const MUTED = '#ccd6d2';
const LEGAL = '#a9e7ca';
const ATTACK = '#ffbd9e';

function position(region) {
  const [x, y] = REGION_POINTS[region];
  return {x, y};
}

function markerPosition(region) {
  const {x, y} = position(region);
  return {x: x + 24, y: y - 24};
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const words = {...STRINGS, ...state.strings};
    const t = (key, params = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => String(params[name]));
    const scene = {pieces: [], labels: [], paths: []};
    const label = (id, text, x, y, size, color = TEXT, width = 394) => {
      const length = Array.from(text).reduce((units, char) =>
        units + (/\p{Script=Han}/u.test(char) ? 1 : 0.63), 0);
      scene.labels.push({id, text, x, y, font_size: Math.min(size, width / Math.max(length, 1)), color});
    };
    if (!view?.area) {
      label('waiting', t('waiting_platform'), 13, 14, 23);
      return {scene};
    }

    const {regions, links, reserve, round} = view.area;
    const ended = view.over || state.status === 'over';
    const live = !ended && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.cur && (state.turn_of_player_indices || []).includes(view.cur);
    const moves = live ? view.legal.map(entry => entry.move) : [];
    const deployments = new Map(moves.filter(move => move.place !== undefined).map(move => [move.place, move]));
    const attacks = moves.filter(move => move.from !== undefined);
    const origins = new Set(attacks.map(move => move.from));
    const key = state.move_count + ':' + view.cur;
    const prior = previous?.key === key ? previous : null;
    const tap = event?.type === 'tap' ? event.id : null;
    let attacking = origins.size > 0 && (!deployments.size || prior?.attacking === true);
    if (tap === 'attack' && origins.size) attacking = true;
    if (tap === 'deploy' && deployments.size) attacking = false;
    let origin = attacking && tap !== 'attack' && origins.has(prior?.origin) ? prior.origin : null;
    const regionTap = /^region_([0-7])$/.exec(tap || '');
    const region = regionTap ? Number(regionTap[1]) : null;
    let move;
    if (tap === 'pass') move = moves.find(option => option.pass);
    if (region !== null && attacking) {
      move = attacks.find(option => option.from === origin && option.to === region);
      if (origins.has(region)) origin = region === origin ? null : region;
    } else if (region !== null) {
      move = deployments.get(region);
    }
    const targets = new Set(attacks.filter(option => option.from === origin).map(option => option.to));

    function piece(id, type, position, extras = {}) {
      scene.pieces.push({id, type, board: BOARD, position, ...extras});
    }
    function button(id, copy, x, enabled, selected) {
      piece(id, selected ? 'mode_selected' : enabled ? 'mode' : 'mode_disabled', {x, y: 112}, {
        text: t(copy), aria_label: t(copy), actions: enabled ? ['tap'] : [],
        ...(selected ? {selected: true} : {})
      });
    }

    const names = state.players.map((player, seat) => {
      const chars = Array.from(player.name || String(seat + 1));
      const short = chars.length > 14 ? chars.slice(0, 13).join('') + '…' : chars.join('');
      return SEATS[seat] + ' ' + short;
    });
    const result = view.winners.length === 1 ? t('over_wins', {name: names[view.winners[0]]}) :
      view.winners.length > 1 ? t('over_draw', {names: view.winners.map(seat => SEATS[seat]).join(' · ')}) : t('over_none');
    const roundLabel = t('round_progress', {round});
    const heading = state.replay ? t('replay', state.replay) :
      ended ? result : t('active_seat', {name: names[view.cur]});
    label('heading', heading, 13, 10, 28, ended || state.replay ? TEXT : COLORS[view.cur]);
    if (state.replay && ended) label('replay_result', result, 13, 45, 22);
    else if (!ended) label('round', roundLabel, 13, 45, 21, MUTED);
    if (live) {
      const hint = attacking ? origin === null ? 'choose_origin' : 'choose_enemy' :
        deployments.size ? 'choose_deploy' : 'can_only_pass';
      label('action', t(hint), 13, 72, 19, attacking ? ATTACK : LEGAL);
      button('deploy', 'deploy', 75, deployments.size > 0, !attacking && deployments.size > 0);
      button('attack', 'attack', 210, origins.size > 0, attacking);
      button('pass', 'pass', 345, true, false);
    }

    const last = view.last;
    links.forEach(([from, to], index) => {
      const recent = last && ((last.from === from && last.to === to) || (last.from === to && last.to === from));
      const available = attacking && ((from === origin && targets.has(to)) || (to === origin && targets.has(from)));
      scene.paths.push({id: 'road_' + index, points: [position(from), position(to)],
        color: available ? ATTACK : recent ? '#f5d587' : '#607e76', width: available || recent ? 5 : 3});
    });

    regions.forEach(({owner, units, stars}, point) => {
      const playable = attacking ? origins.has(point) || targets.has(point) : deployments.has(point);
      const visual = owner === -1 ? 'neutral' : 'clan_' + owner;
      const {x, y} = position(point);
      if (playable || last?.place === point || last?.to === point) {
        piece('edge_' + point, playable ? (attacking ? 'attack_edge' : 'deploy_edge') : 'recent_edge', {x, y});
      }
      const args = {region: point + 1, name: names[owner], units, stars};
      const summary = t(owner < 0 ? 'empty_region' : 'held_region', args);
      const action = !playable ? '' : t(!attacking ? 'deploy_region' :
        targets.has(point) ? 'attack_region' : point === origin ? 'cancel_origin' : 'start_attack', args);
      piece('region_' + point, visual, {x, y}, {
        aria_label: action ? action + ' · ' + summary : summary, actions: playable ? ['tap'] : [],
        ...(point === origin ? {selected: true} : {})
      });
      label('number_' + point, String(point + 1), x - 27, y - 28, 19, '#172522', 32);
      label('stars_' + point, '★' + stars, x - 27, y - 9, 19, '#172522', 57);
      label('garrison_' + point, owner < 0 ? '—' : SEATS[owner] + ' ×' + units,
        x - 27, y + 11, 19, '#172522', 58);
    });

    if (last) {
      const args = {name: names[last.seat], from: last.from + 1, to: last.to + 1, region: last.place + 1};
      const target = last.place ?? last.to;
      if (target !== undefined) piece('last_marker', 'marker', markerPosition(target), {z: 3});
      let feedback;
      if (last.place !== undefined) feedback = t('last_deploy', args);
      else if (last.pass) feedback = t('last_pass', args);
      else {
        feedback = t(last.battle ? (last.battle.won ? 'last_capture' : 'last_defend') : 'last_attack', args);
        if (last.battle) label('battle_total', t('battle_total', last.battle), 13, 494, 18, MUTED);
      }
      label('last_action', feedback, 13, 469, 20);
    }

    names.forEach((name, seat) => {
      const x = seat % 2 === 0 ? 13 : 219;
      const y = 527 + Math.floor(seat / 2) * 49;
      label('seat_' + seat, name, x, y, 22, COLORS[seat], 188);
      label('seat_detail_' + seat, t('seat_detail', {score: view.scores[seat], reserve: reserve[seat]}),
        x, y + 24, 19, MUTED, 188);
    });
    return {scene, local_state: {key, attacking, origin: move ? null : origin}, ...(move ? {make_move: move} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last;
    if (!last || last.pass) return [];
    const to = markerPosition(last.place ?? last.to);
    const from = last.place !== undefined ? {x: to.x, y: to.y - 31} : markerPosition(last.from);
    return [{piece_id: 'last_marker', path: [from, to].map(position => ({board: BOARD, position})),
      duration_ms: 380, z: 60}];
  }
};
