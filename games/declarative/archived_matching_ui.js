const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const view = state.view;
    const mode = BOARD.mode;
    const family = mode === 'family';
    const fish = mode === 'fish';
    const peter = mode === 'peter';
    const maid = mode === 'maid';
    const war = mode === 'war';
    const beggar = mode === 'beggar';
    const seat = view.turnSeat ?? view.seat;
    const viewer = state.acting_for_player_index ?? state.my_player_index;
    const active = state.status === 'ongoing' && !state.replay && viewer != null && seat === viewer;
    const over = state.status === 'over' || view.winner != null || view.loser != null ||
      view.draw || view.winners?.length > 0;
    const key = state.move_count + ':' + viewer;
    let selected = active && key === previous?.key ? previous.selected : null;
    const cardTap = /^pick_(\d+)$/.exec(event);
    if (family && cardTap && view.choices.some(move => move.card === Number(cardTap[1]))) {
      const card = Number(cardTap[1]);
      selected = selected === card ? null : card;
    }
    const w = {...WORDS, ...state.strings};
    const t = (key, args = {}) => w[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 15).join(''));
    const rank = n => ['2','3','4','5','6','7','8','9','10','J','Q','K','A'][n-2] ?? '·';
    const suit = ['♣','♦','♥','♠'];
    const layout = {labels:[],pieces:[],targets:[],controls:[]};
    const moves = new Map();
    const label = (id, text, x, y, font_size, color = '#fbefdf') =>
      layout.labels.push({id,text,x,y,font_size,color});
    const tile = (id, type, x, y, text, chosen = false) =>
      layout.pieces.push({id,type,board:'table',position:{x,y},text,selected:chosen});
    const tap = (id, x, y, aria_label, move, width = 42) => {
      layout.targets.push({id,board:'table',position:{x,y},color:'#ffda8b99',aria_label,
        hit_area:{x:-width/2,y:-25,width,height:50}});
      if (move) moves.set(id,move);
    };
    const action = (id, label, move) => {
      layout.controls.push({id,kind:'button',label});
      moves.set(id,move);
    };
    const counts = view.counts;
    const publicCount = count => t('cards', {count,cards:count});
    const status = () => {
      if (over) {
        if (peter && view.loser != null) return t('loser', {name:names[view.loser]});
        if (family && view.winners?.length) return t('winners', {names:view.winners.map(i => names[i]).join(' · ')});
        if (view.winner == null) return t(peter || beggar ? 'tie' : 'board_draw');
        if (beggar) return t('winners', {names:names[view.winner]});
        if (maid && view.capped) return t('capped_win', {name:names[view.winner]});
        return t('wins', {name:names[view.winner],loser:names[1-view.winner]});
      }
      if (family || peter || beggar) return t('turn', {name:names[seat]});
      return active ? t('your_move',{name:names[seat]}) : t('waiting_for',{names:names[seat]});
    };
    label('title',t('title'),24,18,31);
    label('status',status(),24,62,18,'#b9dcd2');
    counts.forEach((count,i) => {
      const x = 25 + (i % 3) * 207;
      const y = 112 + Math.floor(i/3) * 57;
      label('who_' + i,names[i],x,y,17,i === seat && !over ? '#ffe0a0' : '#fbefdf');
      const book = family ? ' · ' + t('sets', {n:view.scores[i]}) :
        fish ? ' · ' + t('books_line',{books:view.books[i].map(rank).join(' ') || t('books_none')}) : '';
      label('details_' + i,publicCount(count)+book,x,y+23,15,'#b9dcd2');
    });

    if (fish) {
      const ev = view.lastEvent;
      if (ev) label('last',t(ev.got > 0 ? 'ev_got' : ev.fished && ev.fishMatched ? 'ev_fish_match' : 'ev_fish_miss',
        {asker:names[ev.actor],other:names[1-ev.actor],rank:rank(ev.asked),count:ev.got}),25,185,17);
      label('pond',t('pond',{count:view.pond}),25,233,18,'#eaca92');
      const ranks = [...new Set(view.hand)].sort((a,b)=>a-b);
      ranks.forEach((n,i) => {
        const count = view.hand.filter(card => card === n).length;
        const x = 47 + i*45;
        tile('rank_' + n,'face',x,376,rank(n));
        label('rank_count_' + n,'×' + count,x-7,409,13,'#b9dcd2');
        if (active && !over) tap('ask_' + n,x,376,rank(n),{rank:n});
      });
      if (ranks.length) label('prompt', t(active ? 'ask_prompt' : 'your_hand'),25,304,18);
    } else if (family || peter || maid) {
      const privateHand = view.hand ?? [];
      if (privateHand.length) label('hand_title',t('your_cards'),25,237,18,'#eaca92');
      privateHand.forEach((card,i) => {
        const x = 48 + (i%13)*46, y = 289 + Math.floor(i/13)*58;
        const value = family ? Math.floor(card/4)+1+'·'+(card%4+1) : maid ?
          rank(card.rank)+['♠','♥','♦','♣'][card.suit] : rank(card%13+2)+suit[Math.floor(card/13)];
        const red = maid ? card.suit === 1 || card.suit === 2 : !family && [1,2].includes(Math.floor(card/13));
        tile('private_' + i,red ? 'red' : 'face',x,y,value);
      });
      if (family && active && !over) {
        const choices = [...new Set(view.choices.map(move => move.card))].sort((a,b)=>a-b);
        if (choices.length) label('choose',t('choose_card'),25,459,18,'#eaca92');
        choices.forEach((card,i) => {
          const x = 47 + (i%13)*46, y = 514 + Math.floor(i/13)*56;
          const value = Math.floor(card/4)+1+'·'+(card%4+1);
          tile('request_' + card,'face',x,y,value,selected===card);
          tap('pick_' + card,x,y,t('request_card',{card:value}),null);
        });
        if (selected !== null) {
          const shown = Math.floor(selected/4)+1+'·'+(selected%4+1);
          for (const move of view.choices.filter(move => move.card===selected)) {
            action('ask_' + move.target,t('ask',{name:names[move.target],card:shown}),move);
          }
        }
      }
      if ((peter || maid) && !over) {
        const other = peter ? view.from : viewer == null ? 1-seat : 1-viewer;
        if (other >= 0 && counts[other]) {
          label('blind', t('blind_draw',{name:names[other]}),25,408,18,'#eaca92');
          for (let i=0; i<counts[other]; i++) {
            const x = 46 + i%13*46, y = 459 + Math.floor(i/13)*57;
            tile('back_' + i,'back',x,y,'✦');
            if (active) tap('draw_' + i,x,y,peter ? t('draw',{number:i+1}) : t('card_back'),
              peter ? {index:i} : {draw:i});
          }
        }
        if (maid) label('pairs',t('pairs',{count:view.pairs}),25,173,16,'#b9dcd2');
        if (maid && view.lastAction) label('last',t(view.lastAction.pair ? 'drew_pair' : 'drew',
          {name:names[view.lastAction.seat]}),25,197,16);
      }
    } else {
      if (war) {
        (view.shown ?? view.battle).forEach((card,i) => tile('battle_' + i,card == null ? 'back_large' : 'face_large',
          185 + 250*i,285,card == null ? '✦' : rank(card)));
        label('pile',t('pile',{count:view.spoils + view.battle.filter(card => card != null).length}),
          25,198,18,'#eaca92');
        if (view.lastResult) label('result',view.lastResult === 'war' ?
          t('war_declared') : t('collects',{name:names[view.lastResult === 'p0' ? 0 : 1]}),25,373,17);
      } else {
        const card = view.top;
        tile('top','face_large',310,284,card == null ? '·' : rank(card%13+2)+suit[Math.floor(card/13)]);
        label('pile',t('pile',{cards:view.pileCount}),25,191,18,'#eaca92');
        if (view.debt > 0) label('debt',t('owe',{n:view.debt}),25,390,17,'#eaca92');
      }
      if (active && !over) action('flip',t('flip'),war ? {type:'flip'} : {flip:true});
    }
    const move = active && !over ? moves.get(event) : null;
    return {scene:layout,local_state:{key,selected},...(move ? {make_move:move} : {})};
  },
};
