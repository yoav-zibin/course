const PORTRAITS = ['♫','♬','✦','☂','◈','❧','❀'];
const TREASURE = {AN:'⚓',CA:'✸',CH:'▣',KE:'⚿',SW:'⚔',HO:'↪',OR:'◉',MA:'✥',ME:'♒',KR:'✳'};
const ORIGAMI = {crab:'♋',boat:'◭',fish:'◃',swimmer:'♒',shark:'◤',mermaid:'♧',
  shell:'◔',octopus:'✺',penguin:'◆',sailor:'⚑',lighthouse:'♜',shoal:'◂',colony:'❖',captain:'✧'};
const BALLOON_COLORS = ['gray','blue','green','yellow','red'];
const split = list => list ? list.split(',') : [];
const short = name => Array.from(name ?? '').slice(0,13).join('');

function renderPirates(ctx) {
  const {v,t,label,card,button,names,active,actor}=ctx;
  const face = id => TREASURE[id.slice(0,2)] + ' ' + id.slice(2);
  const title = id => t('card_label',{suit:t('suit_'+id.slice(0,2)),value:id.slice(2)});
  const loot = (id,value,x,y,move)=>card(id,face(value),x,y,'parchment',title(value),move);
  label('stock',t('deck_count',{count:v.deck_count})+'    '+t('discard_count',{count:v.discard_count}),23,99);
  label('row',t('row_label'),23,153,21);
  v.row.forEach((id,i)=>loot('row_'+i,id,49+i*63,218));
  for(const [i,bank] of v.banks.entries()){
    const x=23+i*324;
    label('bank_'+i,names[i]+' · '+v.scores[i],x,278,21);
    const tops=new Map();
    for(const id of bank){
      const suit=id.slice(0,2);
      if(!tops.has(suit)||tops.get(suit)<id)tops.set(suit,id);
    }
    Array.from(tops.values()).forEach((id,j)=>loot('bank_'+i+'_'+j,id,x+29+j%5*58,337+Math.floor(j/5)*73));
  }
  if(v.last){
    const {kind,player,count,kept,bonus}=v.last;
    const key=kind==='bank'?(bonus?'last_bank_bonus':'last_bank'):(kept?'last_bust_kept':'last_bust');
    label('result',t(key,{name:names[player],count,kept,bonus,lost:count-kept}),23,461,16);
  }
  if(v.peek)label('peek',t('peek_note',{card:title(v.peek)}),23,486,17);
  if(v.kraken_owed)label('kraken',t('kraken_note',{count:v.kraken_owed}),23,510,17);
  if(!active)return;
  if(v.phase==='choose'){
    label('choice',t('choice_'+v.choice_kind,{name:names[1-actor]}),23,537,17);
    v.offers.forEach((id,i)=>loot('choose_'+id,id,52+i*61,605,{action:'choose',card:id}));
  }else{
    if(v.deck_count)button('flip',t('flip_button'),{action:'flip'});
    if(v.row.length&&(!v.kraken_owed||!v.deck_count))button('bank',t('bank_button'),{action:'bank'});
  }
}

function renderBalloons(ctx) {
  const {v,t,label,card,button,target,piece,names,active,actor,tap,local}=ctx;
  const {picked}=local;
  const hand=split(v.my_hand);
  const options=active?v.board_options:[];
  const playable=options.filter(o=>o.card);
  const show=(id,value,x,y,interactive=false,selected=false)=>{
    const [color,n]=value.split('-');
    card(id,n,x,y,color,t('card_label',{color:t('color_'+color),value:n}),interactive?true:null,selected);
  };
  const hit=/^tactical_hand_(\d+)$/.exec(tap);
  if(active&&hit){
    const i=+hit[1];
    if(hand[i]&&(v.must_exchange||playable.some(o=>o.card===hand[i]))){
      if(v.must_exchange){
        if(picked.includes(i))local.picked=picked.filter(j=>j!==i);
        else if(picked.length<4)local.picked=[...picked,i];
      }else local.picked=picked.includes(i)?[]:[i];
    }
  }
  label('supply',t('deck_info',{deck:v.deck_count,discards:v.discard_count,bag:v.bag_count}),23,94);
  for(const [i,cubes] of v.cubes.entries()){
    label('name_'+i,names[i],23+i*326,126,19);
    cubes.forEach((n,j)=>{
      const x=47+i*326+j*55;
      piece('cube_'+i+'_'+j,BALLOON_COLORS[j],x,167,v.trophies[i][j]?'★':'');
      label('cube_n_'+i+'_'+j,String(n),x-5,204,16);
    });
  }
  for(const [i,tile] of v.tiles.entries()){
    const x=23+i*165;
    if(!tile){
      label('removed_'+i,'—',x+60,326,24);
      continue;
    }
    const terrain=tile.terrain;
    label('hop_'+i,t('hop_info',{n:tile.n}),x,247,20);
    piece('terrain_'+i,terrain,x+66,309,terrain==='mountain'?'▲':'◇');
    label('terrain_label_'+i,t('terrain_word_'+terrain),x,353,17);
    tile.cubes.forEach((color,j)=>piece('prize_'+i+'_'+j,'chip_'+color,x+18+j*31,397));
    tile.sides.forEach((side,j)=>{
      const cards=split(side);
      const sum=cards.reduce((total,id)=>total+Number(id.split('-')[1]),0);
      const y=438+j*57;
      const option=playable.find(o=>o.card===hand[local.picked[0]]&&o.tile===i&&o.side===j);
      if(option)piece('available_'+i+'_'+j,'placement',x+65,y+20);
      label('side_'+i+'_'+j,names[j]+' · '+sum,x,y,16,option?'#203a42':'#fff2dd');
      cards.forEach((id,k)=>{
        const [color,n]=id.split('-');
        piece('placed_'+i+'_'+j+'_'+k,'chip_'+color,x+15+k*32,y+31,n);
      });
      if(option)target('place_'+i+'_'+j,x+65,y+21,150,51,names[j]+' · '+t('hop_info',{n:tile.n}),option);
    });
  }
  if(v.last_hop){
    const h=v.last_hop;
    label('last_hop',t('last_hop',{name:names[h.winner],tile:h.tile,terrain:t('terrain_word_'+h.terrain),
      sum0:h.sums[0],sum1:h.sums[1],cubes:h.cubes.map(c=>t('color_'+c)).join(', ')}),23,557,15);
  }
  if(hand.length)label('hand',t('your_hand'),23,587,18);
  hand.forEach((id,i)=>show('tactical_hand_'+i,id,53+i*72,646,
    active&&(v.must_exchange||playable.some(o=>o.card===id)),local.picked.includes(i)));
  if(active&&v.must_exchange&&local.picked.length){
    button('tactical_submit',t('exchange_button',{count:local.picked.length}),{exchange:local.picked.map(i=>hand[i])});
  }
  for(const move of options){
    if(move.pass)button('pass',t('pass_button'),move);
    if(move.claim)button('claim_'+move.claim,t(move.trade?'claim_trade_button':'claim_button',{color:t('color_'+move.claim)}),move);
  }
}

function renderGeishas(ctx) {
  const {v,t,label,card,button,piece,names,active,actor,tap,local}=ctx;
  const actions=['secret','tradeoff','gift','competition'];
  const hand=v.my_hand;
  const hit=/^tactical_hand_(\d+)$/.exec(tap);
  if(active&&v.phase==='act'){
    if(tap.startsWith('tactical_mode_')){
      const action=tap.slice('tactical_mode_'.length);
      if(actions.includes(action)&&!v.used[actor][actions.indexOf(action)]){
        local.mode=action;
        local.picked=[];
      }
    }
    if(tap==='cancel'){
      local.mode=null;
      local.picked=[];
    }
    if(hit&&local.mode&&hand[+hit[1]]!=null){
      const i=+hit[1], limit=actions.indexOf(local.mode)+1;
      if(local.picked.includes(i))local.picked=local.picked.filter(j=>j!==i);
      else if(local.picked.length<limit)local.picked=[...local.picked,i];
    }
  }
  label('round',t('round_info',{number:v.round,total:v.rounds_total})+'    '+t('deck_count',{count:v.deck_count}),23,98);
  label('score',t('score_line',{gmine:v.geishas[0],gtheirs:v.geishas[1],cmine:v.charm[0],ctheirs:v.charm[1]}),23,126);
  label('a',names[0],24,182,17);
  label('b',names[1],24,346,17);
  const gift=(id,value,x,y,interactive=null,selected=false)=>
    card(id,PORTRAITS[value],x,y,'portrait_'+value,t('type_'+value),interactive,selected);
  v.values.forEach((value,i)=>{
    const x=170+i*75;
    const a=v.areas[0].filter(c=>c===i).length, b=v.areas[1].filter(c=>c===i).length;
    label('gift_a_'+i,String(a),x-5,185,21);
    gift('geisha_'+i,i,x,270);
    label('gift_b_'+i,String(b),x-5,345,21);
    piece('charm_'+i,v.favor[i]===0?'favor_a':v.favor[i]===1?'favor_b':'favor_empty',x,392,String(value));
  });
  if(v.my_secret!=null)label('secret',t('my_secret',{type:t('type_'+v.my_secret)}),23,447,16);
  if(v.pending){
    const p=v.pending;
    label('offer',t(p.kind==='gift'?'choose_gift_prompt':'choose_pairs_prompt',{name:names[p.offerer]}),23,478,18);
    if(p.kind==='gift'){
      p.cards.forEach((value,i)=>gift('choose_'+value+'_'+i,value,74+i*76,541,active?{action:'choose',card:value}:null));
    }else{
      p.pairs.forEach((pair,i)=>{
        pair.forEach((value,j)=>gift('pair_'+i+'_'+j,value,69+i*178+j*67,541));
        if(active)button('choose_'+i,t('pair_option',{first:t('type_'+pair[0]),second:t('type_'+pair[1])}),{action:'choose',pair:i});
      });
    }
  }
  if(active&&v.phase==='act'&&!local.mode){
    actions.forEach((action,i)=>{if(!v.used[actor][i])button('tactical_mode_'+action,t('act_'+action));});
  }
  if(hand.length&&!v.pending){
    label('hand',t(local.mode?'hint_'+local.mode:'your_hand'),23,523,18);
    hand.forEach((value,i)=>{
      const index=local.picked.indexOf(i), x=56+i*76;
      gift('tactical_hand_'+i,value,x,606,active&&local.mode?true:null,index>=0);
      if(index>=0)label('order_'+i,String(index+1),x-4,655,15);
    });
  }
  if(active&&local.mode){
    const action=local.mode, max=actions.indexOf(action)+1;
    button('cancel',t('cancel_button'));
    if(local.picked.length===max){
      const selected=local.picked.map(i=>hand[i]);
      if(action==='competition'){
        const pairs=[selected.slice(0,2),selected.slice(2)];
        button('tactical_submit',t('confirm_button')+' · '+pairs.map(g=>g.map(i=>PORTRAITS[i]).join(' ')).join(' / '),{action,pairs});
      }else{
        button('tactical_submit',t('confirm_button'),action==='secret'?{action,card:selected[0]}:{action,cards:selected});
      }
    }
  }
}

function renderOrigami(ctx) {
  const {v,t,label,card,button,names,active,actor,tap,local}=ctx;
  const options=active?v.board_options:[];
  const sea=(id,value,x,y,move=null,selected=false)=>{
    const [type,color]=BOARD.cards[value];
    card(id,ORIGAMI[type],x,y,color,t('card_'+type)+' · '+t('color_'+color),move,selected);
  };
  const hit=/^tactical_hand_(\d+)$/.exec(tap);
  const hand=v.phase==='keep'?v.drawn:v.hand;
  const pairs=options.filter(m=>m.action==='pair');
  if(active&&hit){
    const i=+hit[1], first=local.picked[0];
    if(v.phase==='keep'&&hand[i])local.picked=first===i?[]:[i];
    else if(pairs.some(m=>m.cards.includes(hand[i]))){
      if(first===i)local.picked=[];
      else if(pairs.some(m=>m.cards.includes(hand[i])&&m.cards.includes(hand[first])))local.picked=[first,i];
      else local.picked=[i];
    }
  }
  const visible=v.phase==='crab'?options:v.phase==='steal'?options:hand;
  const maxPage=Math.max(0,Math.ceil(visible.length/16)-1);
  if(tap==='tactical_previous')local.page=Math.max(0,local.page-1);
  if(tap==='tactical_next')local.page=Math.min(maxPage,local.page+1);
  if(local.page)button('tactical_previous','‹');
  if(local.page<maxPage)button('tactical_next','›');
  label('score',t('score',{round:v.round,mine:v.scores[0],theirs:v.scores[1]}),23,103,19);
  label('stock',t('deck_info',{count:v.deck_count}),420,103);
  const viewed=ctx.state.my_player_index;
  if(viewed!=null){
    label('other',names[1-viewed]+' · '+t('opponent_cards',{count:v.hand_counts[1-viewed]}),23,139);
  }
  if(v.final&&active)label('final_note',t('final_turn_note'),23,167,16);
  for(const [i,pile] of v.piles.entries()){
    const x=96+i*148;
    label('pile_'+i,t(pile.count?'pile_info':'pile_empty',{number:i+1,count:pile.count}),x-40,194,16);
    const move=options.find(m=>m.action==='take'&&m.pile===i)
      ??options.find(m=>m.action==='keep'&&m.pile===i&&m.index===local.picked[0]);
    if(pile.top)sea('take_'+i,pile.top,x,259,move);
    else card('take_'+i,'◇',x,259,'parchment',t('pile_empty',{number:i+1}),move);
  }
  for(const [i,table] of v.played.entries()){
    label('played_'+i,names[i],337,179+i*100,17);
    const values=table.length>5?table.slice(-5):table;
    values.forEach((id,j)=>sea('played_'+i+'_'+j,id,366+j*63,232+i*100));
    if(table.length>5)label('played_count_'+i,'+'+(table.length-5),635,177+i*100,16);
  }
  if(v.my_points!=null)label('points',t('my_points',{points:v.my_points}),23,346,18);
  if(v.last_round){
    const r=v.last_round;
    const reason=r.reason==='lastchance'?(r.points[r.caller]>=r.points[1-r.caller]?'chance_won':'chance_lost'):r.reason;
    label('last_round',t('last_round_'+reason,{name:names[r.caller],
      p0:r.points[0],p1:r.points[1],g0:r.gains[0],g1:r.gains[1]}),23,377,15);
  }
  const from=local.page*16;
  if(v.phase==='crab'||v.phase==='steal'){
    const stealing=v.phase==='steal';
    label('hand',t('your_move_'+v.phase),23,437,19);
    options.slice(from,from+16).forEach((move,i)=>{
      const x=54+i%8*80, y=511+Math.floor(i/8)*99;
      if(stealing)card('steal_'+move.index,'◇',x,y,'parchment',String(move.index+1),move);
      else {
        sea('crab_'+move.pile+'_'+move.card,move.card,x,y,move);
        label('crab_pile_'+i,String(move.pile+1),x-4,y+39,16);
      }
    });
  }else{
    if(hand.length)label('hand',t(v.phase==='keep'?'drawn_label':'hand_label'),23,437,19);
    hand.slice(from,from+16).forEach((id,i)=>{
      const index=from+i;
      const selectable=active&&(v.phase==='keep'||pairs.some(m=>m.cards.includes(id)));
      sea('tactical_hand_'+index,id,54+i%8*80,511+Math.floor(i/8)*99,
        selectable?true:null,local.picked.includes(index));
    });
  }
  const selected=local.picked.map(i=>hand[i]);
  if(selected.length===2&&pairs.some(m=>m.cards.every(c=>selected.includes(c)))){
    button('tactical_submit',t('play_pair_button'),{action:'pair',cards:selected});
  }
  const actions={draw:'draw_button',end:'end_button',stop:'stop_button',lastchance:'last_chance_button'};
  options.forEach(move=>{
    if(actions[move.action])button(move.action,t(actions[move.action]),move);
  });
}

const gameUI = {
  reduce(message, previous) {
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view, actor=state.acting_for_player_index;
    const turn=state.turn_of_player_indices?.[0];
    const active=state.status==='ongoing'&&!state.replay&&actor!=null&&turn===actor;
    const names=state.players.map(p=>short(p.name));
    const strings={...WORDS,...state.strings};
    const t=(key,args={})=>(strings[key]??key).replace(/\{(\w+)\}/g,(_,name)=>args[name]??'');
    const tap=event?.type==='tap'?event.id:'';
    const key=state.move_count+':'+actor;
    const local=previous?.key===key?{...previous}:{key,picked:[],mode:null,page:0};
    const scene={pieces:[],labels:[],targets:[],controls:[]};
    const moves=new Map();
    const label=(id,text,x,y,font_size=18,color='#fff2dd')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text)=>scene.pieces.push({id,type,board:'main',position:{x,y},text,actions:[]});
    const target=(id,x,y,width,height,aria_label,move)=>{
      scene.targets.push({id,board:'main',position:{x,y},aria_label,color:'#00000000',
        hit_area:{x:-width/2,y:-height/2,width,height}});
      if(move&&move!==true)moves.set(id,move);
    };
    const card=(id,text,x,y,color,aria,move,selected=false)=>{
      if(move||selected)piece('edge_'+id,selected?'selected':'available',x,y);
      piece('card_'+id,color,x,y,text);
      if(move)target(id,x,y,60,76,aria,move);
    };
    const button=(id,label,move)=>{
      scene.controls.push({id,kind:'button',label});
      if(move)moves.set(id,move);
    };
    const arg={name:names[turn],names:names[turn]};
    const sea=BOARD.kind==='sea_salt_and_paper';
    const status=state.status==='over'?(v.winner!=null&&v.winner>=0?t('wins',{name:names[v.winner]}):t(sea?'draw_game':'drawn')):
      active?t(sea?'your_move_'+v.phase:BOARD.kind==='hanamikoji'&&v.pending?'your_choice':'your_move',arg):t('waiting_for',arg);
    label('title',t('title'),23,14,36);
    label('status',status,23,63,19,'#f1ce91');
    const render={dead_mans_draw:renderPirates,balloon_cup:renderBalloons,hanamikoji:renderGeishas,sea_salt_and_paper:renderOrigami};
    render[BOARD.kind]({state,v,actor,active,t,names,tap,local,label,piece,target,card,button});
    const move=active?moves.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
