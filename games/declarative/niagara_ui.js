const GEMS = ['purple', 'white', 'yellow', 'blue', 'red'];
const SPOTS = [[42,247],[114,247],[186,247],[258,247],[330,247],[402,247],
  [479,193],[553,176],[479,301],[553,321]];
const LINKS = [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[5,8],[8,9]];
const AREA = [-1,-1,-1,0,1,2,3,4,3,4];
const PAGE_SIZE = 4;

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const turn = state.turn_of_player_indices?.[0];
    const actor = state.acting_for_player_index;
    const over = state.status === 'over' || v.phase === 'over';
    const active = !over && state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const tap = event?.type === 'tap' ? event.id : '';
    const names = state.players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => (strings[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const key = state.move_count + ':' + actor;
    const local = active && previous?.key === key ? {...previous} : {key, boat: null, to: null, page: 0};
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const intents = new Map();
    const label = (id, text, x, y, font_size = 21, color = '#f7f4e8') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, text, position: {x, y}, board: 'main', actions: []});
    const target = (id, x, y, width, height, aria_label, move) => {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
      if (move) intents.set(id, move);
    };
    const button = (id, label, move) => {
      scene.controls.push({id, kind: 'button', label});
      if (move) intents.set(id, move);
    };
    const gem = index => t(GEMS[index]);
    const card = number => number === 0 ? t('cloud') : String(number);
    const place = number => number < 0 ? t('fallen') : number === 0 ? t('jetty') : t('space', {n: number});
    const entries = active ? v.options.map((value, i) => {
      const command = JSON.parse(value);
      return {command, action: command.play ?? command, move: v.legal[i], id: 'niagara_action_' + i};
    }) : [];
    const canoeMoves = entries.filter(entry => entry.action.type === 'canoe');
    const boats = [...new Set(canoeMoves.map(entry => entry.action.boat))];
    const pickedBoat = boats.find(i => tap === 'niagara_boat_' + i || tap === 'niagara_pick_' + i);
    if (tap === 'niagara_cancel' || !boats.includes(local.boat)) {
      Object.assign(local, {boat: null, to: null, page: 0});
    }
    if (pickedBoat != null) Object.assign(local, {boat: pickedBoat, to: null, page: 0});

    const destinations = new Map();
    for (const entry of canoeMoves) {
      const {boat, to} = entry.action;
      if (boat !== local.boat) continue;
      if (!destinations.has(to)) destinations.set(to, []);
      destinations.get(to).push(entry);
    }
    for (const [to, choices] of destinations) {
      if (tap === 'niagara_to_' + to && choices.length > 1) Object.assign(local, {to, page: 0});
    }
    const choices = destinations.get(local.to) ?? [];
    const lastPage = Math.max(0, Math.ceil(choices.length / PAGE_SIZE) - 1);
    if (tap === 'niagara_previous') local.page = Math.max(0, local.page - 1);
    if (tap === 'niagara_next') local.page = Math.min(lastPage, local.page + 1);

    const paidReplacement = active && v.phase === 'prepare' && entries.length > 0 && entries.every(entry => entry.action.type === 'buy');
    const hint = over ? 'winning_goals'
      : v.phase === 'choose' ? (active ? 'pick_paddle' : 'phase_choose')
      : paidReplacement ? 'must_replace'
      : choices.length ? 'pick_cargo'
      : local.boat != null ? 'pick_destination'
      : boats.length ? 'pick_canoe'
      : v.phase === 'prepare' ? 'phase_prepare'
      : v.cards[turn] === 0 ? 'pick_weather' : 'phase_act';
    label('status', over ? t('race_result') : t(active ? 'actor' : 'waiting', {name: names[turn]}), 15, 10, 26, '#ffe395');
    label('round', t('round', {n: v.round}), 463, 14, 21);
    label('hint', t(hint), 15, 44, 23);
    if (v.last_action) {
      const last = v.last_action;
      const args = {name: names[last.seat], boat: (last.boat ?? 0) + 1, place: place(last.to ?? 0),
        value: last.value, gem: last.gem == null ? '' : gem(last.gem)};
      label('feedback', t('feedback_' + last.kind, args), 15, 76, 21, '#cae9ec');
    }
    if (v.own_choice >= 0 && active && !over) {
      label('own', t('your_choice', {card: card(v.own_choice)}), 15, 112, 21, '#ffe395');
    }
    if (active && v.phase === 'choose') {
      for (const entry of entries) {
        const number = entry.action.card;
        const x = 44 + number * 78;
        piece('paddle_' + number, 'card', x, 129, number === 0 ? '☁' : String(number));
        target(entry.id, x, 129, 66, 57, t('commit', {card: card(number)}), entry.move);
      }
    }
    label('weather', t('weather_now', {n: v.weather > 0 ? '+' + v.weather : v.weather}), 15, 164, 20);
    const pastRound = v.round > 1 || over;
    if (pastRound) {
      label('flow', t('current_report', {n: v.last_flow, lost: v.last_falls ?? 0}), 15, 190, 20);
    }

    for (const [a, b] of LINKS) {
      const [x,y] = SPOTS[a], [u,w] = SPOTS[b];
      scene.paths.push({id: 'river_' + a + '_' + b, points: [{x,y}, {x:u, y:w}], color: '#61aebd', width: 15});
    }
    for (const [index, [x, y]] of SPOTS.entries()) {
      const routes = destinations.get(index);
      const selected = local.to === index;
      const type = selected ? 'water_selected' : routes ? 'water_active'
        : index === 0 ? 'harbor' : index === 7 || index === 9 ? 'falls' : 'water';
      piece('river_' + index, type, x, y, index === 0 ? '⚓' : String(index));
      if (AREA[index] >= 0) {
        const area = AREA[index];
        const count = v.areas[area].reduce((sum, n) => sum + n, 0);
        piece('deposit_' + index, 'gem_' + area, x + 19, y - 22);
        label('stock_' + index, String(count), x + 29, y - 34, 17);
      }
      if (routes) target('niagara_to_' + index, x, y, 61, 60, place(index),
        routes.length === 1 ? routes[0].move : null);
      const occupants = v.boats.flatMap((pair, seat) => pair.flatMap((boat, number) =>
        boat.p === index ? [{seat, number}] : []));
      for (const [i, {seat, number}] of occupants.entries()) {
        const cx = x - 24 + (i % 5) * 12;
        const cy = y + 23 + Math.floor(i / 5) * 12;
        piece('canoe_' + seat + '_' + number, 'mini_' + seat, cx, cy, String(number + 1));
      }
    }

    label('bank_heading', t('banked_gems'), 361, 355, 19);
    label('boats_heading', t('canoes_heading'), 221, 355, 19);
    GEMS.forEach((_, i) => piece('bank_heading_' + i, 'gem_' + i, 384 + 40 * i, 390));
    for (const [seat, counts] of v.bank.entries()) {
      const y = 421 + seat * 33;
      piece('seat_' + seat, 'team_' + seat, 26, y, String(seat + 1));
      label('seat_name_' + seat, names[seat], 46, y - 12, 19, seat === turn ? '#ffe395' : '#f7f4e8');
      const shown = v.cards[seat];
      if (shown >= 0 || v.committed[seat]) piece('played_' + seat, 'paddle_small', 189, y,
        shown === 0 ? '☁' : shown >= 0 ? String(shown) : '▣');
      v.boats[seat].forEach((boat, number) => {
        const x = 234 + number * 61;
        const canPick = active && seat === actor && boats.includes(number);
        const position = boat.p < 0 ? '×' : boat.p === 0 ? '⚓' : String(boat.p);
        piece('location_' + seat + '_' + number,
          canPick ? (local.boat === number ? 'boat_selected' : 'boat_available') : 'boat_location', x, y, position);
        if (boat.g >= 0) piece('cargo_' + seat + '_' + number, 'gem_' + boat.g, x + 20, y);
        if (canPick) target('niagara_boat_' + number, x, y, 50, 32,
          t('select_canoe', {boat: number + 1, place: place(boat.p)}));
      });
      counts.forEach((n, i) => label('bank_' + seat + '_' + i, String(n), 378 + 40 * i, y - 12, 19));
      if (over && v.winners.includes(seat)) piece('winner_' + seat, 'winner', 572, y, '★');
    }

    function canoeCaption(entry) {
      const m = entry.action;
      const op = operation => t(operation.kind, {gem: operation.gem < 0 ? '' : gem(operation.gem)});
      const actions = [];
      if (m.pre.kind !== 'none') actions.push(op(m.pre));
      if (v.boats[actor][m.boat].p !== m.to || m.post.kind === 'none') actions.push(place(m.to));
      if (m.post.kind !== 'none') actions.push(op(m.post));
      if (m.victim >= 0) actions.push(t('steal_canoe', {name: names[Math.floor(m.victim / 2)], boat: m.victim % 2 + 1}));
      return actions.join(' → ');
    }

    if (local.boat == null) {
      for (const number of boats) {
        button('niagara_pick_' + number, t('select_canoe', {boat: number + 1, place: place(v.boats[actor][number].p)}));
      }
      for (const entry of entries) {
        const m = entry.action;
        if (m.type === 'commit' || m.type === 'canoe') continue;
        const text = m.type === 'buy' ? t('buy', {boat: m.boat + 1, gem: gem(m.gem)})
          : m.type === 'weather' ? t(m.delta < 0 ? 'weather_down' : 'weather_up')
          : t(m.type);
        button(entry.id, entry.command.type === 'start' ? t('reveal_and', {action: text}) : text, entry.move);
      }
    } else {
      for (const entry of choices.slice(local.page * PAGE_SIZE, (local.page + 1) * PAGE_SIZE)) {
        button(entry.id, canoeCaption(entry), entry.move);
      }
      if (local.page > 0) button('niagara_previous', t('previous_options'));
      if (local.page < lastPage) button('niagara_next', t('next_options'));
      button('niagara_cancel', t('back_to_canoes'));
    }
    const move = active ? intents.get(tap) : null;
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  },
};
