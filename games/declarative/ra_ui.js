const TILES = [
  ['monument_pyramid', '▲', 'monument'], ['monument_temple', '▲', 'monument'],
  ['monument_sphinx', '▲', 'monument'], ['monument_obelisk', '▲', 'monument'],
  ['pharaoh', '♛', 'pharaoh'], ['flood', '≈', 'flood'], ['god', '✦', 'god'],
];
const tileInfo = id => TILES[id < 16 ? id % 4 : id < 24 ? 4 : id < 32 ? 5 : 6];
const GROUPS = [TILES[0], ...TILES.slice(4)];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view;
    const scene = {pieces: [], labels: [], controls: []};
    if (!view) return {scene};

    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const name = (seat, limit = 16) => {
      const full = state.players?.find(player => player.player_index === seat)?.name ||
        state.players?.[seat]?.name || String(seat + 1);
      const chars = Array.from(full);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : full;
    };
    const label = (id, text, x, y, font_size = 18, color = '#fff2da') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const over = state.status === 'over' || view.epoch > 3;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.turnSeat;
    const bidding = view.phase === 'bid';
    const choices = active ? view.choices : [];
    const who = name(view.turnSeat);
    const winner = view.winners[0];

    label('turn', over ? t(view.winners.length === 1 ? 'wins' : 'tie', {name: name(winner)}) :
      t(bidding ? 'bid_turn' : 'draw_turn', {name: who}), 16, 12, 23, '#ffe2a1');
    label('epoch', t('epoch_label', {epoch: Math.min(3, view.epoch)}), 16, 47);
    if (!over) label('lot_number', t('lot_number', {n: view.lotsDone + 1}), 250, 47);
    label('deck', t('deck_label', {count: view.deckSize}), 16, 74, 17);
    label('centre', view.centre.length ? t('centre_label', {suns: view.centre.join(' · ')}) :
      t('centre_none'), 16, 99, 17);

    const last = view.lastAction;
    if (last) {
      let feedback;
      if (last.winner !== undefined) {
        feedback = last.winner < 0 ? t('lot_discarded') :
          t('lot_won', {name: name(last.winner), n: last.winningSun});
      } else if (last.action === 'draw') {
        feedback = t('drew_tile', {name: name(last.seat), tile: t('tile_' + tileInfo(last.value)[0])});
      } else {
        feedback = t('last_' + last.action, {name: name(last.seat), n: last.value});
      }
      label('feedback', feedback, 16, 127, 18, '#ffe2a1');
    }

    if (!over) {
      const leader = view.bids.reduce((best, sun, i) =>
        sun !== null && (best < 0 || sun > view.bids[best]) ? i : best, -1);
      label('lot', bidding ? (leader < 0 ? t('no_bid') :
        t('leading_bid', {name: name(view.bidOrder[leader]), n: view.bids[leader]})) :
        (view.lot.length ? t('lot_label') : t('lot_empty')), 16, 158);
      view.lot.forEach((id, i) => {
        const [key, icon, type] = tileInfo(id);
        const x = 76 + i * 134;
        const title = t('tile_' + key);
        scene.pieces.push({id: 'tile_' + id, type, board: 'main', position: {x, y: 211},
          text: icon, aria_label: title});
        label('tile_name_' + i, title, x - 54, 242, 16);
      });
      if (view.suns !== null) {
        label('hand', t('hand_suns', {suns: view.suns.join(' · ') || '—'}), 16, 273);
      }
    }

    const gained = last?.gained;
    if (!over) GROUPS.forEach(([, icon], i) =>
      label('category_' + i, icon, 204 + i * 38, 302, 19, '#ffe2a1'));
    label('score_heading', t(gained ? 'score_change' : 'scores'), 16, 302, 16, '#ffe2a1');
    view.points.forEach((points, seat) => {
      const y = 332 + seat * 27;
      const color = (!over && seat === view.turnSeat) || (over && view.winners.includes(seat)) ?
        '#ffe2a1' : '#fff2da';
      label('player_' + seat, (seat === view.turnSeat && !over ? '▸ ' : '') + name(seat, 8), 16, y, 18, color);
      label('points_' + seat, String(points), 169, y, 18, color);
      if (!over) {
        const counts = {monument: 0, pharaoh: 0, flood: 0, god: 0};
        view.collected[seat].forEach(id => counts[tileInfo(id)[2]]++);
        GROUPS.forEach(([, , kind], i) =>
          label('count_' + seat + '_' + kind, String(counts[kind]), 204 + i * 38, y, 17));
      }
      if (gained) {
        const delta = gained[seat];
        label('delta_' + seat, '(' + (delta > 0 ? '+' : '') + delta + ')', over ? 204 : 361, y, 17, color);
      }
    });

    const moves = new Map();
    for (const choice of choices) {
      const bid = choice.action === 'bid';
      const id = bid ? 'bid_' + choice.sun : choice.action;
      const caption = bid ? t('offer_amount', {n: choice.sun}) : t(choice.action + '_button');
      moves.set(id, choice);
      scene.controls.push({id, label: caption, kind: 'button'});
    }
    const move = message.event?.type === 'tap' ? moves.get(message.event.id) : undefined;
    return move ? {scene, make_move: move} : {scene};
  },
};
