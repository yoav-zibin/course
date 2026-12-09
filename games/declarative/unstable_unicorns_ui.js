const CARD_TYPES = [
  { max: 19, name: 'card_unicorn', word: 'hand_unicorn', icon: '✦', color: 'lilac' },
  { max: 27, name: 'card_draw_two', word: 'card_draw_two', icon: '+2', color: 'blue' },
  { max: 33, name: 'card_steal', word: 'hand_steal', icon: '⇄', color: 'peach' },
  { max: 39, name: 'card_destroy', word: 'hand_destroy', icon: '×', color: 'rose' },
];

const PAGE_SIZE = 8;

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const words = { ...WORDS, ...state.strings };
    const t = (id, args = {}) => words[id].replace(/\{(\w+)\}/g, (_, key) => args[key] ?? '');
    const short = (name, limit) => {
      const chars = Array.from(name);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : name;
    };

    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const over = state.status === 'over' || view.over;
    const active = !over && !state.replay && seat != null && seat === turn;
    const options = active ? view.options : [];
    const hand = view.hand;
    const players = new Map(state.players.map(player => [player.player_index, player.name]));
    const name = index => short(players.get(index) ?? '', 15);
    const canDraw = options.some(move => move.draw);
    const canPass = options.some(move => move.pass);
    const playable = new Set(options.filter(move => move.card !== undefined).map(move => move.card));
    const lastPage = Math.max(0, Math.ceil(hand.length / PAGE_SIZE) - 1);

    const key = [state.move_count, state.my_player_index, seat, !!state.replay].join(':');
    let { page, card } = previous?.key === key ? previous : { page: 0, card: null };
    if (!playable.has(card)) card = null;
    const tap = event?.type === 'tap' ? event.id : '';
    if ((tap === 'earlier' && page > 0) || (tap === 'later' && page < lastPage)) {
      page += tap === 'earlier' ? -1 : 1;
      card = null;
    }
    const shown = hand.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    const selected = shown.find(id => tap === 'hand_' + id && playable.has(id));
    if (selected !== undefined) card = card === selected ? null : selected;
    const choices = card === null ? [] : options.filter(move => move.card === card);
    const descriptor = card === null ? null : CARD_TYPES.find(type => card <= type.max);

    const scene = { pieces: [], labels: [], controls: [], targets: [] };
    const commands = new Map();
    const light = '#f9efff';
    const soft = '#ded2eb';
    const gold = '#ffdd9e';
    const label = (id, text, x, y, size, width, color = light) => {
      const font_size = Math.min(size, width / Math.max(1, Array.from(text).length * 0.60));
      scene.labels.push({ id, text, x, y, font_size, color });
    };
    const piece = (id, type, x, y, text) => {
      scene.pieces.push({ id, type, board: 'main', position: { x, y }, text, actions: [] });
    };
    const button = (id, label, move) => {
      scene.controls.push({ id, label, kind: 'button' });
      if (move) commands.set(id, move);
    };

    const winners = view.winners ?? [];
    let status;
    if (over) {
      status = !view.over ? t('over') : winners.length === 1 ? t('wins', { name: name(winners[0]) }) : t('tie');
    } else if (active) {
      status = t('seat_turn', { name: name(turn) });
    } else {
      status = turn == null ? t('waiting_platform') : t('collect_wait', { name: name(turn) });
    }
    label('status', status, 14, 9, 22, 362, gold);

    const last = view.last;
    let detail;
    if (over) {
      if (view.over) detail = last?.kind === 'empty' || view.phase === 'draw' ? t('finish_empty') : t('finish_five');
    } else if (state.replay) {
      detail = t('read_only');
    } else if (canDraw) {
      detail = t(view.deckCount ? 'prompt_draw' : 'prompt_finish');
    } else if (descriptor) {
      detail = choices[0].target !== undefined ? t('prompt_target', { card: t(descriptor.name) }) :
        descriptor.word === 'card_draw_two' ? t('draw_amount', { count: Math.min(2, view.deckCount) }) : t('prompt_add');
    } else if (canPass) {
      detail = t(playable.size ? 'prompt_play' : 'prompt_pass');
    } else {
      detail = t(view.phase === 'draw' ? 'phase_draw' : 'phase_action');
    }
    if (detail) label('phase', detail, 14, 39, 16, 362, soft);
    if (last && last.kind !== 'empty') {
      const text = t('last_' + last.kind, { name: short(name(last.seat), 10), target: short(name(last.target), 10), count: last.count });
      label('last', text, 14, 63, 15, 362);
    }

    view.stables.forEach((stable, index) => {
      const x = 99 + index % 2 * 192;
      const y = 112 + Math.floor(index / 2) * 63;
      piece('stable_' + index, index === turn || winners.includes(index) ? 'current_stable' : 'stable', x, y + 8);
      label('player_' + index, name(index), x - 78, y - 17, 15, 117);
      label('score_' + index, t('stable_score', { count: stable.length }), x + 43, y - 17, 15, 34, gold);
      for (let slot = 0; slot < 5; slot++) {
        const type = stable[slot] === 40 ? 'baby' : slot < stable.length ? 'unicorn' : 'empty_unicorn';
        const icon = type === 'baby' ? '♥' : type === 'unicorn' ? '✦' : '·';
        piece('unicorn_' + index + '_' + slot, type, x - 65 + slot * 27, y + 15, icon);
      }
    });

    const stockY = view.stables.length > 2 ? 217 : 154;
    label('deck', t('deck_label', { count: view.deckCount }), 14, stockY, 14, 170, soft);
    label('discard', t('discard_label', { count: view.discard.length }), 205, stockY, 14, 171, soft);
    if (state.my_player_index != null) {
      label('hand', t('hand_label'), 14, stockY + 26, 17, 170, gold);
      if (lastPage > 0) label('page', t('hand_page', { page: page + 1, total: lastPage + 1 }), 205, stockY + 27, 14, 171, soft);
      if (!hand.length) label('empty_hand', t('no_cards'), 14, stockY + 64, 16, 362, soft);
    }
    shown.forEach((id, index) => {
      const type = CARD_TYPES.find(type => id <= type.max);
      const x = 51 + index % 4 * 96;
      const y = stockY + 73 + Math.floor(index / 4) * 56;
      if (playable.has(id)) piece('legal_' + id, id === card ? 'selected' : 'legal', x, y);
      piece('card_' + id, type.color, x, y);
      piece('icon_' + id, 'card_icon', x, y - 9, type.icon);
      label('caption_' + id, t(type.word), x - 38, y + 1, 13, 78, '#241a34');
      if (playable.has(id)) {
        scene.targets.push({
          id: 'hand_' + id, board: 'main', position: { x, y }, color: '#00000000',
          aria_label: t(type.name), hit_area: { x: -43, y: -25, width: 86, height: 50 },
        });
      }
    });

    if (canDraw) button('draw', t(view.deckCount ? 'draw_button' : 'finish_button'), { draw: true });
    for (const choice of choices) {
      if (choice.target === undefined) {
        button('play', t('collect_play', { card: t(descriptor.name) }), choice);
      } else {
        const action = descriptor.word === 'hand_steal' ? 'steal_from' : 'destroy_at';
        button('target_' + choice.target, t(action, { name: name(choice.target) }), choice);
      }
    }
    if (canPass && card === null) button('pass', t('pass_button'), { pass: true });
    if (page > 0) button('earlier', t('collect_previous'));
    if (page < lastPage) button('later', t('collect_more'));

    const move = commands.get(tap);
    return { scene, local_state: { key, page, card }, ...(move ? { make_move: move } : {}) };
  },
};
