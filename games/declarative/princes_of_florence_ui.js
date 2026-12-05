const BUILDING_POINTS = [5, 4, 5, 4, 4, 3, 4, 3];
const ESTATE_TYPES = ['chapel', 'tower', 'library', 'workshop'];
const INK = '#fff7e9';
const MUTED = '#e2d0c6';
const GOLD = '#ffd18d';

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed ?? message;
    const v = state.view;
    const event = message.event;
    const tap = event?.type === 'tap' ? event.id : null;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = INK) =>
      scene.labels.push({id, text, x, y, font_size, color});
    if (!v?.estates) {
      label('status', t('waiting_platform'), 20, 16, 24);
      return {scene, local_state: {}};
    }

    const names = state.players.map((p, i) => {
      const chars = Array.from(p.name || String(i + 1));
      return chars.length > 14 ? chars.slice(0, 13).join('') + '…' : chars.join('');
    });
    const item = id => t('item_' + id);
    const over = v.over || state.status === 'over';
    const turn = state.turn_of_player_indices?.[0] ?? v.toMove;
    const actor = state.acting_for_player_index;
    const active = !over && !state.replay && state.status === 'ongoing' && actor === turn;
    const key = state.move_count + ':' + actor;
    const local = previous?.key === key ? {...previous} : {key, amount: null, estate: previous?.estate ?? null};
    const inspection = /^estate_(\d+)$/.exec(tap ?? '');
    if (inspection && Number(inspection[1]) < names.length) local.estate = Number(inspection[1]);
    const seat = local.estate ?? actor ?? state.my_player_index ?? turn;
    const status = over
      ? v.winners.length === 1 ? t('wins', {name: names[v.winners[0]]}) : t('tie')
      : active ? t('your_move', {name: names[turn]}) : t('waiting_for', {names: names[turn]});
    label('status', status, 20, 13, 25, GOLD);
    label('round', over ? t('over') : t('round_label', {round: v.round, total: 7}), 20, 47, 20, MUTED);

    const last = v.last_action;
    if (last?.sale) {
      const {winner, amount} = last.sale;
      label('settled_item', item(last.item), 20, 81, 19);
      label('settlement', winner < 0 ? t('unsold') : t('sold', {name: names[winner], amount}), 20, 106, 19, GOLD);
    } else if (last) {
      label('last_action', last.action === 'pass' ? t('passed_by', {name: names[last.seat]})
        : t('bid_by', {name: names[last.seat], amount: last.amount}), 20, 93, 20, MUTED);
    }

    scene.pieces.push({id: 'lot_panel', type: 'lot', board: 'main', position: {x: 260, y: 212}, actions: []});
    if (!over && v.item >= 0) {
      const id = v.item;
      const kind = id < 8 ? 'building' : id < 12 ? 'landscape' : 'profession';
      const type = t('type_' + ESTATE_TYPES[id < 8 ? Math.floor(id / 2) : (id - 8) % 4]);
      const dark = '#2d2029';
      label('lot', item(id), 27, 151, 27, dark);
      label('kind', t('kind_' + kind) + ' · ' + type, 27, 185, 20, dark);
      const rule = kind === 'building' ? t('building_value', {points: BUILDING_POINTS[id]})
        : kind === 'landscape' ? t('item_points', {points: 3}) : t('item_profession', {type});
      label('value', rule, 27, 212, 18, dark);
      label('high_bid', v.bidder < 0 ? t('opening_bid') : t('leading_bid', {name: names[v.bidder], amount: v.bid}),
        27, 242, 20, dark);
    } else if (over) {
      label('final_scores', t('final_scores'), 27, 171, 27, '#2d2029');
    }

    names.forEach((name, i) => {
      const y = 288 + i * 36;
      const highlight = over ? v.winners.includes(i) : i === turn;
      const color = highlight ? GOLD : MUTED;
      label('seat_' + i, (highlight ? '▸ ' : '') + name, 20, y, 20, color);
      label('score_' + i, t('score_line', {florins: v.florins[i], points: v.points[i]}), 237, y, 19, color);
      if (!over && v.passed[i]) label('passed_' + i, '×', 215, y, 20, MUTED);
      label('estate_arrow_' + i, seat === i ? '▾' : '›', 493, y, 20, color);
      if (seat !== i) scene.targets.push({id: 'estate_' + i, board: 'main', position: {x: 260, y: y + 15},
        hit_area: {x: -248, y: -17, width: 496, height: 34}, color: '#00000000',
        aria_label: t('estate_title', {name})});
    });

    label('estate_title', t('estate_title', {name: names[seat]}), 20, 440, 20, GOLD);
    const estate = v.estates[seat] ?? [];
    if (!estate.length) label('empty', t('estate_empty'), 20, 466, 19, MUTED);
    estate.forEach((id, i) => label('owned_' + id, item(id), 20 + (i % 2) * 255,
      466 + Math.floor(i / 2) * 23, 18));

    let makeMove;
    if (active) {
      const min = v.bid + 10;
      const max = v.florins[actor];
      if (min <= max) {
        if (event?.type === 'change' && event.id === 'amount' && Number.isFinite(event.value)) {
          local.amount = Math.max(min, Math.min(max, Math.floor(event.value / 10) * 10));
        }
        const amount = local.amount ?? min;
        if (min < max) scene.controls.push({id: 'amount', kind: 'number', label: t('bid_amount'), value: amount, min, max, step: 10});
        scene.controls.push({id: 'bid', kind: 'button', label: t('bid_button', {amount})});
        if (tap === 'bid') makeMove = {action: 'bid', amount};
      } else {
        label('short_funds', t('short_funds'), 27, 264, 17, '#2d2029');
      }
      scene.controls.push({id: 'pass', kind: 'button', label: t('pass_button')});
      if (tap === 'pass') makeMove = {action: 'pass', amount: 0};
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
