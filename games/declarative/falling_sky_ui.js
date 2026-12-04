const SEAT_COLORS = ['#b8d5f2', '#b9e2cd', '#eed9a2', '#dfcbec'];
const REGION_WIDTH = 180;
const REGION_HEIGHT = 90;

function wrap(text, width) {
  const lines = [];
  let line = '';
  for (const word of text.trim().split(/\s+/u)) {
    if (line && Array.from(line + ' ' + word).length > width) {
      lines.push(line);
      line = '';
    }
    line = line ? line + ' ' + word : word;
  }
  if (line) lines.push(line);
  return lines;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const t = (key, values = {}) => state.strings[key].replace(/\{(\w+)\}/g,
      (_, field) => String(values[field]));
    const names = state.players.map(player => {
      const chars = Array.from(player.name);
      return chars.length > 14 ? chars.slice(0, 13).join('') + '…' : player.name;
    });
    const turn = state.turn_of_player_indices || [];
    const done = view.over || state.status === 'over';
    const active = !done && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.cur && turn.includes(view.cur);

    const legal = active ? view.legal.map(entry => entry.move) : [];
    const placements = legal.filter(move => move.place !== undefined);
    const attacks = legal.filter(move => move.from !== undefined);
    const pass = legal.find(move => move.pass);
    const key = state.move_count + ':' + view.cur + ':' + state.acting_for_player_index;
    const remembered = active && previous?.key === key ? previous : null;
    let mode = placements.length ? 'place' : 'attack';
    if (attacks.length && remembered?.mode === 'attack') mode = 'attack';
    let source = attacks.some(move => move.from === remembered?.source) ? remembered.source : null;
    const sources = new Set(attacks.map(move => move.from));
    if (active && event?.type === 'tap') {
      if (event.id === 'mode_attack' && attacks.length) {
        mode = 'attack';
        source = null;
      }
      if (event.id === 'mode_place' && placements.length) {
        mode = 'place';
        source = null;
      }
      if (mode === 'attack' && event.id.startsWith('from_')) {
        const index = Number(event.id.slice(5));
        if (sources.has(index)) source = source === index ? null : index;
      }
    }

    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const label = (id, text, x, y, font_size, color = '#f6f3ea') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const lines = (id, text, y, size, color) => {
      wrap(text, 51).slice(0, 2).forEach((line, i) =>
        label(id + '_' + i, line, 22, y + i * (size + 3), size, color));
    };
    const control = (id, text) => scene.controls.push({id, label: t(text), kind: 'button'});

    label('title', t('title'), 22, 13, 30);
    const winningNames = view.winners.map(seat => names[seat]).join(', ');
    const round = view.status?.p?.count ?? 0;
    const status = done ? view.winners.length === 1 ? t('over_wins', {name: winningNames})
      : view.winners.length > 1 ? t('over_draw', {names: winningNames}) : t('over_none')
      : active ? t('active_round', {count: round})
        : turn.length ? t('waiting_for', {names: turn.map(seat => names[seat]).join(', ')})
          : t('waiting_platform');
    lines('status', status, 52, 23, '#e8d3a1');

    const reserve = view.panels.find(panel => panel.id === 'reserve').items;
    const regions = view.panels.find(panel => panel.id === 'map').items;
    names.forEach((name, seat) => {
      const x = 22 + (seat % 2) * 297;
      const y = 105 + Math.floor(seat / 2) * 49;
      const player = state.my_player_index === seat ? t('player_you', {name}) : name;
      label('seat_' + seat, 'P' + (seat + 1) + ' · ' + player, x, y, 20, SEAT_COLORS[seat]);
      label('score_' + seat, t('score_reserve', {
        score: view.scores[seat], reserve: reserve[seat].t.split(': ')[1],
      }), x, y + 23, 17);
    });

    let hint = '';
    if (state.replay) hint = t('replay', state.replay);
    else if (active) {
      if (mode === 'place') hint = t('choose_placement');
      else if (source !== null) hint = t('choose_destination', {region: source + 1});
      else hint = t(attacks.length ? 'choose_source' : 'only_pass');
    } else if (!done && turn.length) hint = t('rounds_remaining', {count: round});
    if (hint) lines('hint', hint, 209, 21);

    const moves = new Map();
    regions.forEach((item, index) => {
      // The published rules expose each region as "3: P1 x2 ★1" or "3: - ★1".
      const [, occupant, stars] = /: (.*?) ★(\d+)$/u.exec(item.t);
      const x = 112 + (index % 3) * 198;
      const y = 308 + Math.floor(index / 3) * 99;
      const position = {x, y};
      const contents = occupant === '-' ? t('empty_region') : occupant.replace(' x', ' ×');
      const region = index + 1;
      const regionLabel = t('region_summary', {region, stars, contents});
      scene.pieces.push({id: 'region_' + index, type: 'tile_3_' + item.c, board: 'table',
        position, aria_label: regionLabel, actions: []});
      label('region_number_' + index, String(region), x - 74, y - 32, 23, '#26333b');
      label('region_stars_' + index, '★'.repeat(Number(stars)), x - 11, y - 31, 22, '#604416');
      label('region_owner_' + index, contents, x - 74, y + 4, 24, '#26333b');

      const placement = mode === 'place' && placements.find(move => move.place === index);
      const attack = mode === 'attack' && source !== null &&
        attacks.find(move => move.from === source && move.to === index);
      let id, action;
      if (placement) {
        id = 'place_' + index;
        action = 'place_unit';
        moves.set(id, placement);
      } else if (attack) {
        id = 'to_' + index;
        action = 'attack_region';
        moves.set(id, attack);
      } else if (mode === 'attack' && sources.has(index)) {
        id = 'from_' + index;
        action = source === index ? 'cancel_source' : 'select_source';
      }
      if (id) scene.targets.push({id, board: 'table', position,
        aria_label: t('region_action', {action: t(action), summary: regionLabel}),
        color: source === index ? '#dcc77d50' : '#ffffff00',
        hit_area: {x: -REGION_WIDTH / 2, y: -REGION_HEIGHT / 2,
          width: REGION_WIDTH, height: REGION_HEIGHT}});
    });

    if (pass) {
      if (mode === 'place' && attacks.length) control('mode_attack', 'attack_region');
      if (mode === 'attack' && placements.length) control('mode_place', 'place_unit');
      control('pass', 'pass');
      moves.set('pass', pass);
    }

    const last = view.last;
    if (last) {
      const player = names[last.seat];
      let recap;
      if (last.place !== undefined) recap = t('last_placement', {player, region: last.place + 1});
      else if (last.from !== undefined) {
        const captured = regions[last.to].c === last.seat + 2;
        recap = t(captured ? 'last_capture' : 'last_defense', {
          player, from: last.from + 1, to: last.to + 1,
        });
      } else if (last.pass) recap = t('last_pass', {player});
      if (recap) lines('recap', recap, 562, 20, '#e8d3a1');
    }

    const move = active && event?.type === 'tap' ? moves.get(event.id) : null;
    return {scene, local_state: {key, mode, source}, ...(move ? {make_move: move} : {})};
  },
};
