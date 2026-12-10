const ARMY_KEYS = ['syracuse', 'carthage'];
const PHASE_KEYS = {
  card: 'phase_card', order: 'phase_order', move: 'phase_move', battle: 'phase_battle',
  move2: 'phase_move2', rally: 'rally_card', defend: 'phase_defend', retreat: 'phase_retreat',
  escape: 'phase_escape', back: 'back', advance: 'phase_advance', bonus: 'phase_bonus',
};
const DIE_KEYS = ['die_light', 'die_medium', 'die_heavy', 'die_leader', 'die_flag', 'die_sword'];
const SECTION_KEYS = ['left', 'center', 'right'];
const xy = hex => [54 + (hex % 13) * 44 + (Math.floor(hex / 13) % 2) * 22, 133 + Math.floor(hex / 13) * 40];
const hexName = hex => String.fromCharCode(65 + hex % 13) + (1 + Math.floor(hex / 13));

function cardName(card, t) {
  const section = /^s([234])([012])$/.exec(card);
  return section
    ? t('section_card', {count: section[1], section: t(SECTION_KEYS[section[2]])})
    : t(card === 'rally' ? 'rally_card' : card);
}

function battleOptions(view, pieces, t) {
  return view.choices.map((choice, index) => {
    const [group, rawX, rawY, rawZ, route] = choice.split('|');
    const [x, y, z] = [rawX, rawY, rawZ].map(Number);
    const path = route ? route.split(',').map(Number) : [];
    const source = group === 'escape' ? pieces.get(x + 100) : pieces.get(x);
    const target = ['attack', 'bonus'].includes(group) ? pieces.get(y) : null;
    const from = ['order', 'move', 'attack', 'rally'].includes(group) ? source?.at : null;
    const destination = target?.at ?? path[path.length - 1];
    const usesDie = group === 'rally' || (group === 'order' && view.effect === 'spartacus');
    const key = group === 'card' && z === 1 ? 'card_one'
      : group === 'move' && !path.length ? 'hold'
      : group === 'attack' && z === 4 ? 'fire' : group;
    const label = t(key, {
      piece: source?.name, target: target?.name,
      card: view.hand[x] ? cardName(view.hand[x], t) : '',
      path: path.length ? path.map(hex => hex === -2 ? t('exit') : hexName(hex)).join(' → ') : t('stay'),
      section: usesDie ? t(DIE_KEYS[y]) : t(SECTION_KEYS[y]),
      ignore: y, loss: z,
    });
    return {index, group, from, destination, label: group === 'rally' ? label + ' · ' + t(DIE_KEYS[y]) : label};
  });
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const t = (key, args = {}) => (state.strings?.[key] ?? WORDS[key] ?? '')
      .replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '').trim();
    const actor = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === v.seat;
    const tap = active && event?.type === 'tap' ? event.id : '';
    const key = state.move_count + ':' + actor + ':' + v.phase;
    const local = active && previous?.key === key
      ? {...previous} : {key, group: null, from: null, destination: null, page: 0};
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#f9ebd4') => scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, aria_label) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, aria_label, actions: []});
    const hit = (id, hex, aria_label) => {
      const [x, y] = xy(hex);
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -21, y: -19, width: 42, height: 38}});
    };
    const offered = new Map();
    const button = (id, label, action) => {
      scene.controls.push({id, label, kind: 'button'});
      if (action != null) offered.set(id, action);
    };

    const pieces = new Map();
    v.units.forEach((record, i) => {
      const [side, type, at, count] = record.split(':');
      if (+at < 0 || +count === 0) return;
      pieces.set(i, {side: +side, at: +at, token: type + ' ' + count,
        name: t('unit', {type: t('type_' + type), hex: hexName(+at), count})});
    });
    v.leaders.forEach((record, i) => {
      const [side, at, name] = record.split(':').map(Number);
      if (at < 0) return;
      pieces.set(i + 100, {side, at, token: '✦', name: t('leader', {name: LEADERS[name], hex: hexName(at)})});
    });
    const options = active ? battleOptions(v, pieces, t) : [];
    const groups = [...new Set(options.map(option => option.group))];
    const sourceTap = /^source_(\d+)$/.exec(tap);
    const destTap = /^destination_(\d+)$/.exec(tap);
    const group = tap.startsWith('campaign_group_') ? tap.slice('campaign_group_'.length) : '';
    const sources = new Set(options.map(option => option.from).filter(from => from != null));
    const destinationsFor = () => options.filter(option =>
      option.destination >= 0 && (local.from != null ? option.from === local.from : option.from == null));
    let move;
    if (groups.includes(group) || (sourceTap && sources.has(+sourceTap[1])) || tap === 'campaign_clear') {
      const from = sourceTap ? +sourceTap[1] : null;
      Object.assign(local, {group: groups.includes(group) ? group : null,
        from: local.from === from ? null : from, destination: null, page: 0});
    } else if (destTap) {
      const destination = +destTap[1];
      const matching = destinationsFor().filter(option => option.destination === destination);
      if (matching.length === 1) move = matching[0].index;
      if (matching.length > 1) Object.assign(local, {destination, group: null, page: 0});
    }

    const focused = local.group != null || local.from != null || local.destination != null;
    const showGroups = options.length > 18 && !focused;
    const displayed = options.filter(option => (local.group == null || option.group === local.group) &&
      (local.from == null || option.from === local.from) &&
      (local.destination == null || option.destination === local.destination));
    if (showGroups) {
      for (const group of groups) {
        const entries = options.filter(option => option.group === group);
        if (entries.length === 1) button('campaign_pick_' + entries[0].index, entries[0].label, entries[0].index);
        else button('campaign_group_' + group, t(PHASE_KEYS[group] ?? 'phase_' + group) || t('choices'));
      }
    }
    if (focused) button('campaign_clear', t('campaign_all'));
    if (!showGroups) {
      const pageCount = Math.ceil(displayed.length / 18);
      local.page = Math.max(0, Math.min(Math.max(0, pageCount - 1),
        local.page + Number(tap === 'campaign_next') - Number(tap === 'campaign_previous')));
      displayed.slice(local.page * 18, (local.page + 1) * 18)
        .forEach(option => button('campaign_pick_' + option.index, option.label, option.index));
      if (local.page > 0) button('campaign_previous', t('previous'));
      if (local.page + 1 < pageCount) button('campaign_next', t('more'));
    }

    const army = seat => t(ARMY_KEYS[seat]);
    const name = seat => Array.from(state.players[seat]?.name ?? '').slice(0, 20).join('') || army(seat);
    const phase = t(PHASE_KEYS[v.phase]);
    const status = state.status === 'over'
      ? v.winner >= 0 ? t('win', {name: name(v.winner)}) : t('server_over')
      : t(active ? 'turn' : 'wait', {name: name(v.seat)}) + ' · ' + phase;
    label('title', t('subtitle'), 14, 8, 23);
    label('status', status, 14, 42, 21, '#f9db93');
    const round = state.replay?.total ? t('replay', state.replay) : t('round', {count: v.round});
    label('round', round, 14, 76, 18);
    for (const seat of [1, 0]) {
      const y = seat === 1 ? 96 : 476;
      piece('army_' + seat, 'banner_' + seat, 28, y + 12, String(v.banners[seat]));
      label('army_score_' + seat, army(seat) + ' · ' + t('banners', {count: v.banners[seat]})
        + ' · ' + t('cards', {count: v.counts[seat]}), 49, y, 18);
    }

    const destinations = new Map();
    for (const option of destinationsFor()) {
      const labels = destinations.get(option.destination) ?? [];
      destinations.set(option.destination, [...labels, option.label]);
    }
    for (let at = 0; at < 117; at++) {
      const row = Math.floor(at / 13), column = at % 13;
      if (row % 2 && column === 12) continue;
      const section = column + (row % 2) * 0.5;
      const [x, y] = xy(at);
      const type = local.from === at || local.destination === at ? 'hex_focus'
        : destinations.has(at) ? 'hex_destination' : sources.has(at) ? 'hex_source'
        : section === 4 || section === 8 ? 'hex_boundary'
        : section < 4 ? 'hex_0' : section > 8 ? 'hex_2' : 'hex_1';
      piece('hex_' + at, type, x, y);
      if (destinations.has(at)) {
        const labels = destinations.get(at);
        hit('destination_' + at, at, labels.length === 1 ? labels[0] : hexName(at));
      } else if (sources.has(at)) {
        const choices = [...new Set(options.filter(option => option.from === at).map(option => option.label))];
        hit('source_' + at, at, choices.length === 1 ? choices[0] : hexName(at));
      }
    }
    for (const [id, unit] of pieces) {
      const [x, y] = xy(unit.at);
      const leader = id >= 100;
      const attached = leader && [...pieces].some(([i, candidate]) => i < 100 && candidate.at === unit.at);
      piece('piece_' + id, leader ? 'banner_' + unit.side : 'unit_' + unit.side,
        attached ? x + 11 : x, attached ? y - 13 : y, unit.token, army(unit.side) + ' · ' + unit.name);
    }

    const lastPlayed = v.card || v.discard[v.discard.length - 1];
    if (lastPlayed) label('command', t(v.card ? 'current' : 'last_command', {card: cardName(lastPlayed, t)}), 14, 512, 17);
    if (v.dice.length) {
      label('roll', t('roll'), 14, 540, 17);
      v.dice.forEach((die, i) => piece('die_' + i, 'die_' + die, 156 + (i % 16) * 28, 552 + Math.floor(i / 16) * 25,
        ['●', '▲', '■', '♜', '⚑', '×'][die], t(DIE_KEYS[die])));
    }

    const action = move ?? offered.get(tap);
    return {scene, local_state: local, ...(action != null ? {make_move: {action}} : {})};
  },
};
