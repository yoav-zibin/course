const ARTISTS = ['◆', '●', '▲', '■', '✦'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const {view, players} = state;
    const event = message.event;
    const key = state.move_count + ':' + view.seat;
    const over = state.status === 'over' || view.winners.length > 0;
    const active = !over && !state.replay && state.status === 'ongoing'
      && state.acting_for_player_index === view.seat;
    const bidding = view.phase === 2;
    const strings = {...WORDS, ...state.strings};
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = players.map(player => Array.from(player.name).slice(0, 12).join(''));
    const artist = card => ARTISTS[card % ARTISTS.length];
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const moves = new Map();
    const ink = '#f7ead5';
    const mint = '#bce0c9';
    const gold = '#ffdb94';
    const label = (id, text, x, y, font_size = 16, color = ink) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const painting = (id, card, x, y, selected = false, closesRound = false) =>
      scene.pieces.push({id, type: 'color_' + card % ARTISTS.length, board: 'table', actions: [],
        position: {x, y}, text: artist(card) + (closesRound ? ' !' : ''), selected});
    const button = (id, text, move) => {
      scene.controls.push({id, kind: 'button', label: text});
      moves.set(id, move);
    };

    const status = over
      ? view.winners.length > 1 ? t('board_draw')
        : view.winners.length === 1 ? t('winners', {names: names[view.winners[0]]})
          : t('match_ended')
      : state.status === 'ongoing' ? t('activity_turn', {name: names[view.seat]}) : t('waiting');
    label('round', t('two_rounds', {n: over && view.lastRound ? view.lastRound.number : Math.min(view.round + 1, 2)}), 14, 10, 16, gold);
    label('status', status, 14, 32, 23);
    names.forEach((name, i) => {
      const x = 14 + (i % 3) * 130;
      const y = 67 + Math.floor(i / 3) * 47;
      label('seat_' + i, name, x, y, 17, over ? (view.winners.includes(i) ? gold : ink) : (i === view.seat ? gold : ink));
      label('cash_' + i, t('balance', {n: view.cash[i]}), x, y + 21, 16, mint);
    });

    const last = view.lastAuction;
    if (!over && bidding) {
      painting('lot', view.lot, 44, 191);
      label('seller', t('selling', {name: names[view.seller]}), 85, 167, 19);
      label('high_bid', view.leader < 0 ? t('no_bids') :
        t('high_bid', {name: names[view.leader], n: view.bid}), 85, 193, 17, gold);
    } else if (last) {
      painting('last_lot', last.card, 44, 191);
      const action = last.buyer < 0 ? 'round_trigger' : last.price ? 'bought' : 'kept_free';
      label('sale_player', names[last.buyer < 0 ? last.seller : last.buyer], 85, 167, 19);
      label('sale', t(action, {n: last.price}), 85, 193, 17, gold);
    }

    const showClosedRound = view.lastRound && (over || (!bidding && view.pop.every(n => n === 0)));
    const pop = showClosedRound ? view.lastRound.pop : view.pop;
    const ranked = ARTISTS.map((_, i) => i).filter(i => pop[i] > 0)
      .sort((a, b) => pop[b] - pop[a] || a - b).slice(0, 3);
    label('market', t(showClosedRound ? 'settled_market' : 'projected_market'), 14, 227, 17, mint);
    ARTISTS.forEach((symbol, i) => {
      const rank = ranked.indexOf(i);
      const value = rank < 0 ? 0 : showClosedRound ? view.market[i] : view.market[i] + 30 - rank * 10;
      label('artist_' + i, symbol + '  ' + pop[i] + ' / ' + value, 14 + i * 78, 253, 16);
    });

    let selectedBid = key === previous?.key ? previous.bid : null;
    if (active && event?.type === 'change' && event.id === 'bid') selectedBid = Number(event.value);
    if (!over && view.hand.length) {
      const closesRound = card => view.pop[card % ARTISTS.length] === 2;
      const prompt = active && !bidding
        ? (view.hand.some(closesRound) ? 'pick_with_close' : 'pick_painting') : 'own_cards';
      label('hand', t(prompt), 14, 285, 18, gold);
      view.hand.forEach((card, i) => {
        const x = 44 + (i % 5) * 78;
        const y = 335 + Math.floor(i / 5) * 59;
        const move = active && view.choices.find(choice => choice.card === card);
        painting('hand_' + card, card, x, y, !!move, !!move && closesRound(card));
        if (move) {
          const id = 'card_' + card;
          const hint = closesRound(card) ? 'close_with_art' : 'offer_art';
          scene.targets.push({id, board: 'table', position: {x, y}, color: '#ffdb9466',
            aria_label: t(hint, {card: artist(card)}), hit_area: {x: -33, y: -28, width: 66, height: 56}});
          moves.set(id, move);
        }
      });
    }
    if (active && bidding) {
      const bids = view.choices.filter(choice => choice.bid !== undefined);
      if (bids.length) {
        const offer = bids.find(choice => choice.bid === selectedBid) ?? bids[0];
        scene.controls.push({id: 'bid', kind: 'number', label: t('choose_bid'), min: bids[0].bid,
          max: bids[bids.length - 1].bid, step: 1, value: offer.bid});
        button('submit_bid', t('bid', {number: offer.bid}), offer);
      }
      const pass = view.choices.find(choice => choice.pass);
      if (pass) button('pass', t('pass'), pass);
    }
    const move = active && event?.type === 'tap' && moves.get(event.id);
    return {scene, local_state: {key, bid: selectedBid}, ...(move ? {make_move: move} : {})};
  },
};
