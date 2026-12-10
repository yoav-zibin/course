const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = {11: 'J', 12: 'Q', 13: 'K', 14: 'A'};

function face(card) {
  return (RANKS[card.rank] ?? card.rank) + SUITS[card.suit];
}

function cardId(card) {
  return card.rank + '_' + card.suit;
}

function moveIndices(move) {
  if (move.spread) return move.spread;
  if (move.hit) return [move.hit.card];
  const index = move.discard ?? move.knock;
  return index == null ? [] : [index];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 16).join(''));
    const turn = state.turn_of_player_indices?.[0];
    const seat = view.you ?? state.acting_for_player_index;
    const over = state.status === 'over' || view.endKind != null;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      turn != null && state.acting_for_player_index === turn && seat === turn;
    const hand = view.hand ?? [];
    const options = active ? view.board_options : [];
    const key = state.move_count + ':' + seat + ':' + active;
    const tap = event?.type === 'tap' ? event.id : '';
    let picked = previous?.key === key ? previous.picked : [];
    const pages = [...(previous?.pages ?? [0, 0])];
    const supports = (indices, selection) => selection.every(index => indices.includes(index));
    const spreadOptions = options.filter(move => move.spread);
    const index = active ? hand.findIndex(card => tap === 'card_' + cardId(card)) : -1;

    if (tap === 'clear') picked = [];
    if (index !== -1 && view.phase === 'play') {
      if (picked.includes(index)) {
        picked = picked.filter(value => value !== index);
      } else {
        const next = [...picked, index];
        picked = spreadOptions.some(move => supports(move.spread, next)) ? next : [index];
      }
    }
    for (let owner = 0; owner < 2; owner++) {
      const available = Math.max(0, view.spreads[owner].length - 1);
      const change = tap === 'next_' + owner ? 1 : tap === 'previous_' + owner ? -1 : 0;
      pages[owner] = Math.max(0, Math.min(available, pages[owner] + change));
    }

    const scene = {pieces: [], labels: [], controls: []};
    const commands = new Map();
    const label = (id, text, x, y, size = 22, color = '#f9eddb', width = 550) => {
      const length = Math.max(1, Array.from(text).length);
      scene.labels.push({
        id: 'label_' + id, text, x, y, color,
        font_size: Math.min(size, Math.floor(width / (length * 0.62))),
      });
    };
    const button = (id, key, args, move) => {
      scene.controls.push({id, label: t(key, args), kind: 'button'});
      if (move) commands.set(id, move);
    };
    const piece = (id, type, x, y, text, canTap = false) => {
      scene.pieces.push({
        id, type, board: 'main', position: {x, y}, text,
        actions: canTap ? ['tap'] : [],
      });
    };
    const card = (value, x, y, {selected = false, available = false} = {}) => {
      const id = 'card_' + cardId(value);
      if (selected || available) piece('edge_' + id, selected ? 'selected' : 'available', x, y);
      piece(id, value.suit === 1 || value.suit === 2 ? 'red' : 'dark', x, y, face(value), available);
    };
    const back = (id, x, y, available = false) => {
      if (available) piece('edge_' + id, 'available', x, y);
      piece(id, 'back', x, y, '◇', available);
    };
    const rosterLabel = owner => t(owner === seat ? 'player_line_you' : 'player_line', {name: names[owner]});
    const winner = view.winner;
    const result = view.endKind === 'tonk' ? (view.draw ? 'tonk_draw' : 'tonk_win')
      : view.endKind === 'showdown' ? (view.draw ? 'showdown_draw' : 'showdown_win')
      : ({knock: 'knock_win', undercut: 'undercut_win', out: 'out_win'})[view.endKind]
        ?? (view.draw ? 'draw' : winner == null ? 'over' : 'wins');
    const title = over ? t(result, {name: names[winner]})
      : active ? t('meld_turn') : t('waiting_for', {names: names[turn] ?? '—'});
    label('status', title, 24, 14, 28, '#ffda99');

    const action = view.lastAction;
    if (action && action.type !== 'claim') {
      const key = ({
        draw_stock: 'drew_stock', draw_discard: 'took_discard',
        spread: 'laid_spread', hit: 'hit_spread', discard: 'discarded', knock: 'knocked',
      })[action.type];
      if (key) label('last_action', t(key, {name: names[action.seat], card: action.card && face(action.card)}),
        24, 49, 21, '#c1dfd6');
    }

    const topSeat = seat == null ? 1 : 1 - seat;
    const bottomSeat = 1 - topSeat;
    const showHand = (owner, y, values) => {
      label('seat_' + owner, rosterLabel(owner), 24, y, 23, '#f9eddb', 270);
      const points = view.tonk?.points[owner] ?? view.deadwood?.[owner];
      const score = points == null ? t('cards', {count: view.counts[owner]})
        : t(view.tonk ? 'opening_score' : 'deadwood_score', {points});
      label('score_' + owner, score, 324, y, 22, '#c1dfd6', 238);
      if (values) {
        values.forEach((value, i) => card(value, 64 + 91 * i, y + 64, {
          available: active && view.phase === 'play' && owner === seat && !view.reveal,
          selected: owner === seat && picked.includes(i),
        }));
      } else {
        for (let i = 0; i < view.counts[owner]; i++) back('hidden_' + owner + '_' + i, 64 + 91 * i, y + 64);
      }
    };
    showHand(topSeat, 86, view.reveal?.[topSeat]);
    showHand(bottomSeat, 391, view.reveal?.[bottomSeat] ?? (bottomSeat === seat ? hand : null));

    const stockMove = options.find(move => move.draw === 'stock');
    const discardMove = options.find(move => move.draw === 'discard');
    label('stock', t('stock_count', {count: view.stock}), 24, 197, 22, '#f9eddb', 115);
    label('discard', t('pile_label'), 157, 197, 22, '#f9eddb', 152);
    if (view.stock) back('stock_card', 66, 260, !!stockMove);
    if (view.top) card(view.top, 196, 260, {available: !!discardMove});
    if (stockMove) {
      commands.set('stock_card', stockMove);
      button('draw_stock', 'draw_stock_button', {}, stockMove);
    }
    if (discardMove) {
      commands.set('card_' + cardId(view.top), discardMove);
      button('draw_discard', 'draw_discard_button', {}, discardMove);
    }
    if (!over) {
      const phase = ({draw: 'phase_draw', play: 'phase_play', tonk: 'phase_tonk'})[view.phase];
      label('phase', t(phase), 324, 203, 23, '#ffda99', 236);
      if (active && view.phase === 'play') {
        label('selection', picked.length ? t('selected_cards', {count: picked.length}) : t('select_cards'),
          324, 235, 23, '#c1dfd6', 236);
      }
      if (view.finalTurns != null) {
        label('final_turns', t('final_turns', {count: view.finalTurns}), 324, 270, 20, '#c1dfd6', 236);
      }
    }

    for (const [row, owner] of [topSeat, bottomSeat].entries()) {
      const groups = view.spreads[owner];
      const page = pages[owner];
      const y = 312 + row * 35;
      const title = owner === seat ? t('your_spreads') : t('spreads_of', {name: names[owner]});
      label('spreads_' + owner, title, 24, y, 19, '#c1dfd6', 145);
      const group = groups[page];
      if (!group) {
        label('empty_' + owner, t('no_spreads'), 184, y, 19);
        continue;
      }
      label('group_' + owner, (page + 1) + '/' + groups.length, 184, y, 18, '#ffda99', 52);
      const ranks = group[0].rank === group[1].rank
        ? (a, b) => a.suit - b.suit
        : (a, b) => (a.rank === 14 ? 1 : a.rank) - (b.rank === 14 ? 1 : b.rank);
      const ordered = [...group].sort(ranks);
      const stride = Math.min(43, 319 / ordered.length);
      ordered.forEach((value, i) => {
        label('meld_' + cardId(value), face(value), 255 + i * stride, y,
          Math.min(22, stride / 1.35), value.suit === 1 || value.suit === 2 ? '#ffc8bf' : '#f9eddb');
      });
    }

    for (const move of options) {
      const indices = moveIndices(move);
      if (indices.length && (indices.length !== picked.length || !supports(indices, picked))) continue;
      if (move.claim) button('claim', 'claim_button', {}, move);
      if (move.spread) button('lay_spread', 'lay_spread_button', {}, move);
      if (move.hit) button('hit_' + move.hit.spread, 'meld_extend', {n: move.hit.spread + 1}, move);
      if (move.discard != null) button('discard', 'meld_discard', {}, move);
      if (move.knock != null) button('knock', 'knock_button', {}, move);
    }
    if (picked.length) button('clear', 'meld_clear');
    for (const owner of [topSeat, bottomSeat]) {
      if (pages[owner] > 0) button('previous_' + owner, 'previous_spread', {name: names[owner]});
      if (pages[owner] + 1 < view.spreads[owner].length) {
        button('next_' + owner, 'next_spread', {name: names[owner]});
      }
    }

    const move = commands.get(tap);
    return {scene, local_state: {key, picked, pages}, ...(move ? {make_move: move} : {})};
  },
};
