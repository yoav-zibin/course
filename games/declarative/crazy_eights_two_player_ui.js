const SUITS = ['♠', '♥', '♦', '♣'];
const FACE_RANKS = {11: 'J', 12: 'Q', 13: 'K', 14: 'A'};
const PAGE_SIZE = 10;
const rank = card => FACE_RANKS[card.rank] ?? card.rank;
const face = card => rank(card) + SUITS[card.suit];

const gameUI = {
  reduce(message, previous) {
    const state = message.type === 'ui_event' ? message.state_changed : message;
    const tap = message.type === 'ui_event' && message.event.type === 'tap' ? message.event.id : null;
    const v = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, key) => args[key] ?? '');
    const name = i => Array.from(state.players[i]?.name ?? '').slice(0, 18).join('');
    const turn = state.turn_of_player_indices?.[0] ?? v.turnSeat;
    const over = state.status === 'over' || v.winner != null || v.draw;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      turn != null && state.acting_for_player_index === turn;
    const hand = v.hand ?? [];
    const options = active ? v.portable_options : [];
    const plays = new Map();
    for (const option of options) {
      if (option.play == null) continue;
      if (!plays.has(option.play)) plays.set(option.play, []);
      plays.get(option.play).push(option);
    }
    const draw = options.find(option => option.draw);
    const key = JSON.stringify([state.move_count, v.you, turn, !!state.replay]);
    let {page, selected} = previous?.key === key ? previous : {page: 0, selected: null};
    const lastPage = Math.max(0, Math.ceil(hand.length / PAGE_SIZE) - 1);
    page = Math.min(page, lastPage);
    if (!plays.has(selected)) selected = null;

    let move;
    if (tap === 'shed_previous' && selected == null) page = Math.max(0, page - 1);
    if (tap === 'shed_next' && selected == null) page = Math.min(lastPage, page + 1);
    if (tap === 'shed_reset') selected = null;
    if (selected != null) {
      const suit = /^suit_([0-3])$/.exec(tap ?? '');
      if (suit) move = plays.get(selected).find(option => option.suit === Number(suit[1]));
    } else {
      const card = /^shed_hand_(\d+)$/.exec(tap ?? '');
      if (card) {
        const index = Number(card[1]);
        const choices = plays.get(index);
        if (choices && Math.floor(index / PAGE_SIZE) === page) {
          if (choices.length === 1) move = choices[0];
          else selected = index;
        }
      }
      if (tap === 'draw_card') move = draw;
    }
    if (move) selected = null;

    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, value, x, y, size, color = '#f9ecd9', width = 368) => {
      const font_size = Math.min(size, Math.floor(width / (Math.max(1, Array.from(value).length) * 0.57)));
      scene.labels.push({id, text: value, x, y, font_size, color});
    };
    const button = (id, text) => scene.controls.push({id, label: text, kind: 'button'});
    const card = (id, value, x, y, canPlay = false, chosen = false) => {
      const position = {x, y};
      const color = value.suit === 1 || value.suit === 2 ? 'red' : 'dark';
      scene.pieces.push(
        {id: 'edge_' + id, type: chosen ? 'selected' : canPlay ? 'available' : 'quiet', position, board: 'main', actions: []},
        {id: 'face_' + id, type: color, position, board: 'main', text: face(value), actions: []},
      );
      if (canPlay) scene.targets.push({id, position, board: 'main', color: '#00000000',
        aria_label: face(value), hit_area: {x: -33, y: -34, width: 66, height: 68}});
    };

    const outcome = v.winner != null ? t(v.blocked ? 'blocked_win' : 'wins', {name: name(v.winner)}) :
      v.draw ? t(v.blocked ? 'blocked_tie' : 'draw') : t('over');
    const status = over ? outcome : active ? t('shed_turn') : t('waiting_for', {names: name(turn)});
    label('status', status, 16, 12, 23, '#f6cc80');
    if (state.replay) label('read_only', t('read_only'), 16, 42, 16, '#b0d7ca');

    const seats = v.you === 1 ? [1, 0] : [0, 1];
    seats.forEach((seat, i) => {
      const player = v.you === seat ? t('player_line_you', {name: name(seat)}) : name(seat);
      const x = 16 + i * 192;
      const color = !over && seat === turn ? '#f6cc80' : '#dce9e2';
      label('player_' + seat, player, x, 66, 18, color, 174);
      label('count_' + seat, t(v.counts[seat] === 1 ? 'one_card' : 'cards', {count: v.counts[seat]}), x, 88, 17, color, 174);
    });

    label('discard', t('top_card'), 22, 122, 17, '#f6cc80', 117);
    card('discard', v.top, 59, 190);
    label('suit', t('current_suit', {suit: SUITS[v.currentSuit]}), 114, 145, 21, '#f9ecd9', 265);
    label('stock', t('stock_count', {count: v.stock}), 114, 177, 18, '#b0d7ca', 265);

    const last = v.lastAction;
    const feedback = v.blocked ? t('stock_blocked') :
      !last ? t('opening_hint') : last.type === 'draw' ? t('drew', {name: name(last.seat)}) :
      last.card.rank === 8 ? t('declared_suit', {name: name(last.seat), card: face(last.card), suit: SUITS[v.currentSuit]}) :
      t('played', {name: name(last.seat), card: face(last.card)});
    label('last_move', feedback, 16, 242, 17, '#dce9e2');

    if (active) {
      const hint = selected != null ? t('choose_suit') :
        v.stock === 0 && v.discard === 1 && !plays.size ? t('stock_blocked') :
        !plays.size ? t('no_match') :
        v.top.rank === 8 ? t('match_suit', {suit: SUITS[v.currentSuit]}) :
        t('match_card', {suit: SUITS[v.currentSuit], rank: rank(v.top)});
      label('action', hint, 16, 269, 18, '#f6cc80');
    }
    if (hand.length) {
      const handLabel = lastPage ? t('hand_page', {page: page + 1, total: lastPage + 1}) : t('shed_hand');
      label('hand', handLabel, 16, 299, 17, '#b0d7ca');
      hand.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).forEach((value, i) => {
        const index = page * PAGE_SIZE + i;
        card('shed_hand_' + index, value, 47 + (i % 5) * 76, 357 + Math.floor(i / 5) * 72,
          selected == null && plays.has(index), selected === index);
      });
    }
    if (selected == null) {
      if (draw) button('draw_card', t(v.stock === 0 && v.discard === 1 ? 'end_blocked' : 'draw_and_end'));
      if (page > 0) button('shed_previous', t('shed_previous'));
      if (page < lastPage) button('shed_next', t('shed_next'));
    } else {
      for (const option of plays.get(selected)) {
        button('suit_' + option.suit, t('suit_button', {suit: SUITS[option.suit]}));
      }
      button('shed_reset', t('shed_reset'));
    }

    return {scene, local_state: {key, page, selected}, ...(move ? {make_move: move} : {})};
  },
};
