const VALUES = {'1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, J: 8, H: 9, K: 10};
const SUITS = {O: '●', C: '♥', E: '♠', B: '✦'};
const value = card => VALUES[card[0]];
const face = card => value(card) + SUITS[card[1]];
const total = cards => cards.reduce((sum, card) => sum + value(card), 0);

function reaches(cards, goal) {
  if (goal < 0) return false;
  let possible = 1;
  for (const card of cards) possible |= possible << value(card);
  return Boolean(possible & (1 << goal));
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const seat = state.acting_for_player_index;
    const turnSeat = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === turnSeat;
    const t = (key, args = {}) => state.strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = index => {
      if (index == null || index < 0) return '';
      const player = state.players?.find(player => player.player_index === index);
      if (!player?.name) return String(index + 1);
      const characters = Array.from(player.name);
      return characters.length > 14 ? characters.slice(0, 13).join('') + '…' : player.name;
    };
    const hand = view.hand || [];
    const table = view.table || [];
    const key = state.move_count + ':' + seat + ':' + Boolean(state.replay);
    const pageSize = 14;
    const maxPage = Math.max(0, Math.ceil(table.length / pageSize) - 1);
    const local = {
      key,
      card: active && key === previous?.key ? previous.card : null,
      picks: active && key === previous?.key ? previous.picks : [],
      page: key === previous?.key ? Math.min(previous.page, maxPage) : 0,
    };
    const tap = message.event?.type === 'tap' ? message.event.id : '';
    if (tap === 'table_next') local.page = Math.min(local.page + 1, maxPage);
    if (tap === 'table_prev') local.page = Math.max(0, local.page - 1);

    const event = active ? tap : '';
    const handTap = /^capture_hand_(\w+)$/.exec(event)?.[1];
    if (hand.includes(handTap) || event === 'clear_selection') {
      local.card = handTap && handTap !== local.card ? handTap : null;
      local.picks = [];
    }
    const goal = local.card ? 15 - value(local.card) : 0;
    const valid = picks => Boolean(local.card && picks.length && total(picks) === goal);
    const canExtend = picks => reaches(table.filter(card => !picks.includes(card)), goal - total(picks));
    const tableTap = /^capture_take_(\w+)$/.exec(event)?.[1];
    const visible = table.slice(local.page * pageSize, (local.page + 1) * pageSize);
    if (local.card && visible.includes(tableTap)) {
      if (local.picks.includes(tableTap)) local.picks = local.picks.filter(card => card !== tableTap);
      else if (canExtend([...local.picks, tableTap])) local.picks = [...local.picks, tableTap];
    }
    const picked = table.filter(card => local.picks.includes(card));
    const canTrail = local.card && !reaches(table, goal);
    let makeMove;
    if (event === 'capture_confirm' && valid(picked)) makeMove = {card: local.card, take: picked};
    if (event === 'capture_trail' && canTrail) makeMove = {card: local.card};

    const scene = {pieces: [], labels: [], controls: []};
    const label = (id, text, x, y, font_size = 21, color = '#fff1d6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const control = (id, key, disabled = false) =>
      scene.controls.push({id, label: t(key), kind: 'button', disabled});
    const card = (id, code, position, enabled, selected, action) => {
      if (enabled || selected) {
        scene.pieces.push({id: 'border_' + id, type: selected ? 'selected' : 'hint', board: 'table', position});
      }
      scene.pieces.push({id, type: 'suit_' + code[1], board: 'table', position, text: face(code), selected,
        actions: enabled ? ['tap'] : [], aria_label: t(action, {card: face(code)})});
    };
    const over = state.status === 'over' || view.phase === 'over';
    const winner = name(view.winner);
    label('status', over ? view.final ? winner ? t('wins', {name: winner}) : t('draw') : t('over')
      : active ? t('your_move', {name: name(turnSeat)})
      : turnSeat != null ? t('waiting_for', {names: name(turnSeat)}) : t('spectating'), 17, 16, 27);

    const pair = (key, counts) => t(key, {mine: counts[0], theirs: counts[1]});
    if (view.final) {
      label('players', name(0) + '  /  ' + name(1), 17, 150, 23);
      label('points', pair('score_line', view.final.points), 17, 192, 30, '#ffdb82');
      label('cards', pair('detail_cards', view.final.cards), 17, 241);
      label('coins', pair('detail_oros', view.final.oros), 17, 275);
      label('sevens', pair('detail_sevens', view.final.sevens), 17, 309);
      label('sweeps', pair('escobas', view.escobas), 17, 343);
      label('velo', view.final.velo >= 0 ? t('detail_velo', {name: name(view.final.velo)})
        : t('detail_velo_none'), 17, 381, 19);
      return {scene, local_state: local};
    }

    if (view.stock_count != null) label('stock', t('stock', {count: view.stock_count}), 17, 56, 19);
    const viewer = seat ?? state.my_player_index;
    if (view.hand_counts && (viewer === 0 || viewer === 1)) {
      label('opponent', t('opponent_cards', {count: view.hand_counts[1 - viewer]}), 218, 56, 19);
    }
    if (view.escobas) label('score', pair('escobas', view.escobas) + '  ·  ' + name(0) + ' / ' + name(1),
      17, 84, 19, '#ffdb82');
    if (view.last_play) {
      const play = view.last_play;
      const args = {name: name(play.player), card: face(play.card), count: play.took.length};
      label('last', t(play.escoba ? 'escoba_note' : play.took.length ? 'capture_count' : 'last_trail', args),
        17, 113, 19);
    } else if (view.opening) {
      label('last', t('opening_note', {name: name(view.dealer), count: view.opening}), 17, 113, 18);
    }

    label('table', t('table_label'), 17, 151);
    if (maxPage) label('page', t('page_label', {page: local.page + 1, pages: maxPage + 1}), 320, 151, 17);
    if (!table.length) label('empty', t('table_empty'), 17, 199, 22);
    visible.forEach((code, i) => {
      const selected = picked.includes(code);
      card('capture_take_' + code, code, {x: 39 + i % 7 * 67, y: 213 + Math.floor(i / 7) * 81},
        Boolean(local.card && (selected || canExtend([...picked, code]))), selected, 'take_card');
    });
    if (local.page > 0) control('table_prev', 'pile_table_prev');
    if (local.page < maxPage) control('table_next', 'pile_table_next');
    if (!over && hand.length) {
      label('hand', t('hand_label'), 17, 345, 20);
      hand.forEach((code, i) => card('capture_hand_' + code, code,
        {x: 240 + (i - (hand.length - 1) / 2) * 78, y: 404}, active, local.card === code, 'play_card'));
    }
    if (active) {
      if (canTrail) {
        control('capture_trail', 'trail_button');
        label('guide', t('trail_hint'), 17, 451, 23);
      } else if (local.card) {
        control('capture_confirm', 'capture_button', !valid(picked));
        label('guide', t('capture_total', {sum: value(local.card) + total(picked)}), 17, 451, 23);
      } else {
        label('guide', t('choose_hand'), 17, 451, 23);
      }
      if (local.card) control('clear_selection', 'pile_cancel');
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
