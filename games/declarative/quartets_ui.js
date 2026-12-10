const rankName = rank => ({11: 'J', 12: 'Q', 13: 'K', 14: 'A'}[rank] ?? String(rank));

function shortName(name, limit = 15) {
  const letters = Array.from(name);
  return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : name;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const t = (key, args = {}) => ((state.strings ?? {})[key] ?? SOURCE[key] ?? key).replace(/\{(\w+)\}/g, (_, field) => args[field] ?? '');
    const name = seat => state.players[seat]?.name || t('seat', {n: seat + 1});
    const viewer = state.acting_for_player_index ?? state.my_player_index;
    const over = view.over || state.status === 'over';
    const active = !over && !state.replay && state.status === 'ongoing' && state.acting_for_player_index === view.cur;
    const options = active ? view.legal.map(entry => entry.move) : [];
    const ranks = new Set(options.map(move => move.rank));
    const key = `${state.move_count}:${viewer}`;
    let selected = active && previous?.key === key && ranks.has(previous.selected) ? previous.selected : null;
    const tap = event?.type === 'tap' ? event.id : '';
    const choice = /^rank_(\d+)$/.exec(tap);
    if (choice && ranks.has(Number(choice[1]))) {
      const rank = Number(choice[1]);
      selected = selected === rank ? null : rank;
    }
    const asks = options.filter(move => move.rank === selected);
    const move = asks.find(option => tap === `ask_${option.seat}`);

    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#f8fafc') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const textLines = (id, text, y, size, color) => {
      const lines = [];
      let line = '';
      for (const word of text.match(/[⺀-鿿＀-￯]|[^\s⺀-鿿＀-￯]+|\s+/g) ?? []) {
        const next = line + word;
        const width = Array.from(next).reduce((sum, ch) => sum + (ch.charCodeAt(0) >= 0x2e80 ? 1 : 0.62), 0) * size;
        if (line.trim() && width > 348 && word.trim()) {
          lines.push(line.trim());
          line = word;
        } else line = next;
      }
      if (line.trim()) lines.push(line.trim());
      lines.forEach((line, index) => label(`${id}_${index}`, line, 16, y + index * (size + 3), size, color));
    };
    const tile = (id, type, x, y, aria_label, width, height) => {
      const position = {x, y};
      scene.pieces.push({id: `tile_${id}`, type, board: 'table', position, actions: []});
      if (aria_label) scene.targets.push({id, board: 'table', position, aria_label, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
    };

    const players = Array.from({length: view.n}, (_, seat) => seat);
    const panels = Object.fromEntries(view.panels.map(panel => [panel.id, panel.items]));
    const info = panels.info ?? [];
    const stock = info.find(item => item.k === 'stock_left')?.p.n ?? 0;
    const recent = info.find(item => item.k === 'got')?.p;
    const quartets = Object.fromEntries(info.filter(item => item.k === 'seat_count').map(item => [item.p.n - 1, item.p.c]));
    const opponents = players.filter(seat => seat !== viewer);
    const counts = Object.fromEntries(opponents.map((seat, index) => [seat, panels.opp?.[index]?.cap?.p.c ?? 0]));
    const hand = new Map();
    for (const card of panels.hand ?? []) {
      const rank = Number(card.c.slice(1));
      hand.set(rank, (hand.get(rank) ?? 0) + 1);
    }
    if (viewer != null) counts[viewer] = (panels.hand ?? []).length;

    const heading = state.replay ? t('replay', {index: state.replay.index, total: state.replay.total}) :
      over ? (view.winners.length === 1 ? t('over_wins', {name: shortName(name(view.winners[0]))}) :
        view.winners.length > 1 ? t('quartets_draw') : t('over_none')) :
      active ? t('quartets_turn') : view.cur == null ? t('waiting_platform') : t('quartets_actor', {name: shortName(name(view.cur))});
    textLines('turn', heading, 9, 22, '#fde68a');
    label('stock', t('stock_left', {n: stock}), 16, 62, 16, '#ccece0');
    if (over && view.winners.length && view.scores.reduce((total, score) => total + score, 0) < 13) {
      textLines('limit', t('quartets_limit'), 85, 15, '#fde68a');
    } else if (recent) {
      const args = {name: shortName(name(recent.n - 1), 12), other: shortName(name(recent.m - 1), 12),
        rank: recent.v, count: recent.c};
      const result = t(recent.c ? 'quartets_hit' : 'quartets_miss', args);
      textLines('feedback', t('quartets_request', args) + ' ' + result, 85, 15, '#fde68a');
    }

    if (panels.hand && !over) {
      const help = active ? (selected == null ? t('quartets_pick') : t('quartets_choose', {rank: rankName(selected)})) :
        hand.size ? t('your_hand') : t('quartets_empty');
      textLines('hand', help, 153, 16, '#f8fafc');
      [...hand.keys()].sort((a, b) => a - b).forEach((rank, index) => {
        const x = 36 + index % 7 * 52;
        const y = 218 + Math.floor(index / 7) * 48;
        const count = hand.get(rank);
        const args = {rank: rankName(rank), count};
        const enabled = ranks.has(rank);
        const target = enabled ? t(rank === selected ? 'quartets_selected' : 'quartets_rank', args) : null;
        tile(`rank_${rank}`, rank === selected ? 'rank_selected' : enabled ? 'rank_action' : 'rank_quiet', x, y, target, 46, 44);
        label(`rank_value_${rank}`, args.rank, x - (rank === 10 ? 10 : 6), y - 20, 19);
        label(`count_${rank}`, `×${count}`, x - 8, y + 2, 13, '#d4ede4');
      });
    }

    players.forEach(seat => {
      const x = 102 + seat % 2 * 180;
      const y = (over || !panels.hand ? 201 : 329) + Math.floor(seat / 2) * 74;
      const ask = asks.some(option => option.seat === seat);
      const leader = over && view.winners.includes(seat);
      const talking = !over && view.cur === seat;
      const displayName = shortName(name(seat), seat === viewer ? 10 : 14);
      const caption = seat === viewer ? t('player_you', {name: displayName}) : displayName;
      const target = ask ? t('quartets_ask', {name: name(seat), rank: rankName(selected)}) : null;
      tile(`ask_${seat}`, ask ? 'seat_action' : leader || talking ? 'seat_emphasis' : 'seat_quiet', x, y, target, 170, 68);
      label(`name_${seat}`, (leader ? '✓ ' : talking ? '▶ ' : '') + shortName(caption, 19), x - 75, y - 29, 16,
        leader || talking ? '#fde68a' : '#f8fafc');
      label(`score_${seat}`, t('quartets_score', {score: view.scores[seat], count: counts[seat]}), x - 75, y - 7, 13, '#d4ede4');
      if (quartets[seat]) label(`sets_${seat}`, quartets[seat], x - 75, y + 12, 12, '#d4ede4');
    });

    return {scene, local_state: {key, selected: move ? null : selected}, ...(move ? {make_move: move} : {})};
  },
};
