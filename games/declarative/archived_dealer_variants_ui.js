const SUIT = {C:'♣',D:'♦',H:'♥',S:'♠'};
const FACE = {1:'A',11:'J',12:'Q',13:'K'};
const face = card => card==null?'◇':typeof card==='string'?card.slice(0,-1)+SUIT[card[card.length - 1]]:
  (FACE[card.r]??card.r)+SUIT[card.s];
const strength = cards => {
  let total=cards.reduce((s,c)=>s+(c.r===1?11:Math.min(c.r,10)),0);
  for(const c of cards)if(c.r===1&&total>21)total-=10;
  return total;
};

function blackjack(ctx) {
  const {v,t,state,active,actor,names,label,button,card,local,event,scene}=ctx;
  const round=v.round;
  const stake=v.chips[actor]??0;
  const shown=v.customNames.map((name,i)=>name||names[i]);
  const splitHands=v.hands[actor??state.my_player_index]??[];
  const current=v.hands[v.curP]?.[v.curH];
  label('round',t('round',{n:round}),24,106,21);
  label('stock',t('stock',{n:v.deckCount}),372,106,18);
  label('dealer',t('dealer'),24,157,24);
  if(v.dealer.length&&!v.holeHidden)label('dealer_value',t('total',{n:strength(v.dealer)}),400,163,18);
  const dealers=v.holeHidden?[...v.dealer,null]:v.dealer;
  const spread=(id,values,x,y,span)=>{
    const delta=Math.min(62,span/Math.max(1,values.length-1));
    values.forEach((value,i)=>card(id+'_'+i,value,x+i*delta,y));
  };
  spread('dealer',dealers,54,243,535);
  v.chips.forEach((chips,i)=>{
    const y=326+i*149;
    label('slot_'+i,t('wallet',{name:shown[i],n:chips}),24,y,20,i===v.curP?'#ffd39f':'#fff0d9');
    const hands=v.hands[i];
    if(!hands.length&&v.pendingBets[i])label('wager_'+i,t('wager',{n:v.pendingBets[i]}),351,y+2,17);
    hands.forEach((hand,j)=>{
      const focus=v.phase==='play'&&v.curP===i&&v.curH===j;
      const x=24+j*155;
      if(focus) label('hand_turn_'+i+'_'+j,'▶',x,y+30,16,'#ffd59b');
      label('hand_total_'+i+'_'+j,t('total',{n:strength(hand.cards)})+' · '+hand.bet,x+18,y+28,15);
      spread('hand_'+i+'_'+j,hand.cards,x+30,y+96,105);
    });
    if(v.results[i])label('result_'+i,v.results[i],24,y+123,15,'#cfe4cf');
  });
  if(!active)return;
  if(v.phase==='setup'){
    if(event?.type==='change'&&/^seat_name_[0-2]$/.test(event.id)&&typeof event.value==='string'){
      const seat=+event.id[event.id.length - 1];
      local.names=[...local.names];
      while(local.names.length<=seat)local.names.push('');
      local.names[seat]=Array.from(event.value).slice(0,12).join('');
    }
    names.forEach((name,i)=>scene.controls.push({id:'seat_name_'+i,kind:'text',
      label:name,value:local.names[i]??''}));
    button('one_deck',t('one_deck'),{kind:'start',names:local.names,six:false});
    button('six_decks',t('six_decks'),{kind:'start',names:local.names,six:true});
  }else if(v.phase==='betting'){
    const min=Math.min(10,stake);
    if(event?.type==='change'&&event.id==='amount'&&Number.isFinite(event.value)){
      local.amount=Math.max(min,Math.min(stake,Math.floor(event.value)));
    }
    const value=local.amount??min;
    scene.controls.push({id:'amount',kind:'number',label:t('amount'),value,min,max:stake,step:1});
    button('bet',t('wager',{n:value}),{kind:'bet',amount:value});
    for(const amount of [10,25,50,100]){
      if(amount>=min&&amount<=stake&&amount!==value)button('bet_'+amount,t('wager',{n:amount}),{kind:'bet',amount});
    }
  }else if(v.phase==='play'&&current){
    button('hit',t('hit'),{kind:'hit'});
    button('stand',t('stand'),{kind:'stand'});
    if(current.cards.length===2&&stake>=current.bet){
      button('double',t('double'),{kind:'double'});
      if(splitHands.length<4&&current.cards[0].r===current.cards[1].r)button('split',t('split'),{kind:'split'});
    }
  }else if(v.phase==='roundOver')button('next',t('next'),{kind:'next'});
}

function truco(ctx) {
  const {v,t,active,actor,names,label,button,card}=ctx;
  const ranks=['4','5','6','7','Q','J','K','A','2','3'];
  const trump=ranks[(ranks.indexOf(v.turned.slice(0,-1))+1)%10];
  label('round',t('round',{n:v.hand_no})+'    '+t('worth',{n:v.value}),24,105,20);
  label('scores',t('score',{a:v.scores[0],b:v.scores[1]}),374,105,20);
  for(const [i,count] of v.hand_counts.entries()){
    const x=24+i*164;
    label('seat_'+i,names[i],x,161,20,i===v.turn_seat?'#f5cf91':'#fff0d9');
    label('count_'+i,t('cards',{n:count}),x,189,16);
  }
  label('turned',t('trump',{rank:trump}),24,241,19);
  card('turned',v.turned,54,320);
  const played=v.trick.length?v.trick:v.last_trick?.plays??[];
  label('trick',t(v.trick.length?'trick':'last_trick'),169,241,20);
  played.forEach((play,i)=>{
    card('trick_'+i,play.card,211+i*109,320);
    label('played_'+i,names[play.seat],181+i*109,374,16);
  });
  const events=v.tricks.map(trick=>trick.side===-1?'—':(trick.side===0?'◆':'●')).join('  ');
  if(events)label('tricks',events,27,413,19);
  if(v.last_hand){
    label('hand_summary',v.last_hand.side==null?t('tied_hand'):t('last_hand',{side:v.last_hand.side+1,n:v.last_hand.points}),24,448,16);
  }
  if(v.raise)label('challenge',t('challenge',{name:names[v.raise.caller],n:v.raise.to}),24,482,19,'#ffd49b');
  if(v.hand.length){
    label('hand',t('hand'),24,532,21);
    v.hand.forEach((value,i)=>card('play_'+value,value,60+i*81,609,active&&!v.raise?{type:'play',card:value}:null));
  }
  if(!active)return;
  if(v.raise?.answerer===actor){
    button('accept',t('accept',{n:v.raise.to}),{type:'accept'});
    button('run',t('run'),{type:'run'});
    if(v.raise.to<12)button('raise',t('raise'),{type:'raise'});
  }else if(v.can_raise)button('raise',t('raise'),{type:'raise'});
}

const gameUI = {
  reduce(message,previous) {
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view,actor=state.acting_for_player_index;
    const turns=state.turn_of_player_indices??[],turn=turns[0];
    const active=state.status==='ongoing'&&!state.replay&&actor!=null&&turns.includes(actor);
    const names=state.players.map(p=>Array.from(p.name).slice(0,13).join(''));
    const strings={...WORDS,...state.strings};
    const t=(key,args={})=>(strings[key]??key).replace(/\{(\w+)\}/g,(_,n)=>args[n]??'');
    const key=state.move_count+':'+actor;
    const local=previous?.key===key?{...previous}:{key,names:[],amount:null};
    const tap=event?.type==='tap'?event.id:'';
    const scene={pieces:[],labels:[],controls:[],targets:[]},moves=new Map();
    const label=(id,text,x,y,font_size=18,color='#fff0d9')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text)=>scene.pieces.push({id,type,board:'main',position:{x,y},text,actions:[]});
    const card=(id,value,x,y,move)=>{
      const shown=face(value);
      if(move)piece('edge_'+id,'available',x,y);
      piece('card_'+id,!value?'back':/[♥♦]/.test(shown)?'red':'dark',x,y,shown);
      if(move){
        scene.targets.push({id,board:'main',position:{x,y},color:'#00000000',aria_label:shown,hit_area:{x:-30,y:-38,width:60,height:76}});
        moves.set(id,move);
      }
    };
    const button=(id,label,move)=>{scene.controls.push({id,kind:'button',label});moves.set(id,move);};
    const isTruco=BOARD.kind==='brazilian_truco';
    const over=state.status==='over';
    const leader=names.map((name,i)=>({name,score:v.chips?.[i]})).filter(p=>p.score===Math.max(...(v.chips??[])));
    const scores=v.chips??[];
    const terminal=isTruco?t(v.winner==null?'draw':'team_win',{side:v.winner+1}):scores.length===1?
      t(scores[0]===1000?'draw':scores[0]>1000?'profit':'deficit',{n:Math.abs(scores[0]-1000)}):
      leader.length===1?t('wins',{name:leader[0].name}):t('draw');
    const status=over?terminal:active?t('your_turn'):
      t('waiting',{name:names[turn]});
    label('title',t('title'),24,14,35);
    label('status',status,24,64,21,'#f6ce94');
    (isTruco?truco:blackjack)({v,t,state,active,actor,names,label,button,card,local,event,scene});
    const move=active?moves.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
