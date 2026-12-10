const POWERS = ['power_austria', 'power_france', 'power_germany', 'power_britain'];
const REGIONS = [
  'region_vienna', 'region_paris', 'region_berlin', 'region_london',
  'region_belgium', 'region_spain', 'region_italy', 'region_balkans',
];
const POSITIONS = [
  [281, 270], [96, 269], [283, 210], [55, 210],
  [172, 209], [57, 334], [199, 334], [339, 334],
];
const MARKS = ['◆', '●', '▲', '■'];

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const actor = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && actor === turn;
    const options = active ? view.board_options : [];
    const key = state.move_count + ':' + actor;
    const local = {key, power: previous?.power ?? 0, from: previous?.key === key ? previous.from : null};
    const scene = {labels: [], paths: [], pieces: [], targets: []};
    const tap = event?.type === 'tap' ? event.id : '';
    const strings = {...WORDS, ...state.strings};
    const t = (id, values = {}) => strings[id].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const name = seat => Array.from(state.players[seat]?.name || t('player_label', {seat: seat + 1}))
      .slice(0, 13).join('');
    const power = index => t(POWERS[index]);
    const region = index => t(REGIONS[index]);
    const dollars = value => '$' + value;
    const moves = options.filter(move => move.action === 'move');
    const starts = new Set(moves.map(move => move.from));
    const powerPick = /^power_([0-3])$/.exec(tap);
    const sourcePick = /^from_([0-7])$/.exec(tap);
    if (powerPick) {
      local.power = Number(powerPick[1]);
      local.from = null;
    }
    if (sourcePick && starts.has(Number(sourcePick[1]))) {
      const source = Number(sourcePick[1]);
      local.from = local.from === source ? null : source;
      local.power = view.owner[source];
    }
    if (!starts.has(local.from)) local.from = null;
    const destinations = new Map(moves.filter(move => move.from === local.from).map(move => [move.to, move]));
    const pending = new Map();

    function label(id, text, x, y, font_size = 16, color = '#f6efdf') {
      scene.labels.push({id, text, x, y, font_size, color});
    }
    function piece(id, type, x, y, text) {
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    }
    function target(id, x, y, width, height, aria_label, move) {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
      if (move) pending.set(id, move);
    }
    function button(id, x, y, width, text, move) {
      piece(id + '_face', move ? 'button' : 'button_off', x, y, text);
      if (move) target(id, x, y, width, 42, text, move);
    }

    let status;
    if (view.over) {
      status = view.winners.length === 1 ? t('wins', {name: name(view.winners[0])}) : t('tie');
    } else if (state.status === 'over') {
      status = t(state.end_reason === 'timed_out' ? 'time_expired' : 'over');
    } else {
      status = t(active ? 'your_move' : 'waiting_for', {name: name(turn), names: name(turn)});
    }
    label('status', status, 14, 10, 21, '#ffda91');
    label('round', t('phase_line', {round: view.round}), 14, 38);
    if (view.last_move) {
      const {seat, move} = view.last_move;
      const details = {name: name(seat)};
      if (move.power != null) details.power = power(move.power);
      if (move.action === 'buy') details.value = BONDS[move.bond];
      if (move.action === 'move') {
        details.from = region(move.from);
        details.to = region(move.to);
      }
      label('last_action', t('last_' + move.action, details), 14, 62, 15);
    } else if (active) {
      label('start', t('opening_hint'), 14, 62, 15);
    }
    view.wealth.forEach((wealth, seat) => {
      const x = 14 + (seat % 2) * 194;
      const y = 91 + Math.floor(seat / 2) * 41;
      const color = view.over ? view.winners.includes(seat) : state.status === 'ongoing' && seat === turn;
      label('seat_' + seat, (color ? '▸ ' : '') + name(seat), x, y, 16, color ? '#ffda91' : '#f6efdf');
      label('wealth_' + seat, t('account', {cash: dollars(view.cash[seat]), wealth: dollars(wealth)}), x, y + 19, 14);
    });

    for (const [a, b] of EDGES) {
      const highlight = a === local.from && destinations.has(b) || b === local.from && destinations.has(a);
      scene.paths.push({id: 'route_' + a + '_' + b,
        points: [a, b].map(i => ({x: POSITIONS[i][0], y: POSITIONS[i][1]})),
        width: highlight ? 5 : 2, color: highlight ? '#8ee2b7' : '#80968e'});
    }
    for (const [index, [x, y]] of POSITIONS.entries()) {
      const owner = view.owner[index];
      const move = destinations.get(index);
      const source = starts.has(index);
      const type = index === local.from ? 'chosen' : move ? 'destination' : source ? 'source' : 'region';
      piece('city_' + index, type, x, y, region(index));
      if (owner >= 0) piece('army_' + index, 'army_' + owner, x, y + 25, MARKS[owner] + ' ' + view.count[index]);
      if (move) {
        target('to_' + index, x, y, 90, 42, t('destination_label', {region: region(index)}), move);
      } else if (source) {
        target('from_' + index, x, y, 90, 42, t('source_label', {region: region(index)}));
      }
    }
    if (active && local.from != null) {
      label('map_hint', t('destination_hint', {region: region(local.from)}), 14, 374, 15);
    } else if (active && starts.size) {
      label('map_hint', t('source_hint'), 14, 374, 15);
    }

    for (const [index, translation] of POWERS.entries()) {
      const x = 103 + (index % 2) * 194;
      const y = 422 + Math.floor(index / 2) * 55;
      const controller = view.controllers[index];
      const heading = MARKS[index] + ' ' + t(translation);
      piece('power_card_' + index, local.power === index ? 'power_chosen' : 'power_card', x, y);
      label('power_title_' + index, heading, x - 83, y - 19, 15);
      label('power_details_' + index, dollars(view.treasury[index]) + ' · ' +
        (controller >= 0 ? name(controller) : t('uncontrolled')), x - 83, y + 2, 14);
      target('power_' + index, x, y, 182, 49, heading);
    }
    const selected = local.power;
    label('market', t('market_heading', {power: power(selected)}), 14, 508, 17);
    for (const [bond, price] of BONDS.entries()) {
      const move = options.find(option => option.action === 'buy' && option.power === selected && option.bond === bond);
      const owner = view.bonds.findIndex(holdings => holdings[selected][bond]);
      const x = 55 + bond * 96;
      piece('bond_' + bond, move ? 'bond' : 'bond_off', x, 552);
      label('bond_value_' + bond, dollars(price) + ' · +' + dollars(INTEREST[bond]), x - 38, 535, 15,
        move ? '#132821' : '#f6efdf');
      label('bond_owner_' + bond, owner >= 0 ? name(owner) : t('market_open'),
        x - 38, 554, 12, move ? '#132821' : '#f6efdf');
      if (move) target('buy_' + selected + '_' + bond, x, 552, 88, 42,
        t('buy_button', {power: power(selected), value: price}), move);
    }
    if (active) {
      const build = options.find(move => move.action === 'build' && move.power === selected);
      const tax = options.find(move => move.action === 'tax' && move.power === selected);
      const taxValue = view.owner.filter(owner => owner === selected).length * 2;
      button('build_' + selected, 69, 609, 116, t('build_short'), build);
      button('tax_' + selected, 200, 609, 116, t('tax_short', {value: taxValue}), tax);
      button('pass', 331, 609, 116, t('pass_button'), options.find(move => move.action === 'pass'));
    }
    const move = pending.get(tap);
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  },
};
