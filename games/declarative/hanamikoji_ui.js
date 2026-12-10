const ITEMS = ['♫', '♬', '✦', '☂', '◈', '❧', '❀'];
const ACTIONS = ['secret', 'tradeoff', 'gift', 'competition'];
const SEAT_COLORS = ['#ffc7ab', '#afe9ec'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed ?? message;
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const v = state.view;
    if (!v) return {scene};

    const turn = state.turn_of_player_indices?.[0];
    const actor = state.acting_for_player_index;
    const viewer = actor ?? state.my_player_index;
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const tap = message.event?.type === 'tap' ? message.event.id : '';
    const names = state.players.map((p, seat) => {
      const name = Array.from(p.name ?? '').slice(0, 14).join('');
      return (seat === 0 ? '● ' : '◆ ') + name;
    });
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const key = [state.move_count, actor, v.round, v.phase].join(':');
    const local = active && previous?.key === key
      ? {...previous}
      : {key, mode: null, picked: [], page: 0};
    const moves = new Map();
    const label = (id, text, x, y, font_size = 21, color = '#fff2dd') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    const button = (id, label, move, disabled = false) => {
      scene.controls.push({id, kind: 'button', label, disabled});
      if (move && !disabled) moves.set(id, move);
    };
    const card = (id, value, x, y, selected = false, enabled = false, move = null) => {
      if (selected || enabled) piece('edge_' + id, selected ? 'selected' : 'available', x, y);
      piece('card_' + id, 'portrait_' + value, x, y, ITEMS[value]);
      if (enabled) {
        scene.targets.push({id, board: 'main', position: {x, y}, color: '#00000000',
          aria_label: t('type_' + value), hit_area: {x: -32, y: -40, width: 64, height: 80}});
      }
      if (move) moves.set(id, move);
    };

    const hand = v.my_hand;
    if (active && v.phase === 'act') {
      const actionIndex = ACTIONS.findIndex(action => tap === 'tactical_mode_' + action);
      if (actionIndex >= 0 && !v.used[actor][actionIndex]) {
        local.mode = ACTIONS[actionIndex];
        local.picked = [];
      }
      if (tap === 'cancel') {
        local.mode = null;
        local.picked = [];
      }
      const hit = /^tactical_hand_(\d+)$/.exec(tap);
      if (hit && local.mode && hand[+hit[1]] != null) {
        const index = +hit[1];
        if (local.picked.includes(index)) local.picked = local.picked.filter(i => i !== index);
        else if (local.picked.length < ACTIONS.indexOf(local.mode) + 1) {
          local.picked = [...local.picked, index];
        }
      }
    }

    const scoreKey = over
      ? (v.winner >= 0 && v.winner != null ? 'wins' : v.winner === -1 ? 'drawn' : 'over')
      : active ? (v.pending ? 'your_choice' : 'your_move') : 'waiting_for';
    label('status', t(scoreKey, {name: names[over ? v.winner : turn], names: names[turn]}),
      16, 11, 25, '#ffe0a3');
    label('round', t('round_info', {number: v.round, total: v.rounds_total}), 16, 49);
    label('deck', t('deck_count', {count: v.deck_count}), 16, 78, 18);
    for (let seat = 0; seat < 2; seat++) {
      const x = 16 + seat * 224;
      label('seat_' + seat, names[seat] + (turn === seat && !over ? ' ▸' : ''), x, 112, 19, SEAT_COLORS[seat]);
      label('score_' + seat, t('seat_score', {geishas: v.geishas[seat], charm: v.charm[seat]}), x, 138, 18);
    }

    const counts = over && v.last_round?.round === v.round
      ? v.last_round.counts
      : v.areas.map(area => ITEMS.map((_, i) => area.filter(value => value === i).length));
    ITEMS.forEach((symbol, i) => {
      const x = 40 + i * 65;
      piece('geisha_' + i, 'geisha_' + i, x, 204, symbol);
      label('charm_' + i, '★' + v.values[i], x - 15, 230, 18);
      const favor = v.favor[i];
      const marker = favor === 0 ? '●' : favor === 1 ? '◆' : '–';
      label('favor_' + i, marker, x - 8, 254, 21, SEAT_COLORS[favor] ?? '#e5ccdc');
      label('gifts_' + i, counts[0][i] + ' – ' + counts[1][i], x - 21, 281, 21);
    });
    label('table_key', t('table_key'), 16, 315, 19, '#f0d8e6');
    if (v.last_round) {
      label('last_round', t('round_scored', {round: v.last_round.round}), 16, 349, 20, '#ffe0a3');
      if (!over) {
        label('last_score', t('score_line', {
          gmine: v.last_round.geishas[0], gtheirs: v.last_round.geishas[1],
          cmine: v.last_round.charm[0], ctheirs: v.last_round.charm[1],
        }), 16, 376, 18);
      }
    }
    if (over) return {scene, local_state: local};

    if (v.pending) {
      const offer = v.pending;
      label('offer', t(active
        ? (offer.kind === 'gift' ? 'choose_one' : 'choose_pair')
        : 'offer_by', {name: names[offer.offerer]}), 16, 409, 22);
      if (offer.kind === 'gift') {
        offer.cards.forEach((value, i) => card('choose_' + value + '_' + i, value,
          105 + i * 130, 493, false, active, active ? {action: 'choose', card: value} : null));
      } else {
        offer.pairs.forEach((pair, i) => {
          const x = 52 + i * 238;
          label('offer_pair_' + i, i === 0 ? 'A' : 'B', x, 455, 21);
          pair.forEach((value, j) => card('pair_' + i + '_' + j, value, x + 40 + j * 67, 526));
          if (active) button('choose_' + i, (i === 0 ? 'A · ' : 'B · ') + t('pair_option', {
            first: t('type_' + pair[0]), second: t('type_' + pair[1]),
          }), {action: 'choose', pair: i});
        });
      }
    } else if (hand.length) {
      const action = local.mode;
      const limit = ACTIONS.indexOf(action) + 1;
      label('hand', t(action ? 'act_' + action : 'your_hand'), 16, 408, 24);
      if (action) {
        label('pick', t(action === 'competition' ? 'pick_pairs' : 'pick_cards', {
          count: limit,
        }), 16, 439, 20);
        label('selected_count', t('selected_line', {count: local.picked.length}), 16, 466, 18);
      } else if (active) {
        label('pick_action', t('pick_action'), 16, 439, 20);
      }
      hand.forEach((value, i) => {
        const x = 65 + (i % 4) * 112;
        const y = 535 + Math.floor(i / 4) * 108;
        const order = local.picked.indexOf(i);
        card('tactical_hand_' + i, value, x, y, order >= 0,
          active && Boolean(action) && (order >= 0 || local.picked.length < limit));
        if (order >= 0 && action === 'competition') {
          label('pair_membership_' + i, order < 2 ? 'A' : 'B', x - 8, y + 37, 22, '#ffe0a3');
        }
      });
      if (active && action) {
        const cards = local.picked.map(i => hand[i]);
        const move = action === 'competition' ? {action, pairs: [cards.slice(0, 2), cards.slice(2)]}
          : action === 'secret' ? {action, card: cards[0]} : {action, cards};
        button('tactical_submit', t('confirm_button'), move, cards.length !== limit);
        button('cancel', t('cancel_button'));
      } else if (active) {
        ACTIONS.forEach((item, i) => {
          if (!v.used[actor][i]) button('tactical_mode_' + item, t('act_' + item) + ' · ' + (i + 1));
        });
      }
    }

    if (viewer != null && v.my_secret != null) {
      label('secret', t('my_secret', {type: t('type_' + v.my_secret)}), 16, 706, 18);
    }
    if (viewer != null && v.discard_counts[viewer]) {
      label('discards', t('my_discards', {count: v.discard_counts[viewer]}), 16, 732, 18);
    }
    if (viewer != null && v.secret_played[1 - viewer]) {
      label('opponent_secret', t('opp_secret'), 16, 758, 18);
    }
    const move = active ? moves.get(tap) : null;
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  },
};
