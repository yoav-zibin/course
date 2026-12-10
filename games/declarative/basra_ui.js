const SUIT_SYMBOLS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const face = card => rankOf(card) + SUIT_SYMBOLS[card.slice(-1)];
const PAGE_SIZE = 14;

// A floor card is usable if it matches directly or can belong to a sum
// group. Any such group can be extended to a complete capture.
function canUse(floor, played, candidate) {
  if (rankOf(played) === rankOf(candidate)) return true;
  const target = valueOf(played);
  const value = valueOf(candidate);
  if (target === null || value === null || value >= target) return false;
  return subsetSumExists(floor.filter(card => card !== candidate), target - value, 1);
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === turn;
    const finished = view.phase === 'over' || state.status === 'over';
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = index => state.players?.[index]?.name || String(index + 1);
    const floor = view.floor || [];
    const hand = view.hand || [];
    const maxPage = Math.max(0, Math.ceil(floor.length / PAGE_SIZE) - 1);
    const key = [state.move_count, state.my_player_index, seat, Boolean(state.replay)].join(':');
    const local = previous?.key === key ? {...previous} : {key, card: null, picks: [], page: 0};
    const event = message.event?.type === 'tap' ? message.event.id : '';
    if (event === 'table_next') local.page++;
    if (event === 'table_prev') local.page--;
    local.page = Math.max(0, Math.min(local.page, maxPage));

    const handTap = /^capture_hand_(\w+)$/.exec(event)?.[1];
    if (!active || event === 'clear_selection') {
      local.card = null;
      local.picks = [];
    } else if (hand.includes(handTap)) {
      local.card = handTap === local.card ? null : handTap;
      local.picks = [];
    }
    const played = local.card;
    const sweeper = played && isSweeper(played);
    const sweep = sweeper && floor.length > 0;
    const suggested = played && !sweeper ? findCapture(floor, played) : null;
    const usable = suggested ? floor.filter(card => canUse(floor, played, card)) : [];
    if (event === 'capture_suggest' && suggested) local.picks = suggested.slice();
    const floorTap = /^capture_take_(\w+)$/.exec(event)?.[1];
    if (usable.includes(floorTap)) {
      local.picks = local.picks.includes(floorTap)
        ? local.picks.filter(card => card !== floorTap) : [...local.picks, floorTap];
    }
    const picks = local.picks;
    const complete = suggested && picks.length > 0 && partitionOk(played, picks) &&
      !moreCapturable(floor, played, picks);
    let move;
    if (active && event === 'capture_confirm' && complete) move = {card: played, take: picks};
    if (active && event === 'capture_trail' && played && !suggested) move = {card: played};

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, text, x, y, fontSize, color = '#f9ecd1', width = 392) => {
      const length = Array.from(text).length;
      const wide = /[\u3000-\u9fff]/.test(text) ? 0.92 : 0.62;
      scene.labels.push({id, text, x, y, font_size: Math.min(fontSize, width / Math.max(1, length * wide)), color});
    };
    const control = (id, key) => scene.controls.push({id, label: t(key), kind: 'button'});
    const piece = (id, type, position, text) => scene.pieces.push({id, type, board: 'table', position,
      ...(text === undefined ? {} : {text})});
    const card = (id, value, position, enabled, selected, action) => {
      if (enabled || selected) piece('halo_' + id, selected ? 'selected' : 'hint', position);
      piece('face_' + id, /[HD]$/.test(value) ? 'red' : 'dark', position, face(value));
      if (enabled) scene.targets.push({id, board: 'table', position, color: '#00000000',
        aria_label: t(action, {card: face(value)}), hit_area: {x: 0, y: 0, width: 54, height: 60}});
    };

    const winner = view.winner;
    const status = finished ? winner >= 0 && winner != null ? t('wins', {name: name(winner)}) :
      winner === -1 ? t('drawn') : t('over') : active ? t('board_turn') :
      turn != null ? t('waiting_for', {names: name(turn)}) : t('waiting_platform');
    label('status', status, 16, 12, 25, '#fff1d6');
    if (view.last_play) {
      const last = view.last_play;
      const feedback = last.sweep ? last.basra ? 'last_sweep_basra' : 'last_sweep' :
        last.took ? last.basra ? 'last_basra' : 'last_capture' : 'last_trail';
      label('last-play', t(feedback, {name: name(last.player), card: face(last.card), count: last.took}),
        16, 48, 17, last.basra ? '#f1cd80' : '#d1e6df');
    }

    const scores = view.score_detail;
    if (finished && scores) {
      for (const i of [0, 1]) {
        const y = 99 + i * 130;
        label('result-' + i, t('basra_total', {name: name(i), total: scores.totals[i]}), 16, y, 23);
        label('majority-' + i, t('basra_majority', {cards: scores.card_counts[i], points: scores.card_points[i]}),
          16, y + 34, 18);
        label('bonuses-' + i, t('basra_bonuses', {jacks: scores.jacks[i], aces: scores.aces[i],
          bonus: scores.bonus_cards[i], basras: scores.basra_points[i]}), 16, y + 61, 18);
      }
      return {scene, local_state: local};
    }

    if (view.captured_counts) {
      for (const i of [0, 1]) {
        label('player-' + i, t('basra_counts', {name: name(i), cards: view.captured_counts[i], basras: view.basras[i]}),
          16, 76 + i * 23, 17, i === turn ? '#f1cd80' : '#d1e6df');
      }
    }
    label('floor', t('floor_label'), 16, 132, 18, '#f1cd80', 140);
    label('stock', t('stock', {count: view.stock_count ?? 0}), 164, 132, 17, '#d1e6df', 130);
    if (maxPage > 0) label('floor-page', `${local.page + 1} / ${maxPage + 1}`, 350, 132, 17);
    if (!floor.length) label('empty', t('floor_empty'), 24, 205, 20, '#d1e6df');
    floor.slice(local.page * PAGE_SIZE, (local.page + 1) * PAGE_SIZE).forEach((value, i) =>
      card('capture_take_' + value, value, {x: 38 + i % 7 * 58, y: 190 + Math.floor(i / 7) * 64},
        usable.includes(value), sweep || picks.includes(value), 'take_card'));

    if (hand.length) label('hand', t('hand_label'), 16, 299, 18, '#d1e6df');
    hand.forEach((value, i) => card('capture_hand_' + value, value, {x: 212 + (i - (hand.length - 1) / 2) * 82, y: 358},
      active, played === value, 'play_card'));

    if (active) {
      const hint = !played ? 'basra_choose_card' : sweep ? 'basra_sweep_hint' :
        !suggested ? 'basra_trail_hint' : complete ? 'basra_ready' : 'basra_choose_capture';
      label('action', t(hint, {card: played ? face(played) : '', count: sweep ? floor.length : picks.length}),
        16, 398, 19, '#f1cd80');
      if (complete) control('capture_confirm', 'capture_button');
      if (played && !suggested) control('capture_trail', sweep ? 'sweep_button' : 'play_button');
      if (suggested && !complete) control('capture_suggest', 'pile_suggest');
      if (played) control('clear_selection', 'pile_cancel');
    }
    if (local.page > 0) control('table_prev', 'pile_table_prev');
    if (local.page < maxPage) control('table_next', 'pile_table_next');
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  }
};
