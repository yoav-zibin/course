const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const mode = BOARD.mode;
    const qin = mode === 'qin';
    const keltis = mode === 'keltis';
    const pit = mode === 'pit';
    const seat = qin ? view.to_move : view.seat;
    const active = state.status === 'ongoing' && !state.replay && state.acting_for_player_index === seat;
    const over = state.status === 'over' || view.winner != null || view.draw || view.winners?.length;
    const key = state.move_count + ':' + seat;
    let selected = active && previous?.key === key ? previous.selected : null;
    let rot = active && previous?.key === key ? previous.rot : 0;
    const pick = /^select_(\d+)$/.exec(event);
    if (active && pick) {
      const choice = Number(pick[1]);
      selected = selected===choice ? null : choice;
      rot = 0;
    }
    if (event==='clear') selected=null;
    if (active && qin && event==='turn_tile') rot=(rot+1)%4;
    const strings = {...WORDS,...state.strings};
    const t = (key,args={}) => strings[key].replace(/\{(\w+)\}/g,(_,name)=>args[name] ?? '');
    const names = state.players.map(player=>Array.from(player.name).slice(0,15).join(''));
    const scene = {labels:[],pieces:[],targets:[],controls:[]};
    const moves = new Map();
    const label=(id,text,x,y,font_size,color='#f5ecde')=>scene.labels.push({id,text,x,y,font_size,color});
    const position = (x,y) => ({x,y});
    const piece=(id,type,x,y,text,selected=false)=>scene.pieces.push({
      id,type,board:'main',position:position(x,y),text,selected,
    });
    const target=(id,x,y,aria_label,move,size=45,preview)=> {
      scene.targets.push({id,board:'main',position:position(x,y),aria_label,color:'#f8df8b68',
        hit_area:{x:-size/2,y:-size/2,width:size,height:size},...(preview?{preview}:{})});
      if (move) moves.set(id,move);
    };
    const control=(id,label,move)=> {
      scene.controls.push({id,label,kind:'button'});
      if (move) moves.set(id,move);
    };
    const winnerNames = view.winners?.map(i=>names[i]).join(' · ') || (view.winner == null ? '' : names[view.winner]);
    const status = over ? (winnerNames ? t(qin?'wins':'winners',{names:winnerNames,name:winnerNames}):
      t('board_draw')) : t(qin ? active?'your_move':'waiting_for' : 'turn',{name:names[seat]});
    label('title',t('title'),25,17,33);
    label('status',status,25,60,18,'#c0ded1');
    const labels = ['♣','◆','♠','●','✦','▲','▣','✚'];
    if (qin) {
      const hand = view.my_hand ?? [];
      const terrain = BOARD.villages.flat();
      const centers = i => ({x:49+i%12*49,y:202+Math.floor(i/12)*47});
      names.forEach((name,i)=>label('player_'+i,t('stats_line',
        {left:view.left[i],placed:view.placed[i],tiles:view.hand_counts[i]}),25+i*302,102,15,BOARD.ink[i]));
      names.forEach((name,i)=>label('name_'+i,name,25+i*302,82,16,BOARD.ink[i]));
      label('stock',t('deck_moves_line',{deck:view.deck,move:view.moves}),26,139,16,'#c0ded1');
      for (const [i,c] of view.cells.entries()) {
        const {x,y}=centers(i);
        const town = terrain.includes(i);
        const owner = view.own[i];
        const icon = view.pg[i] ? (view.pg[i]===2?'♜':'♟') : town ? '⌂' : '';
        piece('land_'+i,c>=0?'region_'+c:town?'village':'field',x,y,icon);
        if (owner>=0 && view.pg[i]) piece('claim_'+i,'owner_'+owner,x+11,y-11,'');
      }
      let options=[];
      if (active && selected!==null) {
        const twin = hand.indexOf(hand[selected]);
        options=view.options.filter(move=>move.tile===twin&&move.rot===rot);
        for (const option of options) {
          const a=centers(option.at),b=centers(option.at+[1,12,-1,-12][rot]);
          const paint=BOARD.colors[hand[selected]];
          const preview=[{position:a,color:BOARD.regions[paint[0]]},{position:b,color:BOARD.regions[paint[1]]}];
          target('place_'+option.at,a.x,a.y,t('cell_grass',{n:option.at+1}),{...option,tile:selected},43,preview);
        }
      }
      hand.forEach((code,i)=>{
        const [a,b]=BOARD.colors[code],x=84+i*178,y=731;
        const n=selected===i;
        const [dx,dy]=n?[[26,0],[0,26],[-26,0],[0,-26]][rot]:[26,0];
        piece('tile_a_'+i,'region_'+a,x-dx,y-dy,'',n);
        piece('tile_b_'+i,'region_'+b,x+dx,y+dy,'',n);
        if (active) target('select_'+i,x,y,t('tile_'+BOARD.codes[code]),null,95);
      });
      if (active && selected!==null) control('turn_tile',t('turn_button'));
      if (active && selected!==null) control('clear',t('back_button'));
    } else if (keltis) {
      names.forEach((name,i)=>{
        const x=27+(i%2)*309,y=110+Math.floor(i/2)*149;
        label('player_'+i,name,x,y,18,i===seat?'#ffdc8f':'#f5ecde');
        for (let c=0;c<5;c++) {
          const last = view.last[i][c],mark=view.paths[i][c],dir=view.dir[i][c];
          piece('track_'+i+'_'+c,'color_'+c,x+27+c*57,y+64,String(mark),view.double[i]===c);
          if (last>=0) label('number_'+i+'_'+c,String(last)+(dir>0?'↑':dir<0?'↓':''),x+15+c*57,y+96,14,'#c0ded1');
        }
      });
      const hand=view.hand;
      hand.forEach((card,i)=>{
        const color=Math.floor(card/11)%5,rank=card%11,x=48+i*77,y=476;
        piece('hand_'+i,'color_'+color,x,y,String(rank),selected===card);
        if (active) target('select_'+card,x,y,t('card_choice',{card:labels[color]+rank}),null,57);
      });
      if (active && selected!==null) {
        const color=Math.floor(selected/11)%5,rank=selected%11;
        const card=labels[color]+rank;
        if (view.choices.some(move=>move.play===selected)) control('play',t('play_card',{card}),{play:selected});
        if (view.choices.some(move=>move.discard===selected)) control('discard',t('discard',{card}),{discard:selected});
      }
    } else if (pit) {
      names.forEach((name,i)=>{
        const x=25+i%3*207,y=115+Math.floor(i/3)*48;
        label('player_'+i,name+' · '+view.scores[i],x,y,16);
        if (view.offers[i]) label('offer_'+i,t('offer_count',{n:view.offers[i]}),x,y+22,15,'#c0ded1');
      });
      const commodities=['◆','●','■','▲','✦','✚','⬟','⬢'];
      view.hand.forEach((count,c)=>{
        const x=52+c%8*76,y=313;
        piece('commodity_'+c,'color_'+c,x,y,commodities[c]+' '+count,selected===c);
        if (active && view.choices.some(move=>move.c===c)) target('select_'+c,x,y,
          t('commodity',{n:c+1,count}),null,62);
      });
      if (active) for (const option of view.choices) {
        if (option.corner) control('corner',t('corner'),option);
        else if (option.c===selected) {
          const suffix=option.target===undefined?'offer':option.target;
          control('trade_'+option.count+'_'+suffix,option.target===undefined ?
            t('offer_count',{n:option.count}):t('accept_offer',{name:names[option.target],n:option.count}),option);
        }
      }
    } else {
      names.forEach((name,i)=>label('player_'+i,name+' · '+t('cards',{cards:view.counts[i]}),
        25+i%3*205,109+Math.floor(i/3)*38,16));
      const ranks=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
      const suits=['♣','♦','♥','♠'];
      if (view.need>=0) label('follow',t('follow_rank',{rank:ranks[view.need]}),25,206,19,'#f8d395');
      view.hand.forEach((card,i)=>{
        const x=45+i%10*60,y=301+Math.floor(i/10)*72;
        const suit=Math.floor(card/13),face=card===52?'☄':ranks[card%13]+suits[suit];
        piece('card_'+i,card===52?'special':suit===1||suit===2?'red':'standard',x,y,face);
        if (active && view.choices.some(move=>move.card===card)) target('card_move_'+card,x,y,t('play_card',{card:face}),{card},49);
      });
      if (active) for (const move of view.choices) {
        if (move.group!==undefined) control('group_'+move.group,t('play_group',{rank:ranks[move.group]}),move);
        if (move.pass) control('pass',t('pass'),move);
      }
    }
    const move=active && !over ? moves.get(event):null;
    return {scene,local_state:{key,selected,rot},...(move?{make_move:move}:{})};
  },
};
