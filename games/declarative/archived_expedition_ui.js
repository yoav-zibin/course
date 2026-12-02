const ROUTES=['yellow','white','red','green','blue'];
const OLD_ROUTES=['red','blue','green','yellow','white'];
const SUITS=['♣','♦','♥','♠'];
const SUIT_NAMES=['clubs','diamonds','hearts','spades'];
const RANKS={11:'J',12:'Q',13:'K',14:'A'};
const cardRank=n=>RANKS[n]??n;

function renderExpedition(ctx) {
  const {v,state,t,label,piece,card,button,target,names,active,actor,tap,local}=ctx;
  const full=BOARD.kind==='lost_cities';
  const phase=v.phase;
  const order=full?ROUTES:OLD_ROUTES;
  const byID=value=>full?{suit:Math.floor(value/12),rank:value%12<3?0:value%12-1}:value;
  const identity=(row,i)=>full?row[i]:row[order[i]];
  const face=value=>{const n=byID(value).rank;return n===0?'×':String(n);};
  const color=value=>order[byID(value).suit];
  const hand=full?v.hand:v.hand.map(c=>({suit:order.indexOf(c.c),rank:c.v}));
  const mine=actor??state.my_player_index??0;
  const top=(route)=>route?.[route.length - 1];
  const board=full?v.routes:v.exps;
  const discard=order.map((_,i)=>full?v.discardTops[i]<0?null:v.discardTops[i]:
    v.discards[order[i]].length?byID({suit:i,rank:v.discards[order[i]][v.discards[order[i]].length - 1].v}):null);
  const pick=/^exp_hand_(\d+)$/.exec(tap);
  if(pick&&active&&phase==='play'&&hand[+pick[1]]!=null){
    local.picked=local.picked===+pick[1]?null:+pick[1];
    local.operation=null;
  }
  if(tap==='exp_clear'){local.picked=null;local.operation=null;}
  const selected=hand[local.picked];
  const suit=selected==null?-1:byID(selected).suit;
  const canPlay=selected!=null&&(full?v.playable.includes(selected):
    byID(selected).rank>(top(identity(board[mine],suit))?.v??0));
  if(phase==='play'&&selected!=null){
    if(tap==='exp_play'&&canPlay)local.operation='play';
    if(tap==='exp_discard')local.operation='discard';
  }
  const styled=(id,v,x,y,aria,move)=>card(id,face(v),x,y,color(v),aria,move);
  const scores=full?v.scores:v.scores??v.exps.map(exp=>Object.values(exp).reduce((n,r)=>
    n+(r.length?r.reduce((a,c)=>a+c.v,0)-20:0),0));
  label('score',t('score')+' · '+scores.join(' / '),24,99,19);
  if(full)label('round',t('round',{n:v.round,round:v.round}),490,101,18);
  const info=(player,i)=>{
    const set=identity(board[player],i);
    const ranks=set.map(value=>full?face(value):value.v).join(' ');
    const points=full?v.routeScores[player][i]:set.length?set.reduce((s,c)=>s+c.v,0)-20:0;
    return {ranks,points};
  };
  const changed=m=>{
    if(!full)return m===-1?{kind:'draw',source:'deck'}:{kind:'draw',source:order[m]};
    if(phase==='draw')return {type:'draw',pile:m};
    return {type:'turn',operation:local.operation,card:selected,pile:m};
  };
  const drawing=active&&(phase==='draw'||full&&local.operation);
  const canDraw=(i)=>drawing&&(full?
    phase==='draw'?v.drawPiles.includes(i):i===-1||discard[i]!=null&&(local.operation!=='discard'||i!==suit):
    i===-1?v.deckCount>0:discard[i]!=null&&v.lastDiscard!==order[i]);
  for(const [player,name] of names.entries()){
    const y=player===0?144:421;
    label('name_'+player,name,25,y,21,player===mine?'#f8d993':'#fff0d8');
    for(let i=0;i<5;i++){
      const x=72+i*134,{ranks,points}=info(player,i);
      piece('column_'+player+'_'+i,'pane_'+order[i],x,y+68);
      label('path_'+player+'_'+i,ranks||'—',x-49,y+46,14,'#273b42');
      label('points_'+player+'_'+i,String(points),x-8,y+81,17,'#273b42');
    }
  }
  label('discard_row',t('discards'),25,270,18);
  for(let i=0;i<5;i++){
    const x=72+i*134, name=t(order[i]).split('·')[0].trim();
    label('color_'+i,name,x-43,307,15);
    const move=canDraw(i)?changed(i):null;
    const display=discard[i];
    const caption=t('draw_discard',{color:name,card:display!=null?name+' '+face(display):name});
    if(display!=null)styled('exp_draw_'+i,display,x,362,caption,move);
    else piece('empty_'+i,'empty_card',x,362,'◇');
    if(display!=null&&move)target('exp_draw_'+i,x,362,61,68,caption,move);
  }
  if(hand.length)label('hand',t('hand'),25,555,20);
  hand.forEach((value,i)=>{
    const x=58+i*80,y=623;
    if(local.picked===i)piece('hand_selected_'+i,'selected',x,y);
    styled('exp_hand_'+i,value,x,y);
    if(active&&phase==='play')target('exp_hand_'+i,x,y,61,68,t(color(value))+' '+face(value));
  });
  const count=full?v.drawCount:v.deckCount;
  if(count!=null)label('stock',t(full?'draw_count':'deck_count',{count,n:count}),25,686,17);
  else if(full)label('stock',t('draw_hidden'),25,686,17);
  if(full)v.ledger.forEach(([a,b],i)=>label('ledger_'+i,t('round_score',{round:i+1,a,b}),343,685+i*25,16));
  if(canDraw(-1))button('exp_draw_deck',t('draw_deck'),changed(-1));
  if(!active)return;
  if(full&&(phase==='start'||phase==='count')){
    v.actions.forEach((move,i)=>{
      const caption=move.type==='starter'?t('starts',{name:names[move.seat]}):t(move.accept?'count_accept':'count_decline');
      button('exp_prompt_'+i,caption,move);
    });
  }
  if(full&&phase==='play'&&v.canCount)button('exp_count',t('count_request'),{type:'count_request'});
  if(phase==='play'&&selected!=null){
    const draft=(dest)=>full?null:{kind:'play',handIndex:local.picked,dest,color:order[suit]};
    if(canPlay)button('exp_play',t('play',{card:face(selected)}),draft('exp'));
    button('exp_discard',t('discard',{card:face(selected)}),draft('discard'));
    button('exp_clear','×');
  }
  if(full&&local.operation){
    const text=t(local.operation==='play'?'play':'discard',{card:face(selected)});
    label('draft',text+'  →  '+t('draw_phase'),24,760,17,'#f2d98e');
  }
}

function renderCinch(ctx) {
  const {v,t,label,card,button,target,names,active,tap,local}=ctx;
  const display=value=>cardRank(value%13+2)+SUITS[Math.floor(value/13)];
  const isRed=value=>[1,2].includes(Math.floor(value/13));
  const show=(id,val,x,y,selected=false,touch=false)=>{
    card(id,display(val),x,y,isRed(val)?'red_card':'dark_card',null,null,selected);
    if(touch)target(id,x,y,61,68,display(val));
  };
  const playing=v.phase==='play', filling=v.phase==='fill';
  const hit=/^cinch_(top|pick|bury)_(\d+)$/.exec(tap);
  if(active&&hit){
    const value=+hit[2];
    if(hit[1]==='top'&&v.legalTops.includes(value)){
      local.top=value;
      local.cards=[];
    }else if(hit[1]==='pick'&&v.dealerPool.includes(value)){
      if(local.cards.includes(value))local.cards=local.cards.filter(c=>c!==value);
      else if(local.cards.length<v.dealerCount)local.cards=[...local.cards,value];
    }else if(hit[1]==='bury'&&v.burialCandidates.includes(value)&&value!==local.top){
      if(local.cards.includes(value))local.cards=local.cards.filter(c=>c!==value);
      else if(local.cards.length<v.burialCount)local.cards=[...local.cards,value];
    }
  }
  if(tap==='cinch_clear'){local.top=null;local.cards=[];}
  const suit=v.trump>=0?t(SUIT_NAMES[v.trump]):'';
  const header=t('deal',{n:v.deal,deal:v.deal,number:v.deal});
  label('round',header+'  ·  '+t('tricks',{count:v.tricks,n:v.tricks}),24,98,20);
  label('bid',v.bid?t('contract',{leader:names[v.bidder],name:names[v.bidder],bid:v.bid,trump:suit}):t('no_contract'),24,129,18);
  for(const [i,name] of names.entries()){
    const x=24+165*i;
    label('player_'+i,name,x,190,18,i===v.active?'#ffe099':'#fff0d8');
    label('total_'+i,(i%2?'● ':'◆ ')+v.scores[i%2]+'  ·  '+v.handCounts[i],x,221,16);
  }
  const table=v.table.length?v.table:v.lastTrick;
  if(table.length){
    label('table',v.table.length?t('played'):t('last_trick'),24,274,20);
    table.forEach((play,i)=>{
      show('played_'+i,play.top,66+i*164,351);
      if(play.buried.length)label('bury_count_'+i,play.buried.map(display).join(' '),25+i*164,389,14);
    });
  }
  if(filling&&active)label('fill',t('select_fill',{count:v.dealerCount,n:v.dealerCount}),24,446,19);
  if(playing&&active&&v.burialCount)label('fill',
    t(local.top==null?'select_top':'select_buried',{count:v.burialCount}),24,446,19);
  const pool=filling&&active?v.dealerPool:v.hand;
  if(pool.length)label('hand',t('your_hand'),24,481,21);
  pool.forEach((value,i)=>{
    const x=49+i%9*72,y=553+Math.floor(i/9)*82;
    if(filling&&active)show('cinch_pick_'+value,value,x,y,local.cards.includes(value));
    else {
      const canBury=active&&playing&&local.top!=null&&value!==local.top&&v.burialCandidates.includes(value);
      const canTop=active&&playing&&v.legalTops.includes(value)&&local.top==null;
      show('cinch_card_'+value,value,x,y,local.top===value||local.cards.includes(value));
      if(canTop)target('cinch_top_'+value,x,y,61,68,display(value),v.burialCount?null:{type:'play',top:value,buried:[]});
      if(canBury)target('cinch_bury_'+value,x,y,61,68,display(value));
    }
    if(filling&&active)target('cinch_pick_'+value,x,y,61,68,display(value));
  });
  if(!active)return;
  if(filling&&local.cards.length===v.dealerCount)button('cinch_confirm',t('confirm'),{type:'take',cards:local.cards});
  if(playing&&local.top!=null&&local.cards.length===v.burialCount){
    button('cinch_confirm',t('confirm'),{type:'play',top:local.top,buried:local.cards});
  }
  if(local.cards.length||local.top!=null)button('cinch_clear','×');
  if(!playing&&!filling)for(const move of v.actions){
    if(move.type==='pass')button('pass',t('pass'),move);
    if(move.type==='bid')button('bid_'+move.value,t('bid',{n:move.value,bid:move.value,value:move.value}),move);
    if(move.type==='trump')button('trump_'+move.suit,t('choose_trump',{suit:t(SUIT_NAMES[move.suit])}),move);
  }
}

const gameUI={
  reduce(message,previous){
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view,actor=state.acting_for_player_index,turn=state.turn_of_player_indices?.[0];
    const active=state.status==='ongoing'&&!state.replay&&actor!=null&&actor===turn;
    const tap=event?.type==='tap'?event.id:'';
    const strings={...WORDS,...state.strings};
    const t=(key,args={})=>(strings[key]??key).replace(/\{(\w+)\}/g,(_,name)=>args[name]??'');
    const names=state.players.map(p=>Array.from(p.name).slice(0,14).join(''));
    const key=state.move_count+':'+actor;
    const local=previous?.key===key?{...previous}:{key,picked:null,operation:null,top:null,cards:[]};
    const scene={pieces:[],labels:[],controls:[],targets:[]},choices=new Map();
    const label=(id,text,x,y,font_size=18,color='#fff0d8')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text)=>scene.pieces.push({id,type,text,board:'main',position:{x,y},actions:[]});
    const card=(id,text,x,y,type,aria,move,selected=false)=>{
      if(selected||move)piece('glow_'+id,selected?'selected':'available',x,y);
      piece('card_'+id,type,x,y,text);
    };
    const target=(id,x,y,width,height,aria_label,move)=>{
      scene.targets.push({id,board:'main',position:{x,y},aria_label,color:'#00000000',
        hit_area:{x:-width/2,y:-height/2,width,height}});
      if(move)choices.set(id,move);
    };
    const button=(id,label,move)=>{
      scene.controls.push({id,label,kind:'button'});
      if(move)choices.set(id,move);
    };
    const cinch=BOARD.kind==='cinch';
    const name=names[turn];
    const phase=t(v.phase+'_phase');
    const wins=cinch?t('wins',{team:names.filter((_,i)=>i%2===v.winner).join(' · ')}):
      v.winner>=0?t('wins',{name:names[v.winner]}):t('tie');
    const status=state.status==='over'?wins:active?t(cinch?'active':'turn',{name,phase}):t('waiting',{name});
    label('title',t('title'),24,13,35);
    label('status',status,24,62,20,'#f1d498');
    (cinch?renderCinch:renderExpedition)({v,state,t,actor,active,tap,local,names,scene,label,piece,card,target,button});
    const move=active?choices.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
