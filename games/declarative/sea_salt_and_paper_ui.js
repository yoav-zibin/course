const ICONS = {crab:'♋',boat:'◭',fish:'◃',swimmer:'♒',shark:'◤',mermaid:'♧',
  shell:'◔',octopus:'✺',penguin:'◆',sailor:'⚑',lighthouse:'♜',shoal:'◂',colony:'❖',captain:'✧'};
const PAGE_SIZE = 16;

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const turn = state.turn_of_player_indices?.[0];
    const actor = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const tap = event?.type === 'tap' ? event.id : '';
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => (strings[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(p => Array.from(p.name).slice(0, 18).join(''));
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const moves = new Map();
    const key = state.move_count + ':' + actor;
    const local = previous?.key === key ? {...previous} : {key, picked: [], page: 0, review: null};
    const label = (id, text, x, y, width = 452, size = 22, color = '#fff2dd') => {
      const length = Array.from(text).length;
      const factor = /[\u2e80-\u9fff]/u.test(text) ? 1 : 0.61;
      const font_size = Math.min(size, Math.floor(width / Math.max(1, length * factor)));
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const piece = (id, type, x, y, text) => {
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    };
    const button = (id, text, move) => {
      scene.controls.push({id, kind: 'button', label: text});
      if (move) moves.set(id, move);
    };
    const tile = (id, value, x, y, target = null, selected = false, fallback = '—') => {
      const [kind, color] = BOARD.cards[value] ?? [];
      const title = kind ? t('card_' + kind) : fallback;
      const aria = kind ? title + ' · ' + t('color_' + color) : title;
      if (selected || target) piece('edge_' + id, selected ? 'selected' : 'available', x, y);
      piece('card_' + id, color ?? 'parchment', x, y);
      if (kind) label('icon_' + id, ICONS[kind], x - 11, y - 26, 30, 22, '#182730');
      label('caption_' + id, title, x - 49, y + (kind ? 5 : -9), 97, 15, '#182730');
      if (!target) return;
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label: aria,
        color: '#00000000', hit_area: {x: -56, y: -33, width: 112, height: 66}});
      if (target !== true) moves.set(id, target);
    };

    const options = active ? v.board_options : [];
    const pairs = options.filter(move => move.action === 'pair');
    const choosing = v.phase === 'keep' && active;
    const hand = choosing ? v.drawn : v.hand;
    const reviewGroups = [
      {id:'played', title:t('played_label'), cards:v.played},
      ...(v.last_chance ? [{id:'caller', title:t('revealed_hand', {name:names[v.lc_caller]}),
        cards:v.last_chance.hand}] : []),
      ...(v.last_round?.revealed ? [{id:'round', title:t('round_cards'), cards:v.last_round.revealed}] : []),
    ];
    const resolving = active && ['crab', 'steal'].includes(v.phase);
    const review = !choosing && !resolving && reviewGroups.find(group => group.id === local.review);
    const hit = /^tactical_hand_(\d+)$/.exec(tap);
    if (active && !review && hit) {
      const index = Number(hit[1]);
      const first = local.picked[0];
      if (choosing && hand[index]) local.picked = first === index ? [] : [index];
      else if (pairs.some(move => move.cards.includes(hand[index]))) {
        if (first === index) local.picked = [];
        else if (pairs.some(move => move.cards.includes(hand[index]) && move.cards.includes(hand[first]))) {
          local.picked = [first, index];
        } else local.picked = [index];
      }
    }

    const status = state.status === 'over'
      ? (v.winner >= 0 && v.winner != null ? t('wins', {name:names[v.winner]}) : t('draw_game'))
      : state.replay ? t('replay', state.replay)
      : active ? t('your_turn') : t('waiting_for', {names:names[turn]});
    label('status', status, 14, 9, 452, 30, '#ffe3a8');
    label('round', t('round_target', {round:v.round, target:v.target}), 14, 47);
    v.scores.forEach((score, seat) => {
      label('score_' + seat, names[seat] + ' · ' + score, 14 + 234 * seat, 76, 216, 23,
        seat === turn ? '#ffe3a8' : '#fff2dd');
      label('count_' + seat, t('hand_count', {count:v.hand_counts[seat]}), 14 + 234 * seat, 103, 216, 18);
    });

    let hint = '';
    if (active && v.phase === 'draw') hint = t('draw_hint');
    if (choosing) hint = t(local.picked.length ? 'discard_hint' : 'keep_hint');
    if (resolving) hint = t('your_move_' + v.phase);
    if (active && v.phase === 'play') {
      hint = t(v.deck_count === 0 ? 'deck_empty_hint' : v.final ? 'final_turn_note'
        : options.some(move => move.action === 'stop') ? 'can_call_hint' : pairs.length ? 'pair_hint' : 'end_hint');
    }
    if (v.last_chance) {
      label('caller', t('chance_target', {name:names[v.lc_caller], points:v.last_chance.points}), 14, 130, 452, 20);
    } else if (v.my_points != null && state.status !== 'over') {
      label('points', t('my_points', {points:v.my_points}), 14, 130, 452, 20);
    }
    if (hint) label('hint', hint, 14, 160, 452, 22, '#ffe3a8');

    v.piles.forEach((pile, i) => {
      const x = 192 + 120 * i;
      const move = options.find(m => m.action === 'take' && m.pile === i)
        ?? options.find(m => m.action === 'keep' && m.pile === i && m.index === local.picked[0]);
      label('pile_' + i, t('pile_short', {number:i+1, count:pile.count}), x - 51, 197, 104, 16);
      tile('take_' + i, pile.top, x, 244, move, false, t('empty'));
    });
    label('stock', t('deck_info', {count:v.deck_count}), 18, 197, 108, 16);
    tile('draw', null, 72, 244, options.find(move => move.action === 'draw'), false,
      t(v.deck_count === 0 ? 'empty' : v.deck_count === 1 ? 'draw_one' : 'draw_button'));

    if (v.last_round) {
      const r = v.last_round;
      const reason = r.reason === 'lastchance' ? (r.points[r.caller] >= r.points[1-r.caller] ? 'chance_won' : 'chance_lost') : r.reason;
      label('last_round', t('round_' + reason, {name:names[r.caller]}), 14, 286, 452, 20);
      label('gains', names.map((name, i) => name + ' +' + r.gains[i]).join('  ·  '), 14, 311, 452, 20);
    }

    if (!choosing && !resolving) {
      for (const group of reviewGroups) {
        if (group.cards.flat().length === 0) continue;
        button('review_' + group.id, review?.id === group.id ? t('hand_label') : group.title);
        if (tap === 'review_' + group.id) {
          return gameUI.reduce(state, {...local, review:review ? null : group.id, page:0, picked:[]});
        }
      }
    }

    const heading = review ? review.title : resolving ? t('your_move_' + v.phase)
      : choosing ? t('drawn_label') : t('hand_label');
    const items = review
      ? (review.id === 'caller' ? review.cards.map(card => ({card})) :
        review.cards.flatMap((cards, seat) => cards.map(card => ({card, owner:names[seat]}))))
      : resolving ? options : hand.map(card => ({card}));
    const maxPage = Math.max(0, Math.ceil(items.length / PAGE_SIZE) - 1);
    if (tap === 'tactical_previous') local.page = Math.max(0, local.page - 1);
    if (tap === 'tactical_next') local.page = Math.min(maxPage, local.page + 1);
    local.page = Math.min(maxPage, local.page);
    if (local.page) button('tactical_previous', t('prev_cards'));
    if (local.page < maxPage) button('tactical_next', t('next_cards'));
    if (items.length) label('hand', heading + (maxPage ? ' · ' + (local.page + 1) + '/' + (maxPage + 1) : ''), 14, 340, 300);
    if (v.last_chance && v.my_points != null) {
      label('final_points', t('my_points', {points:v.my_points}), 319, 343, 147, 17);
    }

    const from = local.page * PAGE_SIZE;
    items.slice(from, from + PAGE_SIZE).forEach((item, i) => {
      const x = 60 + i % 4 * 120;
      const y = 399 + Math.floor(i / 4) * 75;
      const index = from + i;
      if (review) {
        tile('review_card_' + index, item.card, x, y - 7);
        if (item.owner) label('owner_' + index, item.owner, x - 50, y + 21, 100, 13);
      } else if (v.phase === 'crab' && resolving) {
        tile('crab_' + item.pile + '_' + item.card, item.card, x, y - 7, item);
        label('origin_' + index, t('pile_no', {number:item.pile + 1}), x - 49, y + 21, 97, 13);
      } else if (v.phase === 'steal' && resolving) {
        tile('steal_' + item.index, null, x, y, item, false, '◇ ' + (item.index + 1));
      } else {
        const selectable = choosing || pairs.some(move => move.cards.includes(item.card) &&
          (local.picked.length !== 1 || move.cards.includes(hand[local.picked[0]])));
        tile('tactical_hand_' + index, item.card, x, y, selectable, local.picked.includes(index));
      }
    });

    const selected = local.picked.map(i => hand[i]);
    const pair = !review && selected.length === 2 && pairs.find(move => move.cards.every(card => selected.includes(card)));
    if (pair) {
      const kind = BOARD.cards[selected[0]][0];
      const effect = ['swimmer', 'shark'].includes(kind) ? 'steal' : kind;
      const available = effect === 'steal' ? v.last_chance == null && v.hand_counts[1 - actor] > 0
        : effect === 'crab' ? v.piles.some(pile => pile.count > 0) : v.deck_count > 0;
      button('tactical_submit', t(available ? 'pair_' + effect : 'play_pair_button'), pair);
    }
    const actions = {end:v.deck_count === 0 ? 'close_empty' : v.final ? 'finish_final' : 'end_button',
      stop:'stop_button', lastchance:'last_chance_button'};
    options.forEach(move => {
      if (actions[move.action]) button(move.action, t(actions[move.action]), move);
    });
    return {scene, local_state:local, ...(active && moves.has(tap) ? {make_move:moves.get(tap)} : {})};
  },
};
