const TAROCK = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz01';
const SUITS = ['♣','♦','♥','♠'];
const PIPS = '⚀⚁⚂⚃⚄⚅';
const BIDS = ['', 'dreier','unterer','oberer','solo'];

function tarockFace(ch) {
  const index=TAROCK.indexOf(ch);
  if(index<22)return index===21?'★':'▲'+(index+1);
  const suit=Math.floor((index-22)/8);
  const ranks=suit===0||suit===3?['7','8','9','10','J','C','Q','K']:['4','3','2','A','J','C','Q','K'];
  return ranks[(index-22)%8]+SUITS[suit];
}

function renderPaiGow({v,t,names,active,label,piece,button,legal}) {
  const faces = text => [...text].map(ch=>BOARD.faces[ch].join('·')).join('  ');
  const row = (id,tiles,x,y,low='') => {
    [...tiles].sort((a,b)=>Number(low.includes(b))-Number(low.includes(a))).forEach((ch,i)=>{
      piece(id+'_'+i,low.includes(ch)?'low':'domino',x+i*53,y,faces(ch));
    });
  };
  for(const [i,wager] of v.wagers.entries()){
    const x=22+i%4*161,y=123+Math.floor(i/4)*92;
    const result=v.results[i];
    label('name_'+i,names[i],x,y,17,i===v.seat?'#efce8b':'#fff0d7');
    label('result_'+i,result?t('bankroll',{n:result.balance,wager}):t('wager',{n:wager}),x,y+25,14);
    if(result)label('net_'+i,t(result.outcome)+' · '+(result.net>0?'+':'')+result.net,x,y+48,15);
    else if(v.committed[i]==='1')label('net_'+i,t('committed'),x,y+48,15);
  }
  if(v.dice.length)label('dice',t('deal',{dice:v.dice.map(n=>PIPS[n-1]).join(' '),box:v.firstBox+1,n:v.retrievedCount}),
    22,307,19);
  if(v.phase==='over'){
    label('bank',t('house'),22,359,22);
    row('bank_tiles',v.bank,51,438,v.bankLow);
    label('bank_low',t('low'),22,493,16);
    label('bank_high',t('high'),129,493,16);
    const r=v.results[v.mine];
    if(r)label('settlement',t('settlement',{net:r.net,fee:r.commission}),339,493,17);
  }
  if(v.ownHand){
    label('hand',t('hand'),22,548,22);
    row('hand_tile',v.ownHand,51,623,v.ownLow);
    if(v.ownLow)label('committed_low',t('own_low',{tiles:faces(v.ownLow)}),256,578,17);
  }
  if(v.phase==='over')for(const [i,hand] of v.visibleHands.entries()){
    if(!hand||i===v.mine)continue;
    const x=23+i%3*219,y=694+Math.floor(i/3)*90;
    label('reveal_name_'+i,names[i],x,y,16);
    row('reveal_'+i,hand,x+24,y+49,v.visibleLows[i]);
  }
  if(active)for(const action of legal){
    const [kind,value]=action.split(':');
    let caption;
    if(kind==='wager')caption=t(kind,{n:value});
    else if(kind==='laja')caption=t(value==='1'?'laja_yes':'laja_no');
    else if(kind==='set')caption=t('set_action',{low:faces(value),high:faces([...v.ownHand].filter(ch=>!value.includes(ch)).join(''))});
    else caption=t(kind);
    button(kind+(value==null?'':'_'+value),caption,{action});
  }
}

function renderTarock({v,t,names,active,label,piece,button,target,tap,local,legal}) {
  const faces=text=>[...text].map(tarockFace).join(' ');
  const bid=t(BIDS[v.bid]||'no_bid');
  const hand=[...v.ownHand].sort((a,b)=>TAROCK.indexOf(a)-TAROCK.indexOf(b));
  const discard=v.phase==='discard';
  const discardChoices=discard?legal.map(action=>action.split(':')[1]):[];
  const nextPick=/^contract_hand_(.)$/.exec(tap)?.[1];
  if(active&&discard&&nextPick&&hand.includes(nextPick)){
    if(local.picked.includes(nextPick))local.picked=local.picked.filter(ch=>ch!==nextPick);
    else if(discardChoices.some(option=>[...local.picked,nextPick].every(ch=>option.includes(ch)))){
      local.picked=[...local.picked,nextPick];
    }
  }
  if(tap==='clear')local.picked=[];
  label('dealer',t('dealer',{player:names[v.dealer],forehand:names[v.forehand]}),23,100,17);
  label('contract',v.bid?t('contract',{player:names[v.bidder],bid,main:v.mainFactor,pagat:v.pagatFactor}):bid,23,129,18);
  for(const [i,score] of v.score.entries()){
    const x=23+i*218;
    label('player_'+i,names[i],x,176,22,i===v.seat?'#efce8b':'#fff0d7');
    label('ledger_'+i,t('ledger',{score,hand:v.handCounts[i],tricks:v.wonCounts[i]}),x,207,14);
  }
  const show=(id,ch,x,y,aria=null,move=null,selected=false)=>{
    if(aria||selected)piece('border_'+id,selected?'selected':'available',x,y);
    const value=tarockFace(ch);
    piece('card_'+id,value.startsWith('▲')||value==='★'?'trump':/[♥♦]/.test(value)?'red':'dark',x,y,value);
    if(aria)target(id,x,y,62,78,aria,move);
  };
  const current=v.trick||v.lastTrick;
  const leader=v.trick?v.leader:v.lastLeader;
  label('trick',v.trick?t('table'):v.lastTrick?t('last_trick',{player:names[v.lastWinner]}):t('table'),23,251,20);
  [...current].forEach((ch,i)=>{
    const x=50+i*68;
    show('trick_'+i,ch,x,328);
    label('trick_name_'+i,names[(leader-i+3)%3],x-26,373,14);
  });
  const visible=v.visibleTalon;
  if(visible){
    label('talon',t('talon'),293,249,18);
    [...visible].forEach((ch,i)=>show('talon_'+i,ch,324+i*61,327));
  }
  if(v.openDiscard)label('open',t('open_discard',{cards:faces(v.openDiscard)}),23,405,16);
  if(v.ownSkat)label('skat',t('own_skat',{cards:faces(v.ownSkat)}),333,405,16);
  if(v.phase==='claim'||v.phase==='over'){
    label('settlement',t('settlement',{points:v.current.points,main:v.current.main,pagat:v.current.pagat}),23,445,17);
    v.claimsProof.forEach((proof,i)=>{if(proof)label('proof_'+i,t('honour_proof',{player:names[i],cards:faces(proof)}),23,476+i*26,15);});
  }
  if(v.history.length){
    label('history',t('history'),23,514,18);
    v.history.forEach((item,i)=>label('history_'+i,t('history_line',{n:i+1,player:names[item.declarer],
      bid:t(BIDS[item.bid]),delta:item.delta.join(' · ')}),23,546+i*24,15));
  }
  if(hand.length)label('hand',t(discard?'p_discard':'hand'),23,632,19);
  hand.forEach((ch,i)=>{
    const x=52+i%9*71,y=704+Math.floor(i/9)*89;
    const canPlay=legal.includes('play:'+ch);
    const selected=local.picked.includes(ch);
    const selectable=discard&&(selected||discardChoices.some(option=>[...local.picked,ch].every(j=>option.includes(j))));
    show('contract_hand_'+ch,ch,x,y,canPlay||selectable?t('card_action',{card:tarockFace(ch)}):null,
      canPlay?{action:'play:'+ch}:null,selected);
  });
  if(!active)return;
  if(local.picked.length){
    button('clear',t('clear'));
    const choice=[...local.picked].sort((a,b)=>TAROCK.indexOf(a)-TAROCK.indexOf(b)).join('');
    if(discardChoices.includes(choice))button('contract_discard',t('discard_submit'),{action:'discard:'+choice});
  }
  legal.forEach(action=>{
    const [kind,value]=action.split(':');
    if(kind==='play'||kind==='discard')return;
    let caption;
    if(kind==='bid')caption=t(kind,{bid:t(BIDS[+value])});
    else if(kind==='hold')caption=t(kind,{bid});
    else if(kind==='take')caption=t(kind,{n:Number(value)+1,cards:faces(v.exposed.slice(+value*3,+value*3+3))});
    else caption=t(value==null?kind:kind+'_'+value,{feature:t(v.announced&2?'main_valat':'main_game')});
    button(kind+(value==null?'':'_'+value),caption,{action});
  });
}

const gameUI={
  reduce(message,previous){
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view,actor=state.acting_for_player_index;
    const active=state.status==='ongoing'&&!state.replay&&actor!=null&&actor===v.seat;
    const words={...WORDS,...state.strings};
    const t=(key,args={})=>(words[key]??key).replace(/\{(\w+)\}/g,(_,name)=>args[name]??'');
    const names=state.players.map(p=>Array.from(p.name).slice(0,13).join(''));
    const legal=active&&v.legal?v.legal.split('|'):[];
    const scene={pieces:[],labels:[],controls:[],targets:[]};
    const tap=event?.type==='tap'?event.id:'';
    const key=state.move_count+':'+actor;
    const local=previous?.key===key?{...previous}:{key,picked:[]};
    const commands=new Map();
    const label=(id,text,x,y,font_size=18,color='#fff0d7')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text)=>scene.pieces.push({id,type,text,board:'main',position:{x,y},actions:[]});
    const button=(id,label,move)=>{
      scene.controls.push({id,label,kind:'button'});
      if(move)commands.set(id,move);
    };
    const target=(id,x,y,width,height,aria_label,move)=>{
      scene.targets.push({id,board:'main',position:{x,y},aria_label,color:'#00000000',
        hit_area:{x:-width/2,y:-height/2,width,height}});
      if(move)commands.set(id,move);
    };
    const pai=BOARD.kind==='pai_gow';
    const phase=t('p_'+v.phase);
    const status=v.phase==='over'?pai?phase:t('winner',{players:v.winners.map(i=>names[i]).join(' · ')}):
      t('status',{player:names[v.seat],phase,n:v.settled});
    label('title',t('title'),23,15,36);
    label('status',status,23,66,20,'#efce8b');
    (pai?renderPaiGow:renderTarock)({v,t,names,active,label,piece,button,target,tap,local,legal});
    const make_move=active?commands.get(tap):null;
    return {scene,local_state:local,...(make_move?{make_move}:{})};
  },
};
