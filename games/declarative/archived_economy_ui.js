const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const mode = BOARD.mode;
    const ra = mode === 'ra';
    const art = mode === 'art';
    const city = mode === 'medina';
    const acquire = mode === 'acquire';
    const seat = ra ? view.turnSeat : acquire ? view.seat ?? state.turn_of_player_indices?.[0] : view.seat;
    const over = state.status === 'over' || view.over || view.winners?.length;
    const active = !over && state.status === 'ongoing' && !state.replay && seat === state.acting_for_player_index;
    const key = state.move_count + ':' + seat;
    let tool = active && key === previous?.key ? previous.tool : null;
    let pending = active && key === previous?.key ? previous.pending : null;
    const choose = /^choose_(\d+)$/.exec(event);
    if (active && choose) {
      const option = Number(choose[1]);
      tool = tool===option ? null : option;
      pending = null;
    }
    const pick = /^board_(\d+)$/.exec(event);
    if (active && acquire && pick && view.choices.filter(move=>move.tile===Number(pick[1])).length>1) {
      pending = Number(pick[1]);
    }
    if (event==='clear') {
      pending=null;
      tool=null;
    }
    const w = {...WORDS,...state.strings};
    const t = (key,args={})=>w[key].replace(/\{(\w+)\}/g,(_,name)=>args[name] ?? '');
    const names = state.players.map(player=>Array.from(player.name).slice(0,15).join(''));
    const scene={labels:[],pieces:[],targets:[],controls:[]};
    const moves=new Map();
    const label=(id,text,x,y,font_size,color='#f9eddc')=>scene.labels.push({id,text,x,y,font_size,color});
    const tile=(id,type,x,y,text,selected=false)=>scene.pieces.push({
      id,type,board:'main',position:{x,y},text,selected,
    });
    const target=(id,x,y,aria_label,move,size=48)=>{
      scene.targets.push({id,board:'main',position:{x,y},aria_label,color:'#ffe3a96e',
        hit_area:{x:-size/2,y:-size/2,width:size,height:size}});
      if (move) moves.set(id,move);
    };
    const control=(id,label,move)=>{
      scene.controls.push({id,label,kind:'button'});
      if (move) moves.set(id,move);
    };
    const leaders = view.winners ?? (view.winner == null ? [] : [view.winner]);
    const winners=leaders.map(i=>names[i]).join(' · ');
    const status = over ? leaders.length===1 || city && leaders.length ? t(art?'won':city?'winners':'wins',
      {name:winners,names:winners}) : t('board_draw') :
      city ? t('turn',{name:names[seat]}) :
        art ? active ? t(view.phase==='offer'?'your_offer_turn':'your_bid_turn',{artist:view.artists[view.auction?.artist]}) : t('waiting',{name:names[seat]}) :
          active ? t(ra ? view.phase==='bid'?'status_bid':'status_draw' : 'your_move') :
            t('waiting_for',{name:names[seat],names:names[seat]});
    label('title',t('title'),25,20,33);
    label('status',status,25,64,18,'#e9d29c');
    if (ra || art) {
      const scores = ra ? view.points : view.money;
      scores.forEach((score,i)=>label('score_'+i,names[i]+' · '+score,
        25+i%3*207,112+Math.floor(i/3)*37,16,i===seat&&!over?'#ffe4a4':'#f9eddc'));
      if (ra) {
        const sun = value=>t('sun_label',{value});
        const icon = id => id<16 ? ['▲','▣','♞','◆'][id%4] : id<24 ? '♛' : id<32 ? '≈' : '✦';
        const type = id => id<16 ? 'gold' : id<24 ? 'coral' : id<32 ? 'blue':'lilac';
        label('epoch',t('epoch_label',{epoch:Math.min(3,view.epoch)}),25,188,18);
        label('deck',t('deck_label',{count:view.deckSize}),308,190,16,'#cae1dc');
        label('centre',t('centre_label',{suns:view.centre.join(' · ') || t('centre_none')}),25,227,17,'#e9d29c');
        label('lot',t('lot_label'),25,268,17);
        view.lot.forEach((id,i)=>tile('art_'+i,type(id),106+i*100,341,icon(id)));
        const choices=active?view.choices:[];
        for (const [i,sunId] of (view.suns ?? []).entries()) {
          const x=73+i%9*62,y=465+Math.floor(i/9)*58;
          tile('sun_'+i,'sun',x,y,String(sunId));
          const bid=choices.find(move=>move.action==='bid'&&move.sun===sunId);
          if(bid)target('bid_'+i+'_'+sunId,x,y,sun(sunId),bid,46);
        }
        if (view.suns?.length) label('hand',t('your_suns'),25,401,17,'#cae1dc');
        for (const move of choices) {
          if(move.action!=='bid')control(move.action,t(move.action+'_button'),move);
        }
      } else {
        label('round',t('round_label',{n:view.round,round:view.round}),25,194,18,'#e9d29c');
        if (view.auction) {
          const a=view.auction;
          tile('painting','gold',339,301,BOARD.icons[a.artist]);
          label('auction',t('auction_label',{artist:view.artists[a.artist],bid:a.high,
            high:a.high,name:names[a.seller],seller:names[a.seller]}),25,241,17);
        }
        view.artists.forEach((name,i)=>{
          const x=75+i*120;
          tile('artist_'+i,'color_'+i,x,424,BOARD.icons[i]+' '+view.your_hand[i]);
          label('artist_name_'+i,name,x-43,462,15);
          label('played_'+i,t('catalog_value',{played:view.round_played[i],value:view.last_values?.[i]??'—'}),
            x-44,487,13,'#cae1dc');
        });
        if (active) for (const move of view.choices) {
          if (move.offer!==undefined) target('offer_'+move.offer,75+move.offer*120,424,view.artists[move.offer],move,62);
          else control('bid_'+move.bid,move.bid?t('offer_amount',{n:move.bid}):t('pass'),move);
        }
      }
    } else {
      const location = i=>({x:88+i%6*70,y:225+Math.floor(i/6)*69});
      const coord=i=>'ABCDEF'[i%6]+(Math.floor(i/6)+1);
      const chains=['tower','luxor','worldwide','festival'];
      const colors=['●','◆','▲','■','✦'];
      view.board.forEach((value,i)=>{
        const {x,y}=location(i);
        const empty = city ? value===0 : value===-1;
        const kind=empty ? 'field' : city ? value===5?'market':'city_'+(value-1) :
          value===-2?'lone':'city_'+value;
        const text=city && view.roof[i]>=0 ? '♜'+(view.roof[i]+1) :
          empty ? coord(i) : city && value===5 ? '✦' : acquire && value===-2 ? '◦' : colors[city?value-1:value];
        tile('tile_'+i,kind,x,y,text,tool===i&&acquire);
      });
      if (city) {
        names.forEach((name,i)=>label('player_'+i,name+' · '+view.claimed[i].reduce((a,b)=>a+b,0),
          25+i%3*210,108+Math.floor(i/3)*28,16));
        const pickable = new Set((active?view.choices:[]).map(move=>move.place%6));
        for (const kind of pickable) control('choose_'+kind,t(kind===0?'claim_roof':kind===5?'market':'palace',
          {n:kind}),null);
        if (active && tool!==null) for (const move of view.choices) {
          if (move.place%6!==tool) continue;
          const cell=Math.floor(move.place/6),{x,y}=location(cell);
          target('place_'+move.place,x,y,t('board_cell',{cell:coord(cell)}),move,56);
        }
      } else {
        const chainName=i=>t('chain_'+chains[i]);
        names.forEach((name,i)=>label('player_'+i,t('player_line',{name,cash:view.cash[i],wealth:view.wealth[i]}),
          25+i%2*305,99+Math.floor(i/2)*32,15));
        label('bag',t('bag_line',{count:view.bagCount}),25,172,16,'#d3ded0');
        const stock=view.hand??[];
        stock.forEach((i,index)=>{
          const x=61+index*85,y=639;
          tile('hand_'+i,'lone',x,y,coord(i),tool===i);
          if (active && view.phase==='place') target('choose_'+i,x,y,t('tile_label',{tile:coord(i)}),null,55);
        });
        if (active && view.phase==='place' && tool!==null) {
          const choices=view.choices.filter(move=>move.tile===tool);
          const {x,y}=location(tool);
          if (choices.length) target('board_'+tool,x,y,t('tile_label',{tile:coord(tool)}),choices.length===1?choices[0]:null,55);
          if (pending!==null) choices.forEach(move=>control('found_'+move.chain,chainName(move.chain),move));
          control('clear',t('clear'));
        } else if (active && view.phase==='buy') {
          view.choices.forEach(move=>control(move.action==='pass'?'pass':'buy_'+move.chain,
            move.action==='pass'?t('end_turn'):t('buy_button',{chain:chainName(move.chain),price:view.prices[move.chain]}),move));
        }
      }
    }
    const move=active?moves.get(event):null;
    return {scene,local_state:{key,tool,pending},...(move?{make_move:move}:{})};
  },
};
