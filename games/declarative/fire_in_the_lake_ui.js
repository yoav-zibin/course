// The five outer regions form a ring. Region 6 connects to each of them.
const REGIONS = [
  {x: 220, y: 195},
  {x: 369, y: 261},
  {x: 333, y: 365},
  {x: 107, y: 365},
  {x: 71, y: 261},
  {x: 220, y: 288},
];
const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0],
  [0, 5], [1, 5], [2, 5], [3, 5], [4, 5]];
const COLORS = ['#ffdb99', '#a7e3ca', '#c4d6ff'];
const TARGET = {x: -58, y: -34, width: 116, height: 68};

function shortName(name) {
  const letters = Array.from(name);
  return letters.length > 18 ? letters.slice(0, 17).join('') + '…' : name;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const t = (key, values = {}) => (state.strings?.[key] ?? WORDS[key] ?? key)
      .replace(/\{(\w+)\}/g, (token, name) => String(values[name] ?? token));
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    if (!view?.panels) return {scene};

    const players = state.players.map(player => shortName(player.name));
    const names = view.winners.map(seat => players[seat]).join(', ');
    const label = (id, text, x, y, font_size, color = '#f6f3e7') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const control = (id, key) => scene.controls.push({id, label: t(key), kind: 'button'});
    const over = view.over || state.status === 'over';
    const acting = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.cur && state.turn_of_player_indices?.includes(view.cur);
    const legal = acting ? view.legal.map(entry => entry.move) : [];
    const placements = new Set(legal.filter(move => move.place !== undefined).map(move => move.place));
    const attacks = legal.filter(move => move.from !== undefined);
    const sources = new Set(attacks.map(move => move.from));
    const stamp = state.move_count + ':' + view.cur;
    const local = acting && previous?.stamp === stamp ? previous : {};
    let mode = attacks.length && (!placements.size || local.mode === 'attack') ? 'attack' : 'place';
    let source = mode === 'attack' && sources.has(local.source) ? local.source : null;
    let move;

    if (acting && event?.type === 'tap') {
      if (event.id === 'attack_mode' && placements.size && sources.size) mode = 'attack';
      if (event.id === 'place_mode' && placements.size && sources.size) {
        mode = 'place';
        source = null;
      }
      if (event.id === 'pass') move = legal.find(choice => choice.pass);
      const region = /^region_(\d)$/.exec(event.id);
      if (region) {
        const index = Number(region[1]);
        if (mode === 'place' && placements.has(index)) move = {place: index};
        if (mode === 'attack') {
          if (sources.has(index)) source = source === index ? null : index;
          else move = attacks.find(choice => choice.from === source && choice.to === index);
        }
      }
    }

    const status = state.replay ? t('replay', state.replay) : over ?
      view.winners.length === 1 ? t('over_wins', {name: names}) :
        view.winners.length > 1 ? t('final_tie', {names}) : t('over_none') :
      acting ? t('your_round', {round: 10 - view.status.p.count}) :
      t('waiting_for', {names: players[view.cur] ?? '…'});
    // Wrap long results and player names within the scene on narrow displays.
    const lines = (id, value, y, font, limit, color) => {
      const rows = [''];
      for (const word of value.split(/\s+/u)) {
        const i = rows.length - 1;
        const next = rows[i] ? rows[i] + ' ' + word : word;
        if (rows[i] && Array.from(next).length > limit) rows.push(word);
        else rows[i] = next;
      }
      rows.slice(0, 2).forEach((row, i) => label(id + i,
        i === 1 && rows.length > 2 ? row + '…' : row, 14, y + i * (font + 3), font, color));
    };
    lines('status', status, 9, 21, 36, '#fff0c6');
    const reserves = view.panels.find(panel => panel.id === 'reserve').items;
    reserves.forEach((item, seat) => {
      const reserve = item.p.reserve;
      const name = players[seat];
      label('player_' + seat, t('seat_stats', {seat: seat + 1, name, score: view.scores[seat], reserve}),
        14, 61 + seat * 22, 17, COLORS[seat]);
    });

    const hint = view.over ? t('end_reason') : !acting ? '' :
      mode === 'attack' ? source === null ? t('pick_source') : t('pick_enemy', {region: source + 1}) :
      placements.size ? t('pick_place') : t('can_only_pass');
    if (hint) lines('hint', hint, 126, 17, 46, '#d4e9e1');

    const last = view.last;
    LINKS.forEach(([from, to], i) => {
      const used = last?.from === from && last.to === to || last?.from === to && last.to === from;
      scene.paths.push({id: 'link_' + i, points: [REGIONS[from], REGIONS[to]],
        width: used ? 6 : 3, color: used ? '#f6bf74' : '#708b7d'});
    });
    const destinations = new Set(attacks.filter(choice => choice.from === source).map(choice => choice.to));
    view.panels.find(panel => panel.id === 'map').items.forEach((item, region) => {
      const {owner, units, stars} = item.p;
      const position = REGIONS[region];
      const id = 'card_' + region;
      const access = t(owner < 0 ? 'empty_region' : 'owned_region',
        {region: region + 1, stars, seat: owner + 1, units});
      scene.pieces.push({id, board: 'table', type: 'region_' + (owner + 1), position,
        aria_label: access, actions: [],
        ...(!state.replay && (last?.to === region || last?.place === region) ?
          {animation: {kind: 'pulse', key: 'turn-' + state.move_count}} : {})});
      const caption = (suffix, dy, text) => scene.pieces.push({id: id + suffix,
        type: 'region_text', board: 'table', position: {x: position.x, y: position.y + dy},
        text, actions: []});
      caption('_value', -13, (region + 1) + ' · ' + '★'.repeat(stars));
      caption('_owner', 13, owner < 0 ? t('empty') : t('stack', {seat: owner + 1, units}));
      const action = mode === 'place' && placements.has(region) ? 'place_on' :
        mode === 'attack' && destinations.has(region) ? 'attack_on' :
        mode === 'attack' && sources.has(region) ? source === region ? 'clear_source' : 'attack_from' : null;
      if (action) scene.targets.push({id: 'region_' + region, board: 'table', position,
        aria_label: t(action, {region: access}), hit_area: TARGET,
        color: source === region ? '#ffd78945' : destinations.has(region) ? '#ef9f8145' : '#bdecea24'});
    });

    if (last) {
      const name = players[last.seat];
      const region = (last.to ?? last.place) + 1;
      const recap = last.pass ? t('last_pass', {name}) : last.place !== undefined ?
        t('last_place', {name, region}) :
        t(last.captured ? 'last_capture' : 'last_hold', {name, from: last.from + 1, region});
      lines('recap', recap, 407, 17, 46, '#fff0c6');
      if (last.from !== undefined && last.attack_total !== undefined) {
        const {attack_total: attack, defense_total: defense} = last;
        label('battle_totals', t('battle_totals', {attack, defense}), 14, 451, 17);
      }
    }
    if (acting) {
      if (placements.size && sources.size) {
        if (mode === 'attack') control('place_mode', 'place_unit');
        else control('attack_mode', 'attack');
      }
      control('pass', 'pass');
    }
    return {scene, local_state: {stamp, mode, source: move ? null : source}, ...(move ? {make_move: move} : {})};
  },
};
