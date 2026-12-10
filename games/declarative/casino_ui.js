const SUITS = {C: '♣', D: '♦', H: '♥', S: '♠'};
const face = card => rankOf(card) + SUITS[suitOf(card)];

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const tap = event?.type === 'tap' ? event.id : '';
    const v = state.view;
    const actor = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => (strings[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 13).join(''));
    const key = state.move_count + ':' + actor;
    const local = previous?.key === key ? {...previous} : {key, card: null, cards: [], builds: [], page: 0};
    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const choices = new Map();
    const label = (id, text, x, y, font_size = 16, color = '#fff4df') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, text, x, y) =>
      scene.pieces.push({id, type, text, board: 'main', position: {x, y}, actions: []});
    const button = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      if (move) choices.set(id, move);
    };
    const card = (id, text, type, x, y, name, enabled, selected) => {
      if (enabled || selected) piece('ring_' + id, selected ? 'selected' : 'available', '', x, y);
      piece('card_' + id, type, text, x, y);
      if (enabled) scene.targets.push({
        id, aria_label: name, board: 'main', position: {x, y}, color: '#00000000',
        hit_area: {x: -25, y: -31, width: 50, height: 62},
      });
    };
    const cardType = value => /[HD]$/.test(value) ? 'red' : 'plain';

    const maxPage = Math.max(0, Math.ceil(v.table.length / 14) - 1);
    if (tap === 'fish_previous') local.page = Math.max(0, local.page - 1);
    if (tap === 'fish_next') local.page = Math.min(maxPage, local.page + 1);
    const picked = /^fish_hand_(\w+)$/.exec(tap)?.[1];
    if (active && (tap === 'fish_clear' || v.hand.includes(picked))) {
      local.card = tap === 'fish_clear' || local.card === picked ? null : picked;
      local.cards = [];
      local.builds = [];
    }
    const played = active && local.card;
    const rank = played ? valueOf(played) : null;
    const canUse = item => {
      if (!played) return false;
      if (item.card == null) return rank > 0;
      return rank ? valueOf(item.card) > 0 : rankOf(item.card) === rankOf(played);
    };
    const toggle = (items, value) => items.includes(value) ? items.filter(item => item !== value) : [...items, value];
    const touched = v.table.find(item => tap === (item.card == null ? 'fish_build_' + item.build : 'fish_loose_' + item.card));
    if (touched && canUse(touched)) {
      if (touched.card == null) local.builds = toggle(local.builds, touched.build);
      else local.cards = toggle(local.cards, touched.card);
    }

    const status = over ? (v.winner >= 0 && v.winner != null ? t('wins', {name: names[v.winner]}) : t('draw')) :
      state.replay ? t('replay', {index: state.replay.index, total: state.replay.total}) :
      active ? t('your_move', {name: names[turn]}) :
      turn == null ? t('waiting_platform') : t('waiting_for', {names: names[turn]});
    label('status', status, 18, 13, 22, '#ffe0a0');

    const last = v.last_move;
    if (last) {
      label('last_move', t('played_' + last.action, {name: names[last.seat], card: face(last.card), count: last.count, value: last.value}), 18, over ? 383 : 104, 16);
    } else if (!over) {
      label('last_capture', v.last_capture == null ? t('last_capture_none') :
        t('last_capture', {name: names[v.last_capture]}), 18, 104, 16);
    }
    if (over && v.scores) {
      const score = v.scores;
      for (const [i, x] of [18, 219].entries()) {
        label('player_' + i, names[i], x, 67, 18);
        label('points_' + i, t('player_points', {points: score.points[i]}), x, 95, 25, '#ffe0a0');
      }
      const rows = [
        ['score_cards', score.cards], ['score_spades', score.spades],
        ['score_aces', score.aces], ['sweeps', score.sweeps],
      ];
      rows.forEach(([name, counts], i) =>
        label(name, t(name, {mine: counts[0], theirs: counts[1]}), 22, 155 + i * 34, 18));
      label('big_casino', t('big_casino', {name: names[score.big] ?? t('nobody')}), 22, 305);
      label('little_casino', t('little_casino', {name: names[score.little] ?? t('nobody')}), 22, 339);
      return {scene, local_state: local};
    }

    for (const [i, x] of [18, 219].entries()) {
      label('player_' + i, names[i], x, 51, 17, turn === i ? '#ffe0a0' : '#fff4df');
      label('pile_' + i, t('player_pile', {cards: v.captured_counts[i], sweeps: v.sweeps[i]}), x, 75, 13);
    }
    label('table', t('table_label'), 20, 145, 18);
    label('stock', t('stock', {count: v.stock_count}), 291, 147, 15);
    if (!v.table.length) label('empty', t('empty_table'), 20, 193);
    v.table.slice(local.page * 14, (local.page + 1) * 14).forEach((item, i) => {
      const x = 45 + i % 7 * 55;
      const y = 207 + Math.floor(i / 7) * 82;
      if (item.card != null) {
        const text = face(item.card);
        card('fish_loose_' + item.card, text, cardType(item.card), x, y, text,
          canUse(item), local.cards.includes(item.card));
      } else {
        const title = t(item.multiple ? 'build_label_multiple' : 'build_label', {name: names[item.last], value: item.value});
        const contents = item.cards.map(face);
        card('fish_build_' + item.build, item.value + (item.multiple ? '×' : ''), 'build', x, y,
          title + ': ' + contents.join(' '), canUse(item), local.builds.includes(item.build));
        label('build_' + item.build, contents.slice(0, 2).join(' ') + (contents.length > 2 ? ' +' + (contents.length - 2) : ''),
          x - 23, y + 30, 10);
      }
    });
    if (maxPage) {
      label('page', t('table_page', {page: local.page + 1, total: maxPage + 1}), 20, 327, 14);
      if (local.page > 0) button('fish_previous', t('table_previous'));
      if (local.page < maxPage) button('fish_next', t('table_next'));
    }

    if (v.hand.length) label('hand', t('hand_label'), 18, 362, 18);
    v.hand.forEach((value, i) => card('fish_hand_' + value, face(value), cardType(value), 62 + i * 83, 423,
      t('play_card', {card: face(value)}), active, value === played));
    if (!active) return {scene, local_state: local};

    let hint = 'choose_hand';
    let detail = null;
    if (played) {
      const hands = [[], []];
      hands[actor] = v.hand;
      const context = {phase: v.phase, to_move: actor, table: v.table, hands};
      const cards = local.cards.length ? {cards: local.cards} : {};
      const builds = local.builds.length ? {builds: local.builds} : {};
      const emit = (id, caption, move) => {
        const error = checkMove(context, actor, move);
        if (error === null) button(id, caption, move);
        return error;
      };
      const captureError = emit('fish_capture', t('capture_button'), {action: 'capture', card: played, ...cards, ...builds});
      if (!local.cards.length && !local.builds.length) {
        const trailError = emit('fish_trail', t('trail_button'), {action: 'trail', card: played});
        hint = trailError ? 'must_play_build' : 'choose_table';
      } else {
        hint = 'confirm_action';
      }
      if (local.builds.length <= 1) {
        const targetBuild = local.builds.length ? {build: local.builds[0]} : {};
        for (const value of new Set(v.hand.filter(c => c !== played).map(valueOf))) {
          if (value >= 2) emit('fish_make_' + value, t('build_value', {value}),
            {action: 'build', card: played, value, ...cards, ...targetBuild});
        }
      }
      if (hint === 'confirm_action' && !choices.size) {
        hint = 'adjust_selection';
        if (captureError) detail = t('server_' + captureError.replace(/[^a-z]+/g, '_'));
      }
      button('fish_clear', t('cancel_button'));
    }
    label('hint', t(hint), 18, 473, 17, '#ffe0a0');
    if (detail) label('detail', detail, 18, 498, 13);
    const move = choices.get(tap);
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  },
};
