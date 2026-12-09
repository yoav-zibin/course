const SPANISH_SUITS = {O: '●', C: '♥', E: '♠', B: '✦'};
const FRENCH_SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const rank = card => card.slice(0, -1);
const sum = values => values.reduce((total, item) => total + item, 0);

function reaches(values, goal) {
  if (goal < 0) return false;
  let possible = 1;
  for (const value of values) if (value) possible |= possible << value;
  return Boolean(possible & (1 << goal));
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const escoba = TABLE.kind === 'escoba';
    const partition = TABLE.partition;
    const mandatory = TABLE.mandatory;
    const value = card => partition ? (mandatory ? valueOf(card) : minValue(card)) || 0 :
      TABLE.values[rank(card)] || 0;
    const suits = escoba ? SPANISH_SUITS : FRENCH_SUITS;
    const face = card => rank(card) + suits[card.slice(-1)];
    const hand = view.hand || [];
    const table = view.table || view.floor || [];
    const key = state.move_count + ':' + seat;
    const local = active && key === previous?.key ? {...previous} : {key, card: null, picks: [], page: 0};
    const pageSize = 14;
    const maxPage = Math.max(0, Math.ceil(table.length / pageSize) - 1);
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    if (event === 'table_next') local.page = Math.min(local.page + 1, maxPage);
    if (event === 'table_prev') local.page = Math.max(0, local.page - 1);
    const handTap = /^capture_hand_(\w+)$/.exec(event)?.[1];
    if (handTap && hand.includes(handTap)) {
      local.card = handTap === local.card ? null : handTap;
      local.picks = [];
    }
    if (event === 'clear_selection') {
      local.card = null;
      local.picks = [];
    }
    const sweep = local.card && mandatory && isSweeper(local.card);
    const suggested = local.card && partition && !sweep ? findCapture(table, local.card) : null;
    if (event === 'capture_suggest' && suggested) local.picks = suggested.slice();
    const goal = local.card ? escoba ? 15 - value(local.card) : value(local.card) : 0;
    const valid = picks => {
      if (!local.card || !picks.length) return false;
      if (partition) return !sweep && partitionOk(local.card, picks) &&
        (!mandatory || !moreCapturable(table, local.card, picks));
      if (!escoba && picks.length === 1 && rank(picks[0]) === rank(local.card)) return true;
      return (escoba || picks.length >= 2) && goal > 0 && picks.every(value) && sum(picks.map(value)) === goal;
    };
    const couldCapture = picks => {
      if (partition) return !sweep;
      if (valid(picks)) return true;
      const partial = picks.map(value);
      const rest = table.filter(card => !picks.includes(card));
      return goal > 0 && partial.every(Boolean) && reaches(rest.map(value), goal - sum(partial));
    };
    const cardTap = /^capture_take_(\w+)$/.exec(event)?.[1];
    if (local.card && cardTap && table.includes(cardTap)) {
      if (local.picks.includes(cardTap)) local.picks = local.picks.filter(card => card !== cardTap);
      else if (couldCapture([...local.picks, cardTap])) local.picks = [...local.picks, cardTap];
    }
    const picked = local.picks.filter(card => table.includes(card));
    const canTrail = local.card && (!escoba || !reaches(table.map(value), goal)) && (!mandatory || !suggested);
    let makeMove;
    if (event === 'capture_confirm' && valid(picked)) makeMove = {card: local.card, take: picked};
    if (event === 'capture_trail' && canTrail) makeMove = {card: local.card};

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#f9ecd1') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, text) => scene.pieces.push({id, type, board: 'table', position,
      ...(text === undefined ? {} : {text})});
    const control = (id, key) => scene.controls.push({id, label: t(key), kind: 'button'});
    const card = (id, value, position, enabled, selected, action) => {
      if (enabled || selected) piece('halo_' + id, selected ? 'selected' : 'hint', position);
      const symbol = value.slice(-1);
      piece('face_' + id, symbol === 'H' || symbol === 'D' || escoba && symbol === 'C' ? 'red' : 'dark', position, face(value));
      if (enabled) scene.targets.push({id, board: 'table', position, color: '#00000000',
        aria_label: t(action, {card: face(value)}), hit_area: {x: 0, y: 0, width: 72, height: 76}});
    };
    const name = index => state.players?.[index]?.name;
    const turn = name(state.turn_of_player_indices?.[0]);
    const winner = name(view.winner);
    label('title', t('title'), 23, 14, 32);
    label('status', state.status === 'over' ? winner ? t('wins', {name: winner}) : t(partition ? 'drawn' : 'draw') :
      active ? t('your_move', {name: turn}) : turn ? t('waiting_for', {names: turn}) : t('spectating'), 24, 55, 20);
    const info = partition && view.captured_counts ? t('counts', {
      mine: view.captured_counts[0], theirs: view.captured_counts[1], mybasras: view.basras?.[0],
      theirbasras: view.basras?.[1], mytablas: view.tablas?.[0], theirtablas: view.tablas?.[1],
    }) : view.scores ? t('scores', {mine: view.scores[0], theirs: view.scores[1]}) :
      view.escobas ? t('escobas', {mine: view.escobas[0], theirs: view.escobas[1]}) : '';
    if (info) label('score', info, 24, 88, 17, '#ecd192');
    if (view.stock_count !== undefined) label('stock', t('stock', {count: view.stock_count}), 420, 88, 16);
    label('table', t(mandatory ? 'floor_label' : 'table_label'), 25, 125, 19);
    table.slice(local.page * pageSize, (local.page + 1) * pageSize).forEach((value, i) =>
      card('capture_take_' + value, value, {x: 61 + i % 7 * 83, y: 192 + Math.floor(i / 7) * 83},
        Boolean(local.card && (picked.includes(value) || couldCapture([...picked, value]))), picked.includes(value), 'take_card'));
    if (active && local.page > 0) control('table_prev', 'pile_table_prev');
    if (active && local.page < maxPage) control('table_next', 'pile_table_next');
    if (hand.length) label('hand', t('hand_label'), 25, 346, 19, '#b9dfcc');
    hand.forEach((value, i) => card('capture_hand_' + value, value, {x: 310 + (i - (hand.length - 1) / 2) * 83, y: 413},
      active, local.card === value, 'play_card'));
    if (local.card) {
      if (valid(picked)) control('capture_confirm', 'capture_button');
      if (canTrail) control('capture_trail', partition ? (sweep ? 'sweep_button' : 'play_button') : 'trail_button');
      if (suggested && !valid(picked)) control('capture_suggest', 'pile_suggest');
      control('clear_selection', 'pile_cancel');
      if (escoba) label('need', t('need_label', {card: face(local.card), need: goal}), 25, 480, 18);
      if (picked.length) label('selection', t(partition ? 'selected_sum' : 'selected_label', {sum: sum(picked.map(value))}), 25, 512, 16);
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
