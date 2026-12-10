const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const PAGE_SIZE = 10;
const CARD_WIDTH = 58;
const CARD_HEIGHT = 68;

function face(card) {
  return card.slice(0, -1) + SUITS[card.slice(-1)];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const label = (id, text, x, y, size, color = '#f9f0da', width = 400 - x - 14) => {
      const length = Array.from(text.replace(/[\p{Mark}\u200c\u200d]/gu, '')).reduce((sum, ch) =>
        sum + (/[\p{Script=Han}♠♥♦♣]/u.test(ch) ? 1 : 0.62), 0);
      scene.labels.push({id, text, x, y, color, font_size: Math.min(size, Math.floor(width / Math.max(1, length)))});
    };
    if (!view?.rows) {
      label('status', t('waiting_platform'), 16, 18, 23);
      return {scene};
    }

    const names = state.players.map(player => {
      const letters = Array.from(player.name);
      return letters.length > 14 ? letters.slice(0, 13).join('') + '…' : player.name;
    });
    const seat = state.acting_for_player_index ?? state.my_player_index ?? null;
    const turn = state.turn_of_player_indices?.[0] ?? view.to_move;
    const over = view.phase === 'over' || state.status === 'over';
    const setup = view.phase === 'setup';
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === turn;
    const options = active ? view.portable_options ?? [] : [];
    const plays = options.filter(option => option.cards);
    const hand = view.hand;
    const pageCount = Math.max(1, Math.ceil(hand.length / PAGE_SIZE));
    const key = state.move_count + ':' + seat + ':' + active + ':' + (state.replay?.index ?? '');
    let {picked, page} = previous?.key === key ? previous : {picked: [], page: 0};
    const tap = event?.type === 'tap' ? event.id : null;
    if (tap === 'hand_prev') page = Math.max(0, page - 1);
    if (tap === 'hand_next') page = Math.min(pageCount - 1, page + 1);
    if (tap === 'clear') picked = [];
    const choices = new Map();

    function canSelect(value) {
      return picked.includes(value) || (setup ?
        options.some(option => option.swap?.hand === hand.indexOf(value)) :
        plays.some(option => [...picked, value].every(card => option.cards.includes(card))));
    }
    if (active && tap?.startsWith('tap_')) {
      const value = tap.slice(4);
      if (hand.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).includes(value) && canSelect(value)) {
        if (picked.includes(value)) picked = picked.filter(card => card !== value);
        else picked = setup ? [value] : [...picked, value];
      }
    }

    function button(id, text, action) {
      scene.controls.push({id, kind: 'button', label: text});
      if (action) choices.set(id, action);
    }
    function target(id, text, x, y, action) {
      scene.targets.push({
        id, board: 'main', position: {x, y}, aria_label: text, color: '#00000000',
        hit_area: {x: -CARD_WIDTH / 2, y: -CARD_HEIGHT / 2, width: CARD_WIDTH, height: CARD_HEIGHT},
      });
      if (action) choices.set(id, action);
    }
    function piece(id, type, x, y, props = {}) {
      scene.pieces.push({id, type, board: 'main', position: {x, y}, actions: [], ...props});
    }
    function card(value, x, y, {enabled = false, selected = false, action, covered} = {}) {
      const id = 'card_' + value;
      if (covered) piece(covered, 'back', x + 3, y - 5, {face: 'back'});
      if (enabled) piece('edge_' + value, selected ? 'selected' : 'available', x, y);
      piece(id, 'card', x, y, {text: face(value)});
      if (enabled) target(action ? 'use_' + value : 'tap_' + value, face(value), x, y, action);
    }

    // The selector targets use distinct IDs from the stable card pieces.
    const selection = picked.length ? plays.find(option =>
      option.cards.length === picked.length && picked.every(value => option.cards.includes(value))) : null;
    const ready = options.find(option => option.ready);
    const pickup = options.find(option => option.pickup);
    const status = over ? (view.winner == null ? (view.cap_end ? 'draw_game' : 'over') : 'wins') :
      state.replay ? 'replay' : setup && !active ? 'arrange_wait' : active ? 'shed_turn' : 'shed_wait';
    label('status', t(status, {
      name: names[over ? view.winner : turn],
      index: state.replay?.index, total: state.replay?.total,
    }), 16, 16, 25);

    let hint;
    if (over) hint = view.cap_end ? 'limit_reached' : view.winner != null ? 'all_shed' : null;
    else if (active) {
      if (setup) hint = picked.length ? 'swap_row' : 'choose_swap';
      else if (!plays.length) hint = view.pile_count ? 'take_needed' : 'pass_needed';
      else if (!hand.length) hint = 'play_row';
      else hint = selection ? 'confirm_play' : 'choose_play';
    } else if (seat === null && !state.replay) hint = 'spectating';
    if (hint) label('hint', t(hint), 16, 49, 19, '#ffe098');

    const last = view.last;
    if (last) {
      let key = 'last_played';
      if (last.pass) key = 'last_pass';
      else if (last.pickup) key = 'last_pickup';
      else if (last.burn) key = 'last_burn';
      else if (!last.cards.length) key = 'last_ready';
      else if (setup || (view.cap_end && view.pile_count === 0)) key = 'last_swap';
      label('recap', t(key, {name: names[last.seat], cards: last.cards.map(face).join(' ')}),
        16, 79, 18, '#cde9df');
    }

    label('stock', t('draw_stack'), 18, 118, 19, '#f9f0da', 109);
    label('pile', t('shed_pile'), 143, 118, 19, '#f9f0da', 111);
    label('burned', t('cleared_stack'), 268, 118, 19, '#f9f0da', 112);
    piece('stock_stack', 'pile', 77, 185, {count: view.stock_count});
    piece('used_stack', 'pile', 320, 185, {count: view.burned_count});
    if (selection) piece('pile_destination', 'available', 198, 185);
    if (view.pile_top) card(view.pile_top, 198, 185);
    else if (!selection) piece('empty_pile', 'empty', 198, 185);
    if (selection) target('play_pile', t('play_button'), 198, 185, selection);
    const pileLabel = !view.pile_count ? t('empty_short') :
      t('pile_size', {count: view.pile_count});
    label('pile_detail', pileLabel, 143, 229, 17, '#cde9df', 111);
    if (view.pile_top?.[0] === '2') label('reset_rank', t('any_rank'), 143, 245, 16, '#ffe098', 111);

    const own = seat ?? 0;
    [own, 1 - own].forEach((player, side) => {
      const x = side ? 211 : 16;
      const stacks = view.rows[player];
      const count = view.hand_counts[player] + stacks.reduce((sum, stack) => sum + stack.size, 0);
      label('row_' + player, seat === null ? names[player] :
        t(side ? 'opponent_row' : 'your_row'), x, 273, 20, '#f9f0da', 173);
      label('remaining_' + player, t('remaining', {count}), x, 298, 17, '#cde9df', 173);
      stacks.forEach((stack, index) => {
        const cx = x + 29 + index * 61;
        if (!stack.top) {
          piece('slot_' + player + '_' + index, 'empty', cx, 366);
          return;
        }
        const action = player !== seat ? undefined : setup ?
          options.find(option => option.swap?.hand === hand.indexOf(picked[0]) && option.swap?.up === index) :
          !hand.length ? plays.find(option => option.cards[0] === stack.top) : undefined;
        card(stack.top, cx, 366, {
          enabled: Boolean(action), action,
          covered: stack.size > 1 ? 'covered_' + player + '_' + index : undefined,
        });
      });
    });

    if (seat !== null) {
      label('hand', t('hand_count', {count: hand.length}), 16, 418, 20, '#f9f0da', 196);
      if (pageCount > 1) label('pages', t('pages', {page: page + 1, total: pageCount}),
        225, 420, 18, '#cde9df', 155);
      hand.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).forEach((value, index) => {
        card(value, 46 + index % 5 * 77, 482 + Math.floor(index / 5) * 75, {
          enabled: active && canSelect(value), selected: picked.includes(value),
        });
      });
    }

    if (ready) button('ready', t('ready_button'), ready);
    if (selection) button('play', t('shed_play', {count: picked.length}), selection);
    if (pickup) button('pickup', t(view.pile_count ? 'pickup_button' : 'shed_pass'), pickup);
    if (picked.length) button('clear', t('shed_reset'));
    if (page > 0) button('hand_prev', t('shed_previous'));
    if (page < pageCount - 1) button('hand_next', t('shed_next'));
    const move = active ? choices.get(tap) : null;
    return {scene, local_state: {key, picked, page}, ...(move ? {make_move: move} : {})};
  },
};
