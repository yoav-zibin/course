const INK = '#f5ead7';
const MUTED = '#cac0af';
const GOLD = '#ffd38d';
const SEAT_COLORS = ['#ffd38d', '#9ee0d0', '#b9d0ff', '#f1c4ed'];

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const t = (key, args = {}) => (state.strings?.[key] ?? WORDS[key]).replace(
      /\{(\w+)\}/g, (token, name) => String(args[name] ?? token));
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const playerName = (seat, limit = 18) => {
      const name = Array.from(state.players[seat].name);
      return name.length <= limit ? name.join('') : name.slice(0, limit - 1).join('') + '…';
    };
    const label = (id, text, x, y, font_size, color = INK) => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const rule = (id, y) => scene.paths.push({
      id, points: [{x: 18, y}, {x: 382, y}], width: 1, color: '#5b706d',
    });
    const active = state.status === 'ongoing' && !view.over && !state.replay &&
      state.acting_for_player_index === view.cur && (state.turn_of_player_indices || []).includes(view.cur);
    const done = view.over || state.status === 'over';

    let status;
    if (state.replay) status = t('replay', state.replay);
    else if (!done && active) status = t('your_bid', {name: playerName(view.cur)});
    else if (!done) status = t('waiting_for', {names: playerName(view.cur)});
    else if (view.winners.length === 1) status = t('over_wins', {name: playerName(view.winners[0])});
    else if (view.winners.length > 1) status = t('tied_first');
    else status = t('over_none');
    label('turn', status, 18, 14, 21, GOLD);

    const lot = view.panels.find(panel => panel.id === 'lot');
    if (!done) {
      label('lot', t('lot_of', lot.items[0].p), 18, 48, 20);
      label('estimate', t('estimate', lot.items[1].p), 18, 76, 18);
    }

    let move;
    if (active) {
      label('sealed_prompt', t('sealed_prompt'), 18, 105, 18, MUTED);
      view.legal.forEach(({move: bid, k, p}, index) => {
        const id = 'bid_' + bid.bid;
        const position = {x: 52 + index * 74, y: 158};
        scene.pieces.push({id, type: 'bid_chip', board: 'table', position,
          text: String(bid.bid), aria_label: t(k, p), actions: ['tap']});
        if (event?.type === 'tap' && event.id === id) move = bid;
      });
    }
    if (!done && view.cur > 0 && view.last) {
      label('bid_received', t('bid_received', {name: playerName(view.last.seat)}), 18, 195, 17, MUTED);
    }

    const recap = view.panels.find(panel => panel.id === 'recap')?.items[0].p;
    if (recap) {
      const y = done ? 59 : 220;
      label('lot_won', t('lot_won', {
        lot: lot.items[0].p.lot - (view.over ? 0 : 1), name: playerName(recap.seat - 1),
      }), 18, y, 18, GOLD);
      label('lot_price', t('lot_price', {bid: recap.bid, value: recap.value}), 18, y + 25, 18);
    }

    const ledgerY = done ? 129 : 269;
    rule('ledger_top', ledgerY);
    label('coins_heading', t('coins_column'), 178, ledgerY + 10, 16, MUTED);
    label('value_heading', t('value_column'), 257, ledgerY + 10, 16, MUTED);
    label('score_heading', t('score_column'), 333, ledgerY + 10, 16, GOLD);
    const coins = view.panels.find(panel => panel.id === 'coins').items;
    for (let seat = 0; seat < view.n; seat++) {
      const y = ledgerY + 38 + seat * 28;
      const name = playerName(seat, 9);
      const player = state.my_player_index === seat ? t('player_you', {name}) : name;
      const winner = view.over && view.winners.includes(seat);
      const color = SEAT_COLORS[seat];
      if (winner || (!done && view.cur === seat)) {
        label('marker_' + seat, '●', 16, y + 2, 12, color);
      }
      label('player_' + seat, player, 31, y, 16, color);
      label('coins_' + seat, coins[seat].t, 188, y, 18);
      label('value_' + seat, String(view.scores[seat] - Number(coins[seat].t)), 267, y, 18);
      label('score_' + seat, String(view.scores[seat]), 345, y, 20, winner ? GOLD : INK);
    }

    return {scene, local_state: {}, ...(move ? {make_move: move} : {})};
  },
};
