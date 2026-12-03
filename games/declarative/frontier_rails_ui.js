const REGIONS = ['Y', 'R', 'O', 'B', 'G'];
const CITY_NODES = BOARD.cities.flat();
const CITY_AT = new Map(CITY_NODES.map((node, city) => [node, city]));

function point(node) {
  const row = Math.floor(node / 15);
  return {x: 37 + (node % 15) * 42 + (row % 2) * 21, y: 168 + row * 42};
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const actor = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const names = state.players.map(({name}) => Array.from(name).slice(0, 14).join(''));
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => values[arg] ?? '');
    const cityName = city => t('city_name', {region: t('region_' + REGIONS[Math.floor(city / 7)]), number: city % 7 + 1});
    const junctionName = node => CITY_AT.has(node) ? cityName(CITY_AT.get(node)) : t('junction', {
      row: Math.floor(node / 15) + 1, col: node % 15 + 1,
    });

    const lastRound = view.last_round;
    const key = state.move_count + ':' + actor;
    const summary = Boolean(lastRound && (event?.id === 'round_result' ? !previous?.summary :
      previous?.key === key && previous.summary));
    const phaseKey = view.phase === 'start' ? 'waiting_start' : 'waiting_build';
    let status = t('meta', {round: view.round, left: view.track_left});
    let hint = '';
    if (state.replay) {
      hint = t('history_view');
    } else if (state.status === 'over') {
      const winners = view.winners ?? [];
      status = winners.length === 1 ? t('player_wins', {name: names[winners[0]]}) :
        winners.length > 1 ? t('shared_win') : t('match_finished');
      if (view.phase === 'over') hint = t('game_over_line', {mark: view.threshold});
    } else if (active) {
      status = t('your_turn', {name: names[turn]});
      hint = t(view.phase === 'start' ? 'place_start' : view.legal.length ? 'build' : 'skip_hint', {points: view.points_left});
    } else if (turn != null) {
      hint = t(phaseKey, {name: names[turn]});
    }

    const scene = {pieces: [], paths: [], targets: [], controls: [], labels: []};
    const label = (id, text, x, y, font_size = 20, color = '#fff2db') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, rotation, scale) =>
      scene.pieces.push({id, type, text, position: {x, y}, rotation, scale, board: 'main', actions: []});
    const taps = new Map();
    const target = (id, x, y, width, height, aria_label, move) => {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
      taps.set(id, move);
    };

    label('status', status, 20, 14, 26);
    if (hint) label('hint', hint, 20, 48, 22, '#ffe29c');
    names.forEach((name, seat) => {
      const x = 29 + seat % 3 * 223;
      const y = 95 + Math.floor(seat / 3) * 34;
      if ((turn === seat && state.status === 'ongoing') || view.winners?.includes(seat)) {
        piece('highlight_seat_' + seat, 'active', x, y);
      }
      piece('seat_' + seat, 'player_' + seat, x, y, String(seat + 1));
      label('score_' + seat, name + ' · ' + view.scores[seat], x + 18, y - 13, 18);
    });

    if (!summary) {
      piece('map', 'map', 340, 382);
      const built = new Map(view.track);
      const legal = new Set(active ? view.legal : []);
      const latest = view.track[view.track.length - 1]?.[0];
      BOARD.edges.forEach(([a, b, cost], id) => {
        const from = point(a);
        const to = point(b);
        const x = (from.x + to.x) / 2, y = (from.y + to.y) / 2;
        const owner = built.get(id);
        if (owner != null || legal.has(id)) {
          const angle = Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;
          const scale = Math.hypot(to.x - from.x, to.y - from.y) / 42;
          if (id === latest) piece('latest', 'latest', x, y, undefined, angle, scale);
          const rail = owner == null ? 'rail_open' : 'rail_' + owner;
          piece('rail_' + id, rail, x, y, undefined, angle, scale);
          if (owner != null && cost === 2) piece('stripe_' + id, 'stripe', x, y, undefined, angle, scale);
        }
        if (legal.has(id)) {
          piece('cost_' + id, 'edge_hot', x, y, String(cost));
          target('edge_' + id, x, y, 20, 20,
            t('route_cost', {from: junctionName(a), to: junctionName(b), cost}), {edge: id});
        }
      });
      BOARD.rows.forEach((row, r) => Array.from(row).forEach((terrain, c) => {
        if (terrain === ' ') return;
        const node = r * 15 + c;
        const {x, y} = point(node);
        const city = CITY_AT.get(node);
        const own = view.my_cities.includes(city);
        const connected = view.connected.includes(city);
        const canStart = active && view.phase === 'start';
        if (own) piece('goal_' + node, 'goal', x, y);
        const far = BOARD.far.includes(city);
        const kind = city == null ? (canStart ? 'start_hot' : terrain === '^' ? 'ridge' : terrain === '~' ? 'stream' : 'junction') :
          far && names.length <= 3 ? 'city_inactive' : 'city_' + Math.floor(city / 7);
        piece('site_' + node, kind, x, y, city == null ? undefined : String(city % 7 + 1));
        if (connected) piece('linked_' + node, 'check', x + 12, y - 12, '✓');
        if (canStart) target('start_' + node, x, y, 40, 40, junctionName(node), {start: node});
      }));

      const starts = new Map();
      view.starts.forEach((node, seat) => {
        if (node == null) return;
        const sharing = starts.get(node) ?? [];
        sharing.push(seat);
        starts.set(node, sharing);
      });
      for (const [node, sharing] of starts) {
        const {x, y} = point(node);
        sharing.forEach((seat, i) => {
          const angle = -Math.PI / 2 + i * Math.PI / 3;
          piece('marker_' + seat, 'marker_' + seat, x + Math.cos(angle) * 17, y + Math.sin(angle) * 17, String(seat + 1));
        });
      }
      if (view.my_cities.length) {
        label('destinations', t('your_cities'), 20, 620, 21);
        view.my_cities.forEach((city, i) => {
          const x = 30 + i * 133;
          piece('ticket_' + city, 'city_' + Math.floor(city / 7), x, 663, String(city % 7 + 1));
          label('ticket_text_' + city, cityName(city), x + 16, 652, 16);
          if (view.connected.includes(city)) piece('ticket_check_' + city, 'check', x, 689, '✓');
        });
      }
      if (active && view.phase === 'build' && (view.built > 0 || !view.legal.length)) {
        scene.controls.push({id: 'end', kind: 'button', label: t('end_turn')});
        taps.set('end', {end: true});
      }
    } else {
      label('result', t('round_result', {round: lastRound.round}), 24, 167, 28);
      names.forEach((name, seat) => {
        const y = 223 + seat * 68;
        piece('result_seat_' + seat, 'player_' + seat, 33, y + 12, String(seat + 1));
        label('result_name_' + seat, name, 54, y, 21);
        label('result_score_' + seat, t('round_score', {lost: lastRound.lost[seat], score: lastRound.scores[seat]}), 335, y, 21);
        label('result_cities_' + seat, lastRound.cities[seat].map(cityName).join(' · '), 54, y + 28, 19);
      });
    }

    if (lastRound) scene.controls.push({
      id: 'round_result', kind: 'button',
      label: summary ? t('show_map') : t('round_result', {round: lastRound.round}),
    });
    const move = active && event?.type === 'tap' ? taps.get(event.id) : null;
    return {scene, local_state: {key, summary}, ...(move ? {make_move: move} : {})};
  },
};
