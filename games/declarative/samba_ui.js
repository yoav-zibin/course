const HAND_PAGE_SIZE = 14;
const TABLE_PAGE_SIZE = 4;
const RANKS = '23456789TJQKA';
const SUITS = '♣♦♥♠';

function face(card) {
  if (card >= 156) return '★';
  const rank = RANKS[card % 13];
  return (rank === 'T' ? '10' : rank) + SUITS[Math.floor(card % 52 / 13)];
}

function cardsOf(move) {
  if (move.cards) return move.cards;
  if (move.append) return [move.append[1]];
  return move.discard === undefined ? [] : [move.discard];
}

function meldFaces(cards) {
  if (cards.some(card => card >= 156 || card % 13 === 0)) return cards.map(face);
  return [...cards].sort((left, right) => left % 13 - right % 13).map(face);
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg] ?? ''));
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    if (!view) return {scene};

    const over = state.status === 'over' || Boolean(view.end);
    const seat = state.acting_for_player_index;
    const active = !over && state.status === 'ongoing' && !state.replay && seat === view.seat;
    const choices = active ? view.choices : [];
    const hand = view.hand;
    const rows = view.melds.flatMap((groups, player) =>
      groups.map((group, index) => ({group, player, number: index + 1})));
    const pages = Math.max(1, Math.ceil(hand.length / HAND_PAGE_SIZE));
    const tables = Math.max(1, Math.ceil(rows.length / TABLE_PAGE_SIZE));
    const key = view.turns + ':' + seat;
    const tap = event?.type === 'tap' ? event.id : null;
    const local = previous?.key === key ? previous : {picked: [], page: 0, table: 0};
    let page = Math.min(previous?.seat === seat ? (previous?.page ?? 0) : local.page, pages - 1);
    let table = Math.min(previous?.table ?? local.table, tables - 1);
    let picked = active ? local.picked : [];
    const meldMoves = choices.filter(move => move.cards || move.append);
    const meldCards = new Set(meldMoves.flatMap(cardsOf));
    const usable = new Set(choices.flatMap(cardsOf));
    const suggestion = meldMoves[0];
    if (tap === 'rummy_next') page = Math.min(page + 1, pages - 1);
    if (tap === 'rummy_prev') page = Math.max(page - 1, 0);
    if (tap === 'melds_next') table = Math.min(table + 1, tables - 1);
    if (tap === 'melds_prev') table = Math.max(table - 1, 0);
    if (tap === 'rummy_reset') picked = [];
    if (tap === 'samba_suggest' && suggestion) {
      picked = cardsOf(suggestion);
      page = Math.floor(hand.indexOf(picked[0]) / HAND_PAGE_SIZE);
    }
    const pick = /^rummy_pick_(\d+)$/.exec(tap ?? '');
    if (pick && usable.has(Number(pick[1]))) {
      const card = Number(pick[1]);
      if (picked.includes(card)) picked = picked.filter(value => value !== card);
      else if (meldMoves.some(move => [...picked, card].every(value => cardsOf(move).includes(value)))) {
        picked = [...picked, card];
      } else picked = [card];
    }
    const matching = choices.filter(move => {
      const cards = cardsOf(move);
      return cards.length && cards.length === picked.length && picked.every(card => cards.includes(card));
    });
    const append = matching.find(move => move.append);
    if (append && (pick || tap === 'samba_suggest')) {
      const row = rows.findIndex(entry => entry.player === seat && entry.number === append.append[0] + 1);
      if (row >= 0) table = Math.floor(row / TABLE_PAGE_SIZE);
    }

    const cmds = new Map();
    const label = (id, text, x, y, font_size = 17, color = '#fff1d6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    const target = (id, text, x, y, width, height, move) => {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label: text,
                          color: '#00000000', hit_area: {x: 0, y: 0, width, height}});
      if (move) cmds.set(id, move);
    };
    const button = (id, text, move) => {
      scene.controls.push({id, label: text, kind: 'button'});
      if (move) cmds.set(id, move);
    };
    const card = (id, value, x, y, highlight) => {
      const text = face(value);
      if (highlight) piece('rim_' + id, highlight, x, y);
      piece(id, /[♥♦]$/.test(text) ? 'red' : 'dark', x, y, text);
    };
    const names = state.players.map(player => {
      const chars = Array.from(player.name);
      return chars.length > 12 ? chars.slice(0, 11).join('') + '…' : player.name;
    });

    const status = over ? (view.winners.length ? t('winners', {names: names[view.winners[0]]}) : t('tie')) :
      active ? t('board_turn') : t('board_wait', {name: names[view.seat]});
    label('status', status, 15, 10, 24);
    const last = view.last;
    if (last && last.count !== 0) {
      label('last_move', t('samba_last_' + last.kind, {
        name: names[last.seat], count: last.count, cards: last.cards?.map(face).join(' '), group: last.group,
      }), 15, 42, 17, '#b6e5d2');
    }
    view.counts.forEach((count, index) => {
      const turn = !over && index === view.seat;
      const name = (turn ? '▶ ' : '') + names[index];
      const score = over && view.scores ? view.scores[index] : view.table_points[index];
      const x = 15 + (index % 2) * 222;
      const y = 70 + Math.floor(index / 2) * 42;
      label('name_' + index, name, x, y, 17, turn ? '#ffd588' : '#fff1d6');
      label('score_' + index, t(over ? 'samba_final' : 'samba_seat', {count, score}),
        x, y + 19, 15, '#b6e5d2');
    });

    const draw = choices.find(move => move.draw === 0);
    const take = choices.find(move => move.draw === 1);
    const drawText = t(view.stock_count ? 'stock' : 'samba_score', {count: Math.min(2, view.stock_count)});
    const takeText = t('take');
    if (draw) piece('stock_rim', 'gold', 48, 199);
    piece('stock', 'stock_back', 48, 199, String(view.stock_count));
    if (draw) target('samba_draw', drawText, 48, 199, 56, 66, draw);
    if (view.top >= 0) card('discard_pile', view.top, 48, 280, take ? 'gold' : null);
    else piece('discard_empty', 'empty', 48, 280, '–');
    if (take) target('samba_take', takeText + ' · ' + face(view.top), 48, 280, 56, 66, take);
    label('stock_caption', drawText, 86, 179, 15);
    label('discard_caption', take ? takeText : t('samba_discard_pile'), 86, 254, 15);
    if (draw) button('rummy_action_stock', drawText, draw);
    if (take) button('rummy_action_take', takeText + ' · ' + face(view.top), take);

    const pageText = (index, count) => count > 1 ? ' · ' + (index + 1) + '/' + count : '';
    label('table', t('rummy_melds') + pageText(table, tables), 230, 157, 17, '#b6e5d2');
    if (!rows.length) label('no_melds', '–', 230, 185, 17);
    rows.slice(table * TABLE_PAGE_SIZE, (table + 1) * TABLE_PAGE_SIZE).forEach((row, index) => {
      const faces = meldFaces(row.group);
      const y = 184 + index * 35;
      const highlighted = last?.seat === row.player && last?.group === row.number;
      label('meld_owner_' + index, names[row.player] + ' · #' + row.number,
        230, y, 14, highlighted ? '#ffd588' : '#b6e5d2');
      const shown = faces.slice(0, 7).join(' ') + (faces.length > 7 ? ' +' + (faces.length - 7) : '');
      label('meld_' + index, shown, 230, y + 15, 15);
    });

    if (over && view.end) label('phase', t('samba_end_' + view.end), 15, 327, 18, '#ffd588');
    else if (active && view.phase === 1) {
      const prompt = picked.length ? picked.map(face).join('  ') :
        t(suggestion ? 'samba_meld_hint' : 'samba_discard_hint');
      label('phase', prompt, 15, 327, 18, '#ffd588');
    } else if (active) label('phase', t('samba_draw_hint'), 15, 327, 18, '#ffd588');
    if (hand.length) label('hand', t('rummy_hand') + pageText(page, pages), 15, 354, 17, '#b6e5d2');
    hand.slice(page * HAND_PAGE_SIZE, (page + 1) * HAND_PAGE_SIZE).forEach((value, index) => {
      const x = 39 + (index % 7) * 62;
      const y = 410 + Math.floor(index / 7) * 76;
      const highlight = picked.includes(value) ? 'gold' : meldCards.has(value) ? 'mint' : null;
      card('hand_' + value, value, x, y, highlight);
      if (usable.has(value)) {
        target('rummy_pick_' + value, t('rummy_select', {card: face(value)}), x, y, 56, 66);
      }
    });

    matching.forEach((move, index) => {
      let text;
      if (move.append) text = t('append', {card: face(move.append[1]), number: move.append[0] + 1});
      else if (move.cards) text = t('meld', {cards: meldFaces(move.cards).join(' ')});
      else text = t('discard', {card: face(move.discard)});
      button('rummy_action_' + index, text, move);
    });
    if (picked.length) button('rummy_reset', t('rummy_reset'));
    else if (suggestion) button('samba_suggest', t('samba_suggest'));
    if (page > 0) button('rummy_prev', t('rummy_hand_prev'));
    if (page + 1 < pages) button('rummy_next', t('rummy_hand_next'));
    if (table > 0) button('melds_prev', t('rummy_melds_prev'));
    if (table + 1 < tables) button('melds_next', t('rummy_melds_next'));

    const move = cmds.get(tap);
    return {scene, local_state: {key, seat, picked, page, table}, ...(move ? {make_move: move} : {})};
  },
};
