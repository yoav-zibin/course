const SUIT_MARK = {S: '♠', H: '♥', D: '♦', C: '♣'};
const face = card => rankOf(card) + SUIT_MARK[card.slice(-1)];
const pageSize = 14;

// A table card is worth highlighting if it belongs to at least one matching
// group. The full selection still has to partition into disjoint groups.
function capturableCards(table, played) {
  return table.filter(card => {
    let sums = 1;
    for (const other of table) {
      if (other === card) continue;
      let next = sums;
      for (const value of valuesOf(other)) next |= sums << value;
      sums = next & 0x7fff;
    }
    return valuesOf(played).some(goal => valuesOf(card).some(value =>
      value <= goal && (sums & (1 << (goal - value)))));
  });
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, field) => args[field] ?? token);
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, text, y, font_size = 18, color = '#fff1d6') =>
      scene.labels.push({id, text, x: 12, y, font_size, color});
    const control = (id, key, args) => scene.controls.push({id, label: t(key, args), kind: 'button'});
    const card = (id, cardId, x, y, action, highlighted, selected, recent = false, scale = 1) => {
      const position = {x, y};
      if (highlighted || selected || recent) scene.pieces.push({
        id: 'halo_' + id, type: selected ? 'selected' : highlighted ? 'hint' : 'highlight', board: 'table', position, actions: [], scale,
      });
      scene.pieces.push({
        id: 'card_' + cardId, type: /[HD]$/.test(cardId) ? 'red' : 'dark', board: 'table', position, text: face(cardId), actions: [], scale,
      });
      if (action) scene.targets.push({
        id, board: 'table', position, aria_label: t(action, {card: face(cardId)}),
        color: '#00000000', hit_area: {x: -28, y: -30, width: 56, height: 60},
      });
    };

    const phase = state.status;
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = phase === 'ongoing' && !state.replay && seat != null && turn === seat;
    const hand = view.hand || [];
    const table = view.table || [];
    const last = view.last_play;
    const key = phase + ':' + state.move_count + ':' + seat + ':' + Boolean(state.replay);
    const local = previous?.key === key ? {...previous} : {key, card: null, picks: [], page: 0};
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const maxPage = active ? Math.max(0, Math.ceil(table.length / pageSize) - 1) : 0;
    local.page = Math.min(local.page, maxPage);
    if (event === 'table_next') local.page = Math.min(local.page + 1, maxPage);
    if (event === 'table_prev') local.page = Math.max(0, local.page - 1);

    const handTap = event.startsWith('capture_hand_') && event.slice('capture_hand_'.length);
    if (!active || !hand.includes(local.card) || event === 'clear_selection') {
      local.card = null;
      local.picks = [];
    }
    if (active && hand.includes(handTap)) {
      local.card = local.card === handTap ? null : handTap;
      local.picks = [];
    }
    const available = local.card ? capturableCards(table, local.card) : [];
    const suggested = available.length ? findCapture(available, local.card) : null;
    const tableTap = event.startsWith('capture_take_') && event.slice('capture_take_'.length);
    if (available.includes(tableTap) && Math.floor(table.indexOf(tableTap) / pageSize) === local.page) {
      local.picks = local.picks.includes(tableTap)
        ? local.picks.filter(pick => pick !== tableTap) : [...local.picks, tableTap];
    }
    if (event === 'capture_suggest' && suggested) local.picks = suggested;
    const valid = Boolean(local.card && partitionOk(local.card, local.picks));
    let makeMove;
    if (event === 'capture_confirm' && valid) makeMove = {card: local.card, take: local.picks};
    if (event === 'capture_trail' && local.card) makeMove = {card: local.card};

    const name = i => {
      const text = state.players?.[i]?.name || t('seat', {number: i + 1});
      const chars = Array.from(text);
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : text;
    };
    const finished = phase === 'over' || view.phase === 'over';
    const result = view.winner === -1 ? t('drawn') :
      Number.isInteger(view.winner) ? t('wins', {name: name(view.winner)}) : t('over');
    const status = finished ? result : state.replay ? t('history_turn', {
      index: state.move_count, name: name(turn ?? view.to_move ?? 0),
    }) : active ? t('your_move', {name: name(turn)}) :
      turn != null ? t('waiting_for', {names: name(turn)}) : t('waiting_platform');
    label('status', status, 10, 22);
    if (view.stock_count !== undefined && !finished) label('stock', t('stock', {count: view.stock_count}), 40);
    if (last) label('last', t(last.tabla ? 'last_tabla' : last.took ? 'last_capture' : 'last_trail', {
      name: name(last.player), count: last.took, card: face(last.card),
    }), finished ? 46 : 119, 16, '#f1cd80');

    if (finished && view.score_detail) {
      const score = view.score_detail;
      for (let i = 0; i < 2; i++) {
        const y = 112 + i * 130;
        label('total_' + i, t('total', {name: name(i), total: score.totals[i]}), y, 24, '#f1cd80');
        label('cards_' + i, t('card_points', {count: score.card_counts[i], points: score.point_cards[i]}), y + 38);
        label('bonuses_' + i, t('bonuses', {most: score.most_cards_points[i], tablas: score.tabla_points[i]}), y + 68);
      }
    } else {
      (view.captured_counts || []).forEach((count, i) =>
        label('count_' + i, t('seat_counts', {name: name(i), count, tablas: view.tablas[i]}), 66 + i * 24, 17));
      label('table', t('table_page', {count: table.length, page: local.page + 1, pages: maxPage + 1}), 150, 17);
      if (!table.length) label('empty', t('table_empty'), 220);
      // The host disables controls in read-only views. Keep the entire
      // table visible in those views and let the host fit its expanded bounds.
      const compact = !active && table.length > pageSize;
      const columns = compact ? 10 : 7;
      const rowHeight = compact ? 46 : 62;
      const handOffset = compact ? Math.max(0, Math.ceil(table.length / columns) * rowHeight - 104) : 0;
      const visible = active ? table.slice(local.page * pageSize, (local.page + 1) * pageSize) : table;
      visible.forEach((item, i) => {
        const picked = local.picks.includes(item);
        const legal = available.includes(item);
        const x = compact ? 27 + i % columns * 41 : 38 + i % columns * 58;
        const y = (compact ? 197 : 206) + Math.floor(i / columns) * rowHeight;
        card('capture_take_' + item, item, x, y,
          legal ? (picked ? 'remove_card' : 'take_card') : null, legal, picked, last?.card === item && !last.took,
          compact ? 0.72 : 1);
      });
      if (local.page > 0) control('table_prev', 'pile_table_prev');
      if (local.page < maxPage) control('table_next', 'pile_table_next');
      if (hand.length) label('hand', t('hand_label'), 307 + handOffset, 18);
      hand.forEach((item, i) => card('capture_hand_' + item, item, 212 + (i - (hand.length - 1) / 2) * 62, 365 + handOffset,
        active ? 'choose_card' : null, active, local.card === item));
      if (active) {
        label('instruction', t(!local.card ? 'choose_hand' : valid ? 'capture_ready' : !available.length ? 'trail_only' :
          local.picks.length ? 'adjust_capture' : 'choose_capture', {
          card: local.card && face(local.card), count: local.picks.length,
        }), 408, 17);
        if (local.card) {
          if (valid) control('capture_confirm', 'capture_button');
          control('capture_trail', 'trail_card', {card: face(local.card)});
          if (suggested && !valid) control('capture_suggest', 'show_capture');
          control('clear_selection', 'pile_cancel');
        }
      }
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
