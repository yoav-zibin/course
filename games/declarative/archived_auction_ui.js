const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const event = message.event;
    const tap = event?.type === 'tap' ? event.id : '';
    const view = state.view;
    const mode = BOARD.mode;
    const noThanks = mode === 'thanks';
    const color = mode === 'colors';
    const property = mode === 'property';
    const society = mode === 'society';
    const cargo = mode === 'cargo';
    const art = mode === 'art';
    const books = mode === 'biblios';
    const over = state.status === 'over' || view.winners.length > 0;
    const active = !over && !state.replay && state.status === 'ongoing' && state.acting_for_player_index === view.seat;
    const key = state.move_count + ':' + view.seat;
    let selection = key === previous?.key ? previous.selection : 0;
    let bid = key === previous?.key ? previous.bid : null;
    if (event?.type === 'change' && event.id === 'bid') bid = Number(event.value);
    if (active && society && /^note_\d+$/.test(tap)) selection ^= 1 << Number(tap.slice(5));
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const scene = {labels:[], pieces:[], targets:[], controls:[]};
    const moves = new Map();
    const label = (id,text,x,y,font_size,color = '#f7ead5') =>
      scene.labels.push({id,text,x,y,font_size,color});
    const tile = (id,type,x,y,text,selected = false) =>
      scene.pieces.push({id,type,board:'table',position:{x,y},text,selected});
    const control = (id,label,move,disabled = false) => {
      scene.controls.push({id,kind:'button',label,disabled});
      if (move && !disabled) moves.set(id,move);
    };
    const cardTarget = (id,x,y,aria_label,move,width = 45) => {
      scene.targets.push({id,board:'table',position:{x,y},color:'#fde6a364',aria_label,
        hit_area:{x:-width/2,y:-28,width,height:56}});
      if (move) moves.set(id,move);
    };
    const winnerNames = view.winners.map(i => names[i]).join(' · ');
    label('heading',t('title'),25,17,33);
    label('turn_status',over ? (winnerNames ? t(noThanks ? 'winner' : 'winners',{names:winnerNames}) : t('board_draw')) :
      t('activity_turn',{name:names[view.seat]}),25,62,19,'#bce0c9');
    const totals = noThanks ? view.chips : color ? view.scores : property ? view.coins : view.cash;
    names.forEach((name,i) => {
      const x = 25 + (i%3)*210, y = 110 + Math.floor(i/3)*51;
      const total = totals[i];
      const extra = view.offers?.[i] ?? 0;
      label('player_' + i,name,x,y,16,i === view.seat && !over ? '#ffd58e' : '#e8deca');
      const balance = total == null || total < 0 ? '' : t(noThanks ? 'chips' : color ? 'points' : 'balance',{n:total});
      label('total_' + i,[balance,extra ? t('offer_amount',{n:extra}) : ''].filter(Boolean).join(' · '),x,y+20,14,'#bce0c9');
    });
    const cards = (items,id,y,format,start = 64,step = 60) => items.forEach((card,i) => {
      const style = format(card);
      tile(id + '_' + i,style.type ?? 'card',start+(i%9)*step,y+Math.floor(i/9)*58,style.text);
    });
    const numericBid = (min,max) => {
      if (!active || min > max) return;
      const offer = Number.isInteger(bid) && bid >= min && bid <= max ? bid : min;
      scene.controls.push({id:'bid',kind:'number',min,max,step:1,label:t('choose_bid'),value:offer});
      control('submit_bid',t('bid',{number:offer}),{bid:offer});
    };

    if (noThanks) {
      const amount = view.card;
      if (amount) {
        tile('lot','lot_card',311,360,String(amount));
        label('lot_offer',t('chips_on_card',{n:view.offer}),25,288,18,'#ffe0a3');
        label('reserve',t('deck_left',{n:view.left}),25,321,16,'#bce0c9');
      }
      view.cards.forEach((group,i) => {
        const values = group.slice().sort((a,b)=>a-b).join(', ');
        label('collection_' + i,names[i]+' · '+(values || '—'),25,483+i*23,15);
      });
      if (active) {
        control('take',t('take'),{choice:'take'});
        control('pass',t('skip'),{choice:'pass'},view.chips[view.seat] <= 0);
      }
    } else if (color) {
      if (view.pending !== null) tile('picked','color_' + view.pending,576,278,BOARD.symbols[view.pending]);
      label('reserve',t('deck_left',{n:view.remaining}),25,276,17,'#bce0c9');
      if (view.final && !over) label('final',t('final_round'),264,276,16,'#ffd58e');
      view.rows.forEach((row,i) => {
        const y = 337+i*59;
        label('row_' + i,t('row_label',{n:i+1}),26,y-11,16);
        if (row === null) return;
        cards(row,'row_card_'+i,y,card => ({type:'color_'+card,text:BOARD.symbols[card]}),230,62);
        const option = active && view.choices.find(move => move.place === i || move.take === i);
        if (option) control('row_action_' + i,t('place' in option ? 'placeCard':'takeRow',{number:i+1}),option);
      });
      if (active && view.choices.some(move => move.draw)) control('draw',t('drawCard'),{draw:true});
    } else if (property) {
      label('lot_heading',t(view.phase === 0 ? 'property_sale' : 'property_checks'),25,286,20,'#ffe0a3');
      cards(view.market,'market',354,card=>({text:String(card)}));
      if (view.hand.length) {
        label('own_heading',t('own_cards'),25,417,19,'#ffe0a3');
        cards(view.hand,'own',476,card=>({text:String(card)}));
      }
      if (view.phase === 0) {
        numericBid(Math.max(...view.offers)+1,view.coins[view.seat]);
        if (active) control('pass',t('pass'),{pass:true});
      } else if (active) view.hand.forEach((card,i) =>
        cardTarget('sell_'+card,64+i%9*60,476+Math.floor(i/9)*58,t('sell',{number:card}),{sell:card}));
    } else if (society) {
      if (view.faux) label('discard_label',t('discard_luxury'),25,276,18,'#ffe0a3');
      else {
        const luxury = view.card <= 10 ? String(view.card) : ['×2','×2','×2','÷2','−5','×'][view.card-11];
        tile('lot','lot_card',319,341,luxury ?? '·');
        label('high',t('offer_amount',{n:view.high}),25,281,18,'#ffe0a3');
      }
      const show = view.faux ? view.owned[view.seat].filter(card => card >= 1 && card <= 10) : view.hand;
      show.forEach((card,i) => {
        const index = BOARD.notes.indexOf(card);
        const x = 43 + i*53, y = 477;
        const id = view.faux ? 'discard_' + card : 'note_' + index;
        tile('held_' + i,'note',x,y,String(card),!!(selection & (1<<index)) && !view.faux);
        if (active) cardTarget(id,x,y,t(view.faux ? 'discard_card' : 'choose_note',{n:card}),
          view.faux ? {discard:card} : null,46);
      });
      if (active && !view.faux) {
        const sum = bits => BOARD.notes.reduce((total,n,i)=>bits & (1<<i) ? total+n : total,0);
        const total = view.bid + sum(selection);
        const available = view.hand.reduce((mask,n)=>mask | 1<<BOARD.notes.indexOf(n),0);
        let best = null;
        for (let bits = available; bits; bits = (bits-1)&available) {
          const offer = view.bid + sum(bits);
          if (offer > view.high && (best === null || offer < best.offer)) best = {bits,offer};
        }
        control('submit_notes',t('bid',{number:total}),{bid:selection},total <= view.high);
        if (best !== null) control('minimum_bid',t('minimum_bid',{n:best.offer}),{bid:best.bits});
        control('pass',t('pass'),{pass:true});
      }
    } else if (cargo) {
      const format = card => ({type:'color_'+Math.floor(card/7),text:card === 35 ? '10' : String(Math.min(5,card%7))});
      label('day',t('day',{n:view.day+1}),25,238,18,'#ffe0a3');
      label('reserve',t('deck_left',{n:view.remaining}),194,238,16,'#bce0c9');
      cards(view.lot,'lot',319,format);
      view.ships.forEach((ship,i) => {
        const y = 390+i*39;
        label('ship_name_'+i,names[i],25,y-10,15);
        ship.forEach((card,j) => tile('ship_'+i+'_'+j,'small_'+format(card).type,220+j*57,y,format(card).text));
      });
      if (view.phase === 0 && active) {
        if (view.remaining && view.lot.length < view.maxLot) control('draw',t('drawCargo'),{draw:true});
        if (view.lot.length) control('auction',t('auctionCargo'),{sell:true});
      } else if (active) {
        if (view.ships[view.seat].length+view.lot.length<=5) numericBid(view.bid+1,view.cash[view.seat]);
        control('pass',t('pass'),{pass:true});
      }
    } else if (art || books) {
      const format = card => ({type:'color_'+card%5,text:BOARD.symbols[card%5]+(1+Math.floor(card/5)%3)});
      label('round',t('day',{n:view.round+1}),25,239,18,'#ffe0a3');
      if (view.lot >= 0 && view.phase === 2) cards([view.lot],'lot',315,format);
      view.pop.forEach((n,i) => label('artist_'+i,BOARD.symbols[i]+' '+n+' · '+view.market[i],28+i*120,366,17));
      const visible = books ? view.display : view.hand;
      if (visible.length) cards(visible,books ? 'draft' : 'hand',461,format);
      if (active) for (const option of view.choices) {
        if (option.card !== undefined) {
          const i = visible.indexOf(option.card);
          if (i >= 0) cardTarget('card_'+option.card,64+i*60,461,
            t(books ? 'pick_book' : 'offer_art',{card:format(option.card).text}),option);
        } else if (option.bid !== undefined) control('bid_'+option.bid,t('bid',{number:option.bid}),option);
        else if (option.pass) control('pass',t('pass'),option);
      }
    }
    const move = active ? moves.get(tap) : null;
    return {scene,local_state:{key,bid,selection},...(move ? {make_move:move} : {})};
  },
};
