const TREASURE_ICONS = ["👑", "🏆", "💍", "🔑", "♫", "🪞", "💎", "⚔", "🔔", "📖", "♪", "✦"];
const PAWN_COLORS = ["#f5bd7c", "#92cbe2", "#d8c2ff", "#ffafa5"];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const { view } = state;
    const t = (key, args = {}) => (state.strings?.[key] ?? WORDS[key])
      .replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 13).join(''));
    const seat = view.seat;
    const over = state.status === 'over' || view.over;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === seat;
    const options = active ? view.options : [];
    const guesses = new Map(options.filter(move => !move.go).map(move => [move.announce, move]));
    const roll = options.find(move => move.go);
    const known = new Map(view.seen);
    const items = t('item_names').split('|');
    const scene = { labels: [], pieces: [], controls: [], paths: [] };
    const label = (id, text, x, y, font_size, color = '#fff6dd') =>
      scene.labels.push({ id, text, x, y, font_size, color });
    const piece = (id, type, x, y, props = {}) =>
      scene.pieces.push({ id, type, board: 'main', position: { x, y }, actions: [], ...props });
    const coords = space => {
      const row = Math.floor(space / 6);
      const column = space % 6;
      return [55 + (row % 2 ? 5 - column : column) * 90, 205 + row * 82];
    };

    const winner = view.winner ?? state.outcome?.winner_indices?.[0];
    const turnName = { name: names[seat] };
    const status = over
      ? winner != null ? t('wins', { name: names[winner] }) : t(view.draw ? 'turn_limit' : 'draw')
      : t(active ? 'active_turn' : 'waiting_for', turnName);
    label('status', status, 24, 17, 30);
    piece('treasure_to_find', 'treasure', 45, 73, { text: TREASURE_ICONS[view.target] });
    label('request', t('target_label', { thing: items[view.target] }), 76, 59, 24, '#f9da96');
    if (active) {
      label('prompt', t(guesses.size ? 'choose_tree' : 'roll_forward'), 24, 94, 21);
    }

    const last = view.last;
    const correctTree = last?.kind === 'correct' ? last.space : null;
    if (last) {
      const args = { name: names[last.seat], roll: last.roll, n: last.space };
      label('last_move', t('last_' + last.kind, args), 24, 123, 19, '#d3e9df');
      if (last.kind === 'peek' && last.seat === view.your_seat && known.has(last.space)) {
        label('private_clue', t('saw_label', { n: last.space, thing: items[known.get(last.space)] }),
          24, 150, 19, '#f9da96');
      }
    }

    scene.paths.push({
      id: 'trail',
      points: Array.from({ length: 26 }, (_, space) => {
        const [x, y] = coords(space);
        return { x, y };
      }),
      width: 6,
      color: '#a6b698',
    });
    for (let space = 0; space <= 25; space++) {
      const [x, y] = coords(space);
      const tree = space > 0 && space % 2 === 0;
      const clue = space === correctTree ? view.target : known.get(space);
      const type = guesses.has(space) ? 'guess_tree' : space === correctTree ? 'winning_tree'
        : tree ? 'tree' : space === 0 || space === 25 ? 'landmark' : 'waypoint';
      const ariaLabel = t(space === 0 ? 'village' : space === 25 ? 'castle' : tree
        ? guesses.has(space) ? 'announce_label' : 'tree_number' : 'space_number', { n: space });
      piece('step_' + space, type, x, y, {
        text: String(space),
        aria_label: clue === undefined ? ariaLabel : ariaLabel + ' · ' + items[clue],
        ...(guesses.has(space) ? { actions: ['tap'] } : {}),
      });
      if (clue !== undefined) {
        piece('find_' + space, 'treasure', x + 24, y - 17, { text: TREASURE_ICONS[clue] });
      }
    }
    label('start', t('village'), 22, 171, 17);
    label('destination', t('castle'), 194, 525, 17);

    view.pos.forEach((space, i) => {
      const [x, y] = coords(space);
      const row = 591 + Math.floor(i / 2) * 32;
      const column = 42 + (i % 2) * 262;
      piece('pawn_' + i, 'pawn_' + i, x - 30 + i * 20, y + 32, {
        text: String(i + 1), selected: !over && seat === i,
        aria_label: t('pos_label', { name: names[i], n: space }),
      });
      piece('legend_' + i, 'pawn_' + i, column, row + 11, { text: String(i + 1) });
      label('player_' + i, names[i], column + 18, row, 20, PAWN_COLORS[i]);
    });

    if (roll) {
      scene.controls.push({ id: 'roll', kind: 'button', label: t(guesses.size ? 'pass_turn' : 'go_word') });
    }
    const id = message.event?.type === 'tap' ? message.event.id : '';
    const tree = /^step_(\d+)$/.exec(id);
    const move = id === 'roll' ? roll : tree ? guesses.get(Number(tree[1])) : undefined;
    return { scene, ...(move ? { make_move: move } : {}) };
  },
};
