const SYMBOLS={S:'♠',H:'♥',D:'♦',C:'♣',s:'♠',h:'♥',d:'♦',c:'♣'};
const HEAD={1:'A',11:'J',12:'Q',13:'K'};

function cardFace(card){
  if(card==null)return '◇';
  if(typeof card==='object')return card.s===4?'★':(HEAD[card.r]??card.r)+'♣♦♥♠'[card.s];
  return SYMBOLS[card[card.length - 1]]?(card.slice(0,-1)==='T'?'10':card.slice(0,-1))+SYMBOLS[card[card.length - 1]]:'★';
}

function renderMelds(ctx) {
  const {state,v,t,active,actor,names,tap,local,label,piece,hit,button}=ctx;
  const kind=BOARD.kind,tong=kind==='tong_its',indian=kind==='indian_rummy',buraco=kind==='buraco';
  const hand=buraco?v.hand.match(/../g)??[]:v.hand;
  const visible=state.my_player_index??actor??0;
  const key=value=>typeof value==='object'?JSON.stringify(value):String(value);
  const top=indian?v.pile_top:tong?v.discard_top:v.discard.slice(-2)||null;
  const picks=/^meld_project_card_(\d+)$/.exec(tap);
  if(tap==='arrange_hand'&&active)local.declaring=true;
  if(tap==='project_cancel'){local.picked=[];local.groups=[];local.finish=null;local.declaring=false;}
  const picking=active&&(indian?v.phase==='discard'||local.declaring:v.phase==='play');
  const used=new Set(local.groups.flatMap(group=>group.indices));
  if(picking&&picks){
    const i=+picks[1];
    if(hand[i]!=null&&!used.has(i)&&local.finish!==i){
      if(local.picked.includes(i))local.picked=local.picked.filter(j=>i!==j);
      else local.picked=indian&&!local.declaring?[i]:[...local.picked,i];
    }
  }
  const selected=local.picked.map(i=>hand[i]);
  const locked=indian&&v.no_discard!=null?key(v.no_discard):null;
  const discardAllowed=selected.length===1&&key(selected[0])!==locked;
  if(indian&&tap==='project_finish'&&discardAllowed){
    local.finish=local.picked[0];local.picked=[];
  }
  const add=/^project_add_(\d+)$/.exec(tap)?.[1];
  const merge=buraco&&add!=null?v.melds[actor%2][+add]:null;
  if(picking&&(tap==='project_group'||merge)){
    const indices=local.picked;
    const prior=merge?local.groups.filter(g=>g.add===+add).flatMap(g=>g.indices.map(i=>hand[i])):[];
    if(indices.length&&(indian&&indices.length>=3||buraco&&analyze(
      merge?[...merge.cards.match(/../g),...prior,...selected]:selected))){
      local.groups=[...local.groups,{indices,add:merge?+add:null}];
      indices.forEach(i=>used.add(i));
      local.picked=[];
    }
  }
  const pages=Math.max(0,Math.ceil(hand.length/16)-1);
  if(tap==='project_next')local.page=Math.min(pages,local.page+1);
  if(tap==='project_previous')local.page=Math.max(0,local.page-1);
  if(local.page>0)button('project_previous','‹');
  if(local.page<pages)button('project_next','›');
  const card=(id,card,x,y,type,move)=>{
    const show=cardFace(card);
    if(type)piece('glow_'+id,type,x,y);
    piece('card_'+id,card==null?'back':/[♦♥]/.test(show)?'red':'plain',x,y,show);
    if(move)hit(id,x,y,65,73,show,move===true?null:move);
  };
  label('stock',t(indian?'stock_count':tong?'stock_count':'stock',{count:v.stock_count,n:v.stock_count}),24,109,19);
  const pileText=t(indian?'pile_top':tong?'discard_top':'discard_pile',{card:cardFace(top),count:v.pile_count??v.discard_count??v.discard.length/2});
  label('pile',pileText,24,155,17);
  card('pile',top,60,237,null);
  if(indian){
    label('joker',t(v.wild_rank?'joker_line_rank':'joker_line_printed',{rank:HEAD[v.wild_rank]??v.wild_rank}),184,156,18);
    card('joker',v.joker_card,217,237,'accent');
    if(v.result){
      const {points,winner,reason}=v.result;
      label('points',t('points_line_spectator',{p0:points[0],p1:points[1],one:points[0],two:points[1]})+' '+points.join(' / '),24,351,18);
      label('conclusion',t('result_'+reason,{name:names[winner]}),24,382,17);
    }
  }else{
    const melds=tong?v.melds.map((meld,i)=>({...meld,i})):v.melds.flatMap((list,team)=>list.map((meld,i)=>({...meld,i,team})));
    const listed=melds.slice(-15);
    listed.forEach((meld,j)=>{
      const x=170+j%5*98,y=164+Math.floor(j/5)*68;
      const cards=tong?meld.cards:meld.cards.match(/../g);
      label('meld_'+j,cards?cards.slice(0,5).map(cardFace).join(' '):'◇ ×'+meld.count,x,y,12,tong&&meld.owner===visible?'#f9d68f':'#faf1da');
      if(cards?.length>5)label('extra_'+j,'+'+(cards.length-5),x,y+19,13);
      if(buraco&&meld.canasta)label('canasta_'+j,t(meld.clean?'clean':'dirty'),x,y+37,12);
    });
    if(tong&&v.must_use)label('need',t('must_use_note',{card:cardFace(v.must_use)}),25,367,17);
    if(buraco){
      label('minimum',t('opening',{points:v.minimum[visible%2]})+
        '  ·  '+v.scores.join(' / '),25,365,18);
      label('go_out',t(v.may_go_out?'go_out_ready':'go_out_not_yet'),25,403,16);
    }
  }
  v.hand_counts.forEach((n,i)=>{
    label('seat_'+i,names[i]+' · '+n,24+i%4*160,449,16,i===actor?'#f0d696':'#f0e6d1');
  });
  if(hand.length)label('hand',t(indian?'hand_label':tong?'your_hand':'meld_hand'),24,490,20);
  const start=local.page*16;
  hand.slice(start,start+16).forEach((value,i)=>{
    const index=start+i,x=57+i%8*79,y=567+Math.floor(i/8)*96;
    const group=local.groups.findIndex(g=>g.indices.includes(index));
    const finish=local.finish===index;
    const chosen=local.picked.includes(index);
    const style=finish?'accent':group>=0?'group_'+(group%5):chosen?'selected':picking?'available':null;
    card('meld_project_card_'+index,value,x,y,style,picking&&!used.has(index)&&!finish);
    if(group>=0||finish)label('group_'+index,finish?'◆':String(group+1),x-5,y+39,13,'#f5d591');
  });
  if(!active)return;
  if(v.phase==='draw'){
    if(v.stock_count)button('project_stock',t(indian?'draw_stock':tong?'draw_stock_btn':'draw_stock'),indian?
      {type:'draw',from:'stock'}:tong?{type:'draw',source:'stock'}:{draw:'stock'});
    if(top&&(!tong||allMeldsIn([...hand,top]).some(meld=>meld.includes(top)))){
      button('project_pile',t(indian?'draw_pile':tong?'take_discard_btn':'take_pile'),indian?
        {type:'draw',from:'pile'}:tong?{type:'draw',source:'discard'}:{draw:'discard'});
    }
    if(tong&&v.can_call_draw)button('project_call',t('call_draw_btn'),{type:'draw_call'});
    if(indian&&!local.declaring&&v.turns_taken[actor]===0)button('arrange_hand',t('declare_hand_button'));
  }
  if(tong&&v.phase==='challenge'){
    if(v.can_challenge)button('challenge',t('challenge_btn'),{type:'challenge'});
    button('fold',t('fold_btn'),{type:'fold'});
  }
  if(indian&&v.phase==='discard'&&!local.declaring)button('arrange_hand',t('declare_button'));
  if(indian&&local.declaring){
    if(v.phase==='discard'&&local.finish==null&&discardAllowed)button('project_finish',t('finish_card',{card:cardFace(selected[0])}));
    if(selected.length>=3)button('project_group',t('save_group'));
    const groups=local.groups.map(group=>group.indices.map(i=>hand[i]));
    const remaining=hand.length-used.size-(local.finish==null?0:1);
    if(remaining===0&&groups.length){
      const move=local.finish==null?{type:'declare_hand',groups}:{type:'declare',finish:hand[local.finish],groups};
      if(v.phase==='draw'||move.type==='declare')button('project_submit',t('confirm_groups'),move);
    }
  }
  if(v.phase==='discard'&&indian&&!local.declaring&&discardAllowed){
    button('project_discard',t('discard_card',{card:cardFace(selected[0])}),{type:'discard',card:selected[0]});
  }
  if(tong&&v.phase==='play'){
    if(!v.must_use&&selected.length===1)button('project_discard',t('discard_btn'),{type:'discard',card:selected[0]});
    if(v.tongits_available)button('project_win',t('tongits_btn'),{type:'tongits'});
    if(isValidMeld(selected)&&(!v.must_use||selected.includes(v.must_use))){
      button('project_expose',t('expose_btn'),{type:'expose',cards:selected});
      if(!v.must_use&&selected.length===4&&selected.every(c=>rankOf(c)===rankOf(selected[0]))){
        button('project_secret',t('expose_secret_btn'),{type:'expose_secret',cards:selected});
      }
    }
    if(!v.must_use&&selected.length)v.melds.forEach((meld,i)=>{
      if(!meld.secret&&isValidMeld([...meld.cards,...selected])){
        button('project_add_'+i,t('lay_off_btn',{n:i+1,name:names[meld.owner]})+' '+(i+1),{type:'sapaw',cards:selected,meld:i});
      }
    });
  }
  if(buraco&&v.phase==='play'){
    if(discardAllowed&&(v.may_go_out||hand.length>1)&&!local.groups.length)button('project_discard',
      t('discard',{card:cardFace(selected[0])}),{discard:selected[0]});
    if(analyze(selected))button('project_group',t('new_meld'));
    if(selected.length)v.melds[actor%2].forEach((meld,i)=>{
      const prior=local.groups.filter(g=>g.add===i).flatMap(g=>g.indices.map(i=>hand[i]));
      const combined=[...meld.cards.match(/../g),...prior,...selected];
      if(analyze(combined))button('project_add_'+i,t('add_to',{n:i+1,card:cardFace(combined[0])}));
    });
    if(local.groups.length){
      const made=[],additions=[];
      const maps=local.groups.map(g=>({group:g,cards:g.indices.map(i=>hand[i])}));
      for(const {group,cards} of maps)(group.add==null?made:additions).push(group.add==null?cards:[group.add,cards]);
      const lay={...(made.length?{new:made}:{}),...(additions.length?{add:additions}:{})};
      button('project_submit',t('lay_down'),{lay});
    }
  }
  if(local.picked.length||local.groups.length||local.declaring)button('project_cancel',t('clear'));
}

const gameUI={
  reduce(message,previous){
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view,actor=state.acting_for_player_index,turn=state.turn_of_player_indices?.[0];
    const active=state.status==='ongoing'&&!state.replay&&actor!=null&&actor===turn;
    const tap=event?.type==='tap'?event.id:'';
    const names=state.players.map(p=>Array.from(p.name).slice(0,13).join(''));
    const strings={...WORDS,...state.strings};
    const t=(key,args={})=>(strings[key]??key).replace(/\{(\w+)\}/g,(_,arg)=>args[arg]??'');
    const key=state.move_count+':'+actor;
    const local=previous?.key===key?{...previous}:{key,picked:[],groups:[],finish:null,declaring:false,page:0};
    const scene={pieces:[],targets:[],controls:[],labels:[]},moves=new Map();
    const label=(id,text,x,y,font_size=18,color='#faecd5')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text)=>scene.pieces.push({id,type,text,position:{x,y},board:'main',actions:[]});
    const hit=(id,x,y,width,height,aria_label,move)=>{
      scene.targets.push({id,board:'main',position:{x,y},aria_label,color:'#00000000',
        hit_area:{x:-width/2,y:-height/2,width,height}});
      if(move)moves.set(id,move);
    };
    const button=(id,label,move)=>{
      scene.controls.push({id,label,kind:'button'});
      if(move)moves.set(id,move);
    };
    const kind=BOARD.kind,b=kind==='buraco',i=kind==='indian_rummy';
    const winner=i?v.result?.winner:v.winner;
    let terminal=t('tie');
    if(b&&v.winners?.length===1){
      const [first,second]=names.filter((_,seat)=>seat%2===v.winners[0]);
      terminal=t('team_wins',{a:first,b:second});
    }else if(!b&&winner!=null&&winner>=0)terminal=t('wins',{name:names[winner]});
    const phase=active?b?t(v.phase==='draw'?'your_draw':'your_play'):t(i?'your_move_'+v.phase:'your_move',{name:names[turn]}):
      t(b?'waiting':'waiting_for',{name:names[turn],names:names[turn]});
    label('title',t('title'),24,13,34);
    label('status',state.status==='over'?terminal:phase,24,59,20,'#efd399');
    renderMelds({state,v,t,active,actor,names,tap,local,label,piece,hit,button});
    const move=active?moves.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
