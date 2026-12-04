// The compact BuildPlay map. Indices match the authoritative game rules.
const CITIES = [
  ['chicago', 69, 305], ['detroit', 226, 274], ['cleveland', 391, 260],
  ['pittsburgh', 526, 333], ['cincinnati', 501, 457], ['stlouis', 316, 463],
  ['milwaukee', 81, 449], ['toledo', 196, 373],
];
const LINKS = [[0, 7], [7, 1], [1, 2], [2, 3], [3, 4], [7, 6], [6, 5], [5, 2], [5, 4], [7, 5]];
const OWNERS = ['#a8c5e8', '#e7a9a1', '#edce88', '#a4ccb2'];
const COLORS = ['red', 'blue', 'green', 'yellow'];

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const actor = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const over = v.over || state.status === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay && actor != null && actor === turn;
    const tap = event?.type === 'tap' ? event.id : '';
    const t = (key, args = {}) => (state.strings?.[key] ?? key).replace(/\{(\w+)\}/g, (_, arg) => args[arg] ?? '');
    const names = state.players.map(p => Array.from(p.name).slice(0, 13).join(''));
    const cities = CITIES.map(([key]) => t('city_' + key));
    const linkName = link => t('link_label', {cityA: cities[LINKS[link][0]], cityB: cities[LINKS[link][1]]});
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const moves = new Map();
    const key = state.move_count + ':' + actor;
    const local = previous?.key === key ? {...previous} : {key, good: null, amount: 0};
    const label = (id, text, x, y, font_size, color = '#f7ead4') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, text, position: {x, y}, board: 'main', actions: []});
    const target = (id, x, y, width, height, aria_label, move) => {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
      if (move) moves.set(id, move);
    };
    const button = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      if (move) moves.set(id, move);
    };

    label('title', t('title'), 16, 9, 30);
    const status = state.replay ? t('replay', state.replay) : over
      ? !v.over ? t('over') : v.winners.length === 1 ? t('wins', {name: names[v.winners[0]]}) : t('tie')
      : active ? t('your_move', {name: names[turn]}) : t('waiting_for', {names: names[turn]});
    label('status', status, 16, 46, 23, '#ffdc8c');
    const phase = v.over ? t('final_scores')
      : t('phase_' + v.phase, {round: v.round, name: names[v.seat]});
    label('phase', phase, 16, 76, 20);

    for (const [seat, name] of names.entries()) {
      const x = 17 + seat % 2 * 289, y = 105 + Math.floor(seat / 2) * 42;
      piece('seat_' + seat, 'player_' + seat, x + 12, y + 12, String(seat + 1));
      label('seat_name_' + seat, name, x + 31, y, 19, seat === turn && !over ? '#ffdc8c' : '#f7ead4');
      label('score_' + seat, t('score_details', {cash: v.cash[seat], score: v.score[seat],
        points: v.finalScore[seat]}), x + 31, y + 21, 17);
      if (v.bids[seat] >= 0 && !over) {
        label('bid_' + seat, t('bid_value', {amount: v.bids[seat]}), x + 209, y, 16);
      }
    }

    const builds = active ? v.board_options.filter(m => m.action === 'build') : [];
    const shipments = active ? v.board_options.filter(m => m.action === 'deliver') : [];
    const selectableGoods = new Set(shipments.map(m => m.good));
    const pick = /^good_pick_(\d+)$/.exec(tap);
    if (pick && selectableGoods.has(Number(pick[1]))) {
      const good = Number(pick[1]);
      local.good = local.good === good ? null : good;
    }
    if (tap === 'clear_good' || !selectableGoods.has(local.good)) local.good = null;

    if (v.lastAction) {
      const last = v.lastAction;
      const args = {name: names[last.seat], amount: last.amount};
      let feedback;
      if (last.action === 'bid' && v.phase === 'act') {
        feedback = t('bid_paid', {name: names[v.order[0]], amount: v.bids[v.order[0]]});
      } else if (last.action === 'build') {
        feedback = t('last_build', {...args, link: linkName(last.link)});
      } else if (last.action === 'deliver') {
        feedback = t(last.complete ? 'last_delivery' : 'last_ship',
          {...args, good: last.good + 1, city: cities[last.to]});
      } else {
        feedback = t('last_' + last.action, args);
      }
      label('feedback', feedback, 16, 193, 19, '#bde6d4');
    }

    if (active && v.phase === 'act') {
      const hint = local.good != null ? 'ship_hint' : builds.length
        ? selectableGoods.size ? 'build_or_ship_hint' : 'build_hint'
        : selectableGoods.size ? 'cargo_hint' : 'pass_hint';
      label('hint', t(hint), 16, 221, 19, '#ffdc8c');
    } else if (v.phase === 'bid' && !over) {
      label('hint', t('bid_hint'), 16, 221, 18);
    }

    for (const [link, [a, b]] of LINKS.entries()) {
      const [, x1, y1] = CITIES[a], [, x2, y2] = CITIES[b];
      const x = (x1 + x2) / 2, y = (y1 + y2) / 2;
      const owner = v.links[link];
      const build = local.good == null ? builds.find(m => m.link === link) : null;
      const ship = shipments.find(m => m.good === local.good && m.link === link);
      scene.paths.push({id: 'route_' + link, points: [{x: x1, y: y1}, {x: x2, y: y2}],
        color: ship || build ? '#ffdc8c' : owner >= 0 ? OWNERS[owner] : '#a4b1aa',
        width: ship ? 10 : owner >= 0 ? 7 : build ? 5 : 2});
      if (ship) {
        const to = v.goodCity[ship.good] === a ? b : a;
        const complete = v.goodDest[ship.good] === to;
        const text = t(complete ? 'deliver_to' : 'ship_to', {good: ship.good + 1, city: cities[to]});
        piece('ship_mark_' + link, 'edge_hot', x, y, complete ? '$' : '→');
        target('ship_' + link, x, y, 54, 54, text, ship);
        button('ship_button_' + link, text, ship);
      } else if (build) {
        piece('build_mark_' + link, 'edge_hot', x, y, '+');
        target('route_build_' + link, x, y, 54, 54, t('build_button', {link: linkName(link), cost: 5}), build);
      } else if (owner >= 0) {
        piece('owner_' + link, 'player_' + owner, x, y, String(owner + 1));
      }
    }

    CITIES.forEach(([, x, y], city) => {
      const goods = v.goodCity.flatMap((at, good) => at === city && !v.goodDelivered[good] ? [good] : []);
      piece('city_' + city, 'town', x, y);
      label('city_name_' + city, cities[city], x - 43, y + 14, 18);
      goods.forEach((good, i) =>
        piece('cargo_' + good, 'cargo_' + v.goodColour[good], x + (i - (goods.length - 1) / 2) * 24, y - 14, String(good + 1)));
    });

    label('goods_title', t('goods_label'), 16, 490, 21);
    v.goodDest.forEach((dest, good) => {
      const x = 16 + (good % 2) * 290, y = 520 + Math.floor(good / 2) * 37;
      const color = t('color_' + COLORS[v.goodColour[good]]);
      const picked = local.good === good;
      const legal = selectableGoods.has(good);
      if (legal) piece('good_highlight_' + good, 'good_hot', x + 134, y + 14, undefined);
      piece('manifest_' + good, 'cargo_' + v.goodColour[good], x + 13, y + 14, String(good + 1));
      const text = v.goodDelivered[good] ? t('arrived_at', {city: cities[dest]})
        : t('cargo_route', {cityA: cities[v.goodCity[good]], cityB: cities[dest]});
      label('manifest_label_' + good, (picked ? '✓ ' : '') + text, x + 32, y + 4, 18,
        picked ? '#ffdc8c' : v.goodDelivered[good] ? '#bde6d4' : '#f7ead4');
      if (legal) {
        const detail = t('good_line', {good: good + 1, color, city: cities[v.goodCity[good]], dest: cities[dest]});
        target('good_pick_' + good, x + 135, y + 14, 268, 35, detail);
      }
    });

    if (active && v.phase === 'bid') {
      const max = Math.min(v.cash[actor], 99);
      if (event?.type === 'change' && event.id === 'amount' && Number.isFinite(event.value)) {
        local.amount = Math.max(0, Math.min(max, Math.floor(event.value)));
      }
      scene.controls.push({id: 'amount', kind: 'number', label: t('bid_amount'), value: local.amount, min: 0, max, step: 1});
      button('bid', t('bid_button', {amount: local.amount}), {action: 'bid', amount: local.amount});
    } else if (active) {
      if (local.good != null) button('clear_good', t('clear_good'));
      button('pass', t('pass_button'), {action: 'pass'});
    }
    const move = active ? moves.get(tap) : null;
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  },
};
