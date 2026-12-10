const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const {view} = state;
    const event = message.event;
    const tap = event?.type === 'tap' ? event.id : '';
    const over = state.status === 'over' || view.winners.length > 0;
    const buying = view.phase === 0;
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const minimumBid = Math.max(...view.offers) + 1;
    const key = state.move_count + ':' + state.acting_for_player_index;
    const strings = {...WORDS, ...state.strings};
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const money = n => n ? '$' + n + 'k' : '$0';
    const names = state.players.map(player => Array.from(player.name).slice(0, 13).join(''));
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size = 20, color = '#f7ead5') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const tile = (id, type, x, y, text) =>
      scene.pieces.push({id, type, board:'table', position:{x,y}, text:String(text)});
    const gold = '#ffd58e';
    const green = '#c8e7d7';
    let move;

    label('heading', t(over ? 'result' : buying ? 'buy_phase' : 'sell_phase'), 16, 14, 27, gold);
    const winner = view.winners.length === 1 ? t('winners', {names:names[view.winners[0]]}) : t('board_draw');
    const status = over ? winner : active ? t('your_turn') : t('activity_turn', {name:names[view.seat]});
    label('turn', status, 16, 47, 22, green);

    names.forEach((name, seat) => {
      const x = 18 + (seat % 2) * 219;
      const y = 92 + Math.floor(seat / 2) * 54;
      const highlighted = over ? view.winners.includes(seat) : seat === view.seat;
      const icon = highlighted ? '▸ ' : '';
      const ready = !over && view.ready[seat] ? ' ✓' : '';
      label('player_' + seat, icon + name + ready, x, y, 21, highlighted ? gold : '#f7ead5');
      const amount = money(view.coins[seat]);
      const detail = over ? t('final_balance', {total:amount, cash:money(view.cash[seat])})
        : buying && !view.active.includes(seat) ? t('out_bidder')
        : buying && view.offers[seat] ? t('balance_bid', {cash:amount, bid:money(view.offers[seat])})
        : t('balance', {n:amount});
      label('total_' + seat, detail, x, y + 23, 17, green);
    });

    if (buying || (!over && !view.sales.length)) {
      const last = view.lastAuction;
      if (last?.awards) last.awards.forEach(({seat,card,cost}, i) => {
        const detail = t('bought', {name:names[seat], card, cost:money(cost)});
        label('purchase_' + i, detail, 16, 272 + i * 21, 18);
      });
      if (last?.bid) {
        label('last_bid', t('placed_bid', {name:names[last.seat], bid:money(last.bid)}), 16, 272, 18);
      }
    } else {
      label('sales_heading', t(over ? 'final_sales' : 'last_sales'), 16, 244, 21, gold);
      view.sales.forEach(({seat,card,check}) => {
        const shortName = Array.from(names[seat]);
        const name = shortName.length > 8 ? shortName.slice(0, 7).join('') + '…' : names[seat];
        const detail = name + ' · ' + t('sale_receipt', {card, check:money(check)});
        label('receipt_' + seat, detail, 16 + (seat % 2) * 219,
          272 + Math.floor(seat / 2) * 23, 17, green);
      });
    }

    let bid = null;
    if (!over) {
      label('market_heading', t(buying ? 'property_sale' : 'property_checks'), 16, 341, 23, gold);
      view.market.forEach((card, i) => {
        const x = 43 + i * 73;
        const id = buying ? 'property_' + card : 'check_' + i;
        tile(id, buying ? 'property' : 'check', x, 404, buying ? card : money(card));
      });

      const canSell = active && !buying;
      if (view.hand.length) {
        label('hand_heading', t(canSell ? 'tap_to_sell' : 'your_properties'), 16, 452, 22, gold);
        [...view.hand].sort((a,b) => a - b).forEach((card, i) => {
          const x = 51 + (i % 5) * 87;
          const y = 513 + Math.floor(i / 5) * 65;
          tile('property_' + card, 'property', x, y, card);
          if (canSell) {
            const id = 'sell_' + card;
            scene.targets.push({id, board:'table', position:{x,y}, color:'#ffdf8959',
              aria_label:t('sell', {number:card}), hit_area:{x:-38,y:-29,width:76,height:58}});
            if (tap === id) move = {sell:card};
          }
        });
      }

      if (active && buying) {
        const min = minimumBid;
        const max = view.coins[view.seat];
        if (min <= max) {
          bid = key === previous?.key ? previous.bid : min;
          if (event?.type === 'change' && event.id === 'bid') bid = Number(event.value);
          if (!Number.isInteger(bid) || bid < min || bid > max) bid = min;
          scene.controls.push({
            id:'bid', kind:'choice', label:t('choose_bid'), value:bid,
            options:Array.from({length:max-min+1}, (_, i) => ({value:min+i,label:money(min+i)}))
          });
          scene.controls.push({id:'submit_bid', kind:'button', label:t('bid', {number:money(bid)})});
          if (tap === 'submit_bid') move = {bid};
        } else {
          label('pass_only', t('pass_only'), 16, 73, 16, gold);
        }
        const cost = Math.ceil(view.offers[view.seat] / 2);
        scene.controls.push({id:'pass', kind:'button',
          label:t('pass_purchase', {card:view.market[0], cost:money(cost)})});
        if (tap === 'pass') move = {pass:true};
      }
    }

    return {scene, local_state:{key,bid}, ...(move ? {make_move:move} : {})};
  },
};
