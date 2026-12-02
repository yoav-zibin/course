const FRENCH = {C:'♣',D:'♦',H:'♥',S:'♠'};
const TYPES = ['junk','ribbon','animal','bright'];
const FLOWERS = ['❋','✾','❀','❧','✿','❁','◇','✦','✽','❉','☂','✵'];
const KIND_MARK = {bright:'●',animal:'◆',ribbon:'▰',junk:'·'};
const KOREAN = {B:'bright',A:'animal',R:'ribbon',P:'junk'};

function renderFishing({v,t,label,card,button,target,active,actor,tap,local,names}) {
  const table=v.table;
  const hand=v.hand;
  const face=value=>value.slice(0,-1)+FRENCH[value[value.length - 1]];
  const maxPage=Math.max(0,Math.ceil(table.length/14)-1);
  if(tap==='fish_previous')local.page=Math.max(0,local.page-1);
  if(tap==='fish_next')local.page=Math.min(maxPage,local.page+1);
  const picked=/^fish_hand_(\w+)$/.exec(tap)?.[1];
  if(active&&picked&&hand.includes(picked)){
    local.card=local.card===picked?null:picked;
    local.cards=[];
    local.builds=[];
  }
  if(tap==='fish_clear'){
    local.card=null;
    local.cards=[];
    local.builds=[];
  }
  const loose=/^fish_loose_(\w+)$/.exec(tap)?.[1];
  const build=/^fish_build_(\d+)$/.exec(tap)?.[1];
  if(active&&local.card&&loose&&table.some(item=>item.card===loose)){
    local.cards=local.cards.includes(loose)?local.cards.filter(value=>value!==loose):[...local.cards,loose];
  }
  if(active&&local.card&&build&&table.some(item=>item.build===+build)){
    local.builds=local.builds.includes(+build)?local.builds.filter(value=>value!==+build):[...local.builds,+build];
  }
  label('floor',t('table_label'),24,146,22);
  label('stock',t('stock',{count:v.stock_count}),464,148,18);
  label('captures',t('captured',{mine:v.captured_counts[0],theirs:v.captured_counts[1]}),24,99,16);
  label('sweeps',t('sweeps',{mine:v.sweeps[0],theirs:v.sweeps[1]}),324,99,16);
  const lo=local.page*14;
  table.slice(lo,lo+14).forEach((item,i)=>{
    const x=53+i%7*91,y=240+Math.floor(i/7)*110;
    const isLoose=item.card!=null,id=isLoose?'fish_loose_'+item.card:'fish_build_'+item.build;
    const enabled=active&&local.card;
    const selected=isLoose?local.cards.includes(item.card):local.builds.includes(item.build);
    const text=isLoose?face(item.card):item.value+(item.multiple?'×':'');
    card(id,text,x,y,isLoose?/[♥♦]/.test(text)?'red':'plain':'build',selected,enabled);
    const title=isLoose?text:t(item.multiple?'build_label_multiple':'build_label',{name:names[item.last],value:item.value});
    if(enabled)target(id,x,y,62,72,title);
    if(!isLoose){
      const shown=item.cards.map(face);
      label('build_contents_'+item.build,shown.slice(0,4).join(' ')+(shown.length>4?' +' +(shown.length-4):''),x-29,y+39,12);
    }
  });
  if(local.page>0)button('fish_previous','‹');
  if(local.page<maxPage)button('fish_next','›');
  if(hand.length)label('hand',t('hand_label'),24,436,22);
  hand.forEach((value,i)=>{
    const x=60+i*95,y=526;
    const text=face(value),id='fish_hand_'+value;
    card(id,text,x,y,/[♥♦]/.test(text)?'red':'plain',local.card===value,active);
    if(active)target(id,x,y,62,72,t('play_card',{card:text}));
  });
  if(v.scores){
    label('final',t('final_score',{mine:v.scores.points[0],theirs:v.scores.points[1]}),24,603,19);
  }
  if(!active||!local.card)return;
  const hands=[[],[]];
  hands[actor]=hand;
  const context={phase:v.phase,to_move:actor,table,hands};
  const cards=local.cards.length?{cards:local.cards}:{};
  const builds=local.builds.length?{builds:local.builds}:{};
  const emit=(id,caption,move)=>{
    if(checkMove(context,actor,move)===null)button(id,caption,move);
  };
  emit('fish_capture',t('capture_button'),{action:'capture',card:local.card,...cards,...builds});
  if(!local.cards.length&&!local.builds.length)emit('fish_trail',t('trail_button'),{action:'trail',card:local.card});
  if(local.builds.length<=1){
    const targetBuild=local.builds.length?{build:local.builds[0]}:{};
    for(let value=2;value<=10;value++){
      const caption=t('build_button')+' · '+value;
      emit('fish_make_'+value,caption,{action:'build',card:local.card,value,...cards,...targetBuild});
    }
  }
  button('fish_clear',t('cancel_button'));
}

function renderFlowers({v,state,t,label,card,button,target,active,tap,local,names,actor}) {
  const koi=BOARD.kind==='koi_koi';
  const floor=koi?v.field:v.floor;
  const hand=koi?v.your_hand:v.hand;
  const moves=active?(koi?v.options:v.board_choices):[];
  const month=value=>koi?Math.floor(value/4)+1:parseInt(value,10);
  const category=value=>koi?TYPES[BOARD.kinds[value]]:KOREAN[value.replace(/^[0-9]+/,'')[0]];
  const monthName=i=>koi?t('months').split('|')[i-1]:t('month_'+i);
  const face=value=>{
    const group=category(value), n=month(value);
    return FLOWERS[n-1]+' '+n+(group==='junk'?'':' '+KIND_MARK[group]);
  };
  const description=value=>monthName(month(value))+' · '+t('kind_'+category(value));
  const handOptions=value=>moves.filter(m=>m.card===value);
  const pick=/^flower_hand_(\w+)$/.exec(tap)?.[1];
  if(active&&pick!=null){
    const value=koi?+pick:pick;
    if(hand.includes(value)&&handOptions(value).length>1)local.card=local.card===value?null:value;
  }
  const current=handOptions(local.card);
  const resolutions=moves.filter(m=>m.action==='resolve');
  const info=koi?v.points:v.scores;
  const capture=koi?v.piles:v.captured;
  const shown=state.status==='over'&&koi?v.scores:info;
  for(const [i,pile] of capture.entries()){
    const x=24+i*327;
    label('player_'+i,t('pile_line',{name:names[i],n:pile.length,pts:shown[i]}),x,101,17,i===actor?'#ffe39f':'#fff0d8');
    TYPES.forEach((kind,j)=>{
      const n=pile.filter(c=>category(c)===kind).length;
      label('count_'+i+'_'+j,KIND_MARK[kind]+' '+n,x+j*72,132,17);
    });
  }
  if(!koi){
    label('stock',t('stock',{count:v.stock_count}),493,168,17);
    if(v.shakes.some(set=>set.length)||v.go_count.some(n=>n))label('goes',t('goes_line',{mine:v.go_count[0],theirs:v.go_count[1]}),24,169,17);
  }else label('stock',t('stock',{count:v.deck_count}),493,168,17);
  label('floor',t('floor_label'),24,200,21);
  const depict=(id,value,x,y,move,selected=false,enabled=false)=>{
    const actionable=Boolean(move||enabled);
    card(id,face(value),x,y,category(value),selected,actionable);
    if(actionable)target(id,x,y,68,72,description(value),move);
  };
  const pageSize=24;
  const maxPage=Math.max(0,Math.ceil(floor.length/pageSize)-1);
  if(tap==='flower_previous')local.page=Math.max(0,local.page-1);
  if(tap==='flower_next')local.page=Math.min(maxPage,local.page+1);
  if(local.page)button('flower_previous','‹');
  if(local.page<maxPage)button('flower_next','›');
  floor.slice(local.page*pageSize,(local.page+1)*pageSize).forEach((value,i)=>{
    const x=55+i%8*81,y=290+Math.floor(i/8)*86;
    const move=current.find(m=>m.take===value)??resolutions.find(m=>m.take===value);
    depict('flower_take_'+value,value,x,y,move);
  });
  if(!koi&&v.flipped){
    label('flip_caption',t('flipped_label'),24,506,17);
    depict('flipped',v.flipped,55,580,null);
  }
  if(hand.length)label('hand',t('hand_label'),v.flipped?156:24,557,20);
  hand.forEach((value,i)=>{
    const count=hand.length>8?10:8;
    const offset=v.flipped?156:23;
    const span=v.flipped?490:629;
    const x=offset+32+i%count*Math.min(79,span/count);
    const y=633+Math.floor(i/count)*78;
    const options=handOptions(value);
    depict('flower_hand_'+value,value,x,y,options.length===1?options[0]:null,
      local.card===value,options.length>1);
  });
  if(!active)return;
  if(current.length>1)label('hint',t('pair_hint',{month:monthName(month(local.card))}),25,713,17);
  for(const m of moves){
    if(m.card!=null||m.take!=null)continue;
    const action=m.action??(m.koi?'koi':'stop');
    const key=koi?action==='koi'?'koi_word':'stop_word':
      action==='resolve'?'continue_button':action+'_button';
    const id=m.month!=null?action+'_'+m.month:action;
    button(id,t(key,{month:m.month==null?'':monthName(m.month)}),m);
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
    const names=state.players.map(p=>Array.from(p.name).slice(0,13).join(''));
    const key=state.move_count+':'+actor;
    const local=previous?.key===key?{...previous}:{key,card:null,cards:[],builds:[],page:0};
    const scene={pieces:[],labels:[],controls:[],targets:[]},choices=new Map();
    const label=(id,text,x,y,font_size=18,color='#f8ebd6')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text)=>scene.pieces.push({id,type,text,board:'main',position:{x,y},actions:[]});
    const card=(id,text,x,y,type,selected=false,enabled=false)=>{
      if(selected||enabled)piece('glow_'+id,selected?'selected':'available',x,y);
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
    const koi=BOARD.kind==='koi_koi';
    const status=state.status==='over'?(v.winner!=null&&v.winner>=0?t('wins',{name:names[v.winner]}):
      t(BOARD.kind==='go_stop'?'drawn':'draw')):active?t('your_move',{name:names[turn]}):
      t('waiting_for',{name:names[turn],names:names[turn]});
    label('title',t('title'),24,14,35);
    label('status',status,24,58,21,'#f5d292');
    (BOARD.kind==='casino'?renderFishing:renderFlowers)({v,state,t,actor,active,tap,local,names,label,piece,card,target,button});
    const move=active?choices.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
