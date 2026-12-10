const DISEASES = ['red', 'blue', 'yellow', 'black'];
const CITIES = [
  [59, 225], [164, 161], [292, 161], [400, 225],
  [140, 292], [140, 365], [318, 292], [318, 365],
];

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const actor = state.acting_for_player_index;
    const viewer = state.my_player_index ?? actor;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const options = active ? view.board_options : [];
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => args[arg] ?? '');
    const city = index => t(BOARD.nodes[index]);
    const disease = index => t('disease_' + DISEASES[index]);
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const moves = new Map();
    const label = (id, text, x, y, font_size, color = '#f2f8f7') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const piece = (id, type, x, y, text) => {
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    };
    const target = (id, x, y, width, height, aria_label, move) => {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
      moves.set(id, move);
    };
    const shortName = player => {
      const letters = Array.from(player.name);
      return letters.length > 16 ? letters.slice(0, 15).join('') + '…' : player.name;
    };
    const name = turn == null ? '' : shortName(state.players[turn]);
    let status = t('waiting_platform');
    if (view.over) {
      status = t(view.won ? 'result_win' : view.outbreaks >= 8 ? 'result_outbreak' : 'result_deck');
    } else if (state.status === 'over') {
      status = t('over');
    } else if (turn != null && (active || viewer !== turn || state.replay)) {
      status = t(active ? 'your_move' : 'waiting_for', {name, names: name});
    }
    label('status', status, 12, 9, 23);
    if (state.replay) {
      label('turn_detail', t('replay', state.replay), 12, 42, 17);
    } else if (state.status === 'ongoing' && !view.over) {
      label('turn_detail', t('actions_left', {count: 2 - view.actions}), 12, 42, 17);
      if (active) label('hint', t('move_hint'), 181, 42, 15);
    }

    const feedback = view.last;
    if (feedback) {
      label('last_action', t('last_' + feedback.action, {
        seat: feedback.seat + 1, city: city(feedback.city),
        disease: feedback.disease == null ? '' : disease(feedback.disease),
      }), 12, 69, 17, '#cee7e4');
      if (feedback.infections.length) {
        label('recent_infection', t('recent_infection', {cities: feedback.infections.map(city).join(' · ')}),
          12, 94, 16, '#cee7e4');
        if (feedback.outbreaks) label('new_outbreaks', '▲ +' + feedback.outbreaks, 395, 94, 16, '#ffcb88');
      }
    } else if (state.status === 'ongoing') {
      label('goal', t('goal'), 12, 75, 18, '#cee7e4');
    }

    const destinations = new Map(options.filter(move => move.action === 'move').map(move => [move.to, move]));
    const here = view.positions[viewer ?? view.seat];
    for (const [index, [from, to]] of BOARD.edges.entries()) {
      const highlighted = (from === here && destinations.has(to)) || (to === here && destinations.has(from));
      scene.paths.push({id: 'route_' + index, points: [from, to].map(i => ({x: CITIES[i][0], y: CITIES[i][1]})),
        color: highlighted ? '#96edd8' : '#728d91', width: highlighted ? 5 : 2.5});
    }

    CITIES.forEach(([x, y], index) => {
      const move = destinations.get(index);
      if (move || here === index) piece('city_frame_' + index, move ? 'reachable' : 'current', x, y);
      const count = view.cubes[index];
      piece('city_' + index, 'city', x, y, city(index));
      piece('cubes_' + index, 'disease_' + BOARD.diseases[index], x + 26, y + 31, String(count));
      if (index === 0) piece('station', 'station', x - 25, y + 31, '+');
      const occupants = view.positions.flatMap((position, seat) => position === index ? [seat] : []);
      occupants.forEach((seat, i) => {
        piece('pawn_' + seat, 'pawn', x + (i - (occupants.length - 1) / 2) * 20, y - 30, String(seat + 1));
      });
      if (move) target('to_' + index, x, y, 94, 54, t('travel', {
        city: city(index), cubes: t('cubes', {count}),
      }), move);
    });
    label('station_key', '+  ' + t('station'), 13, 405, 15);
    state.players.forEach((player, seat) => {
      const x = 13 + (seat % 2) * 224;
      const y = 430 + Math.floor(seat / 2) * 21;
      label('player_' + seat, (seat + 1) + '  ' + shortName(player), x, y, 16, seat === turn ? '#9df3dc' : '#e3edeb');
    });

    const treating = options.find(move => move.action === 'treat');
    if (treating) {
      scene.controls.push({id: 'treat', kind: 'button', label: t('treat_here', {city: city(here)})});
      moves.set('treat', treating);
    }
    label('hand', t(viewer == null ? 'cured_label' : 'hand_label', {names: view.cured.filter(Boolean).length + '/4'}),
      12, 476, 18);
    if (viewer != null) label('cure_rule', t('cure_rule'), 165, 478, 15);
    DISEASES.forEach((_, index) => {
      const x = 62 + index * 112;
      const count = view.hand.filter(card => BOARD.diseases[card] === index).length;
      const move = options.find(option => option.action === 'cure' && option.disease === index);
      const text = view.cured[index] ? '✓' : viewer == null ? '—' : count + '/3';
      if (move) piece('cure_frame_' + index, 'reachable_cure', x, 517);
      piece('progress_' + index, 'progress_' + index, x, 517, disease(index) + '  ' + text);
      if (move) target('cure_' + index, x, 517, 108, 44, t('cure_label', {disease: disease(index)}), move);
    });

    if (viewer != null) {
      const byCity = BOARD.nodes.map((_, index) => view.hand.filter(card => card === index).length);
      BOARD.diseases.forEach((color, index) => {
        if (!byCity[index]) return;
        const x = 62 + color * 112;
        const first = BOARD.diseases.indexOf(color) === index;
        piece('card_' + index, 'card_' + color, x, first ? 557 : 589, city(index) + ' ×' + byCity[index]);
      });
      if (!view.hand.length) label('empty_hand', t('hand_empty'), 12, 553, 16);
    }

    label('outbreaks', t('outbreaks', {count: view.outbreaks}), 12, 619, 16, '#ffcb88');
    label('draw_deck', t('deck_player', {count: view.drawLeft}), 165, 619, 16);
    label('infection_deck', t('deck_infection', {count: view.infLeft}), 304, 619, 16);
    const move = event?.type === 'tap' ? moves.get(event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
