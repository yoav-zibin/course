const TYPES = ['junk', 'ribbon', 'animal', 'bright'];
const MARKS = ['·', '▰', '◆', '●'];
const month = card => Math.floor(card / 4);

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const { view, players, status } = state;
    const actor = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const over = status === 'over' || view.over;
    const active = !over && status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const moves = active ? view.options : [];
    const plays = new Map(moves.filter(move => move.card != null).map(move => [move.card, move]));
    const canStop = moves.some(move => move.stop);
    const canContinue = moves.some(move => move.koi);
    const strings = { ...WORDS, ...state.strings };
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const names = players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const months = strings.months.split('|');
    const tap = event?.type === 'tap' ? event.id : '';
    const pageSize = 12;
    const lastPage = Math.max(0, Math.ceil(view.field.length / pageSize) - 1);
    const key = state.move_count + ':' + actor;
    let page = previous?.key === key ? previous.page : 0;
    if (tap === 'table_previous') page--;
    if (tap === 'table_next') page++;
    page = Math.max(0, Math.min(lastPage, page));

    const scene = { pieces: [], labels: [], controls: [], targets: [] };
    const actions = new Map();
    const label = (id, text, x, y, font_size = 16, color = '#f6eddf') =>
      scene.labels.push({ id, text, x, y, font_size, color });
    const piece = (id, type, x, y, text, aria_label) =>
      scene.pieces.push({ id, type, text, aria_label, board: 'main', position: { x, y }, actions: [] });
    const card = (id, value, x, y, matchCount, move) => {
      const kind = CARD_KINDS[value];
      const description = t('card_name', { month: months[month(value)], kind: t('kind_' + TYPES[kind]) });
      const aria = move ? t(matchCount ? 'capture_card' : 'leave_card', { card: description, count: matchCount }) : description;
      if (matchCount || move) piece('edge_' + id, matchCount ? 'match' : 'available', x, y);
      piece('card_' + id, TYPES[kind], x, y, (month(value) + 1) + ' ' + MARKS[kind], description);
      if (move) {
        scene.targets.push({
          id, board: 'main', position: { x, y }, aria_label: aria, color: '#00000000',
          hit_area: { x: -29, y: -28, width: 58, height: 56 },
        });
        actions.set(id, move);
      }
    };
    const button = (id, label, move) => {
      scene.controls.push({ id, label, kind: 'button' });
      if (move) actions.set(id, move);
    };

    if (over) {
      label('status', view.winner == null ? t('draw') : t('wins', { name: names[view.winner] }), 14, 12, 26, '#ffe1a0');
    } else {
      label('status', active ? t('your_move') : t('waiting_for', { name: names[turn] ?? '—' }), 14, 12, 23, '#ffe1a0');
      if (active) {
        const prompt = canStop ? (canContinue ? 'yaku_choice' : 'last_hand_choice') : 'play_prompt';
        label('prompt', t(prompt), 14, 44, 15);
      }
    }

    for (const [i, pile] of view.piles.entries()) {
      const x = 14 + i * 198;
      label('seat_' + i, names[i], x, 76, 17, !over && i === turn ? '#ffe1a0' : '#f6eddf');
      label('score_' + i, t(over ? 'final_points' : 'pile_points', { count: pile.length, pts: over ? view.scores[i] : view.points[i] }), x, 101, 15);
      if (view.kois[i]) label('koi_' + i, t('koi_word'), x, 124, 15, '#ffe1a0');
    }

    if (view.last_play) {
      const last = view.last_play;
      const who = names[last.seat];
      label('last_play', t('played_card', {
        name: who, card: months[month(last.card)], count: last.captured,
      }), 14, 151, 15);
      if (last.draw != null) label('last_draw', t('drew_card', { card: months[month(last.draw)] }), 14, 173, 15);
    }

    if (over) {
      if (view.winner != null) {
        const base = view.points[view.winner];
        const final = view.scores[view.winner];
        if (base && final > base) label('result_multiplier', t('result_multiplier', { base, multiplier: final / base, final }), 14, 213, 19);
      }
    } else {
      label('floor', t('floor_label'), 14, 207, 17);
      if (lastPage) label('page', (page + 1) + ' / ' + (lastPage + 1), 171, 207, 16);
      label('stock', t('stock', { count: view.deck_count }), 260, 207, 16);

      const matchingMonths = new Set([...plays.keys()].map(month));
      const fieldCounts = new Map();
      for (const value of view.field) {
        const m = month(value);
        fieldCounts.set(m, (fieldCounts.get(m) ?? 0) + 1);
      }
      view.field.slice(page * pageSize, (page + 1) * pageSize).forEach((value, i) => {
        card('table_' + value, value, 42 + (i % 6) * 62, 261 + Math.floor(i / 6) * 58, matchingMonths.has(month(value)));
      });
      if (view.your_hand.length) {
        label('hand', t('hand_label'), 14, 357, 17);
        view.your_hand.forEach((value, i) => {
          const move = plays.get(value);
          card('hand_' + value, value, 51 + (i % 4) * 98, 410 + Math.floor(i / 4) * 63,
            move ? (fieldCounts.get(month(value)) ?? 0) : 0, move);
        });
      }
      if (canStop) {
        const base = view.points[actor];
        const pts = base * (base >= 7 ? 2 : 1) * (view.kois[1 - actor] ? 2 : 1);
        button('stop', t('bank_points', { pts }), { stop: true });
      }
      if (canContinue) button('koi', t('koi_word'), { koi: true });
      if (page > 0) button('table_previous', t('previous_table'));
      if (page < lastPage) button('table_next', t('next_table'));
    }
    const move = actions.get(tap);
    return { scene, local_state: { key, page }, ...(move ? { make_move: move } : {}) };
  },
};
