const PHASE_ACTIONS = {
  raid:['block','suffer'], ambush:['block','suffer'], native:['yield'], loss:['lose'],
  occupy:['occupy','decline'],
};
const LOCATION_ACTIONS = ['settle','develop','fortify','besiege','raid'];
const SIEGE_ACTIONS = ['leader','reinforce','withdraw'];

function renderAcres({v,t,names,active,tap,local,label,piece,hit,button,choice,line}){
  const side=i=>t(i===0?'britain':i===1?'france':'neutral');
  const name=i=>{
    const c=AF_C[i];
    return c.location>=0?AF_L[c.location].name:t('c_'+c.kind);
  };
  const action=i=>t('a_'+i);
  const hand=afDec(v.ownHand);
  const pos=l=>[24+l.x*.595,113+l.y*.50];
  const points=v.captures.map(x=>2*x[0]+4*x[1]);
  AF_L.forEach(l=>{
    const owner=afOwner(v.board[l.id]);
    if(owner>=0)points[owner]+=l.vp*(v.board[l.id]===afTown(owner)?2:1);
  });
  names.forEach((who,i)=>{
    const x=21+i*324;
    label('side_'+i,side(i)+' · '+who+' · '+points[i]+' VP',x,85,17);
    label('strength_'+i,'◉ '+v.cash[i]+'    ▣ '+v.handCounts[i]+' / '+v.drawCounts[i],x,110,14);
  });
  const selected=/^acres_site_(\d+)$/.exec(tap);
  if(active&&selected)local.fields.acres_location=selected[1];
  AF_DATA.e.forEach(([a,b,mode],i)=>{
    line('route_'+i,[pos(AF_L[a]),pos(AF_L[b])],
      mode==='trail'?'#849467':mode==='wagon'?'#ad8757':'#658e97',mode==='trail'?1:2);
  });
  for(const l of AF_L){
    const [x,y]=pos(l),owner=afOwner(v.board[l.id]);
    const type=local.target===l.id?'atlas_focus':owner<0?'atlas_neutral':'atlas_side_'+owner;
    if(v.forts[l.id]==='1')piece('fort_'+l.id,'atlas_fort',x,y);
    piece('town_'+l.id,type,x,y,v.sieges.some(z=>z.at===l.id)?'×':l.port?'•':String(l.vp||''));
    label('place_'+l.id,l.name,x-Math.min(28,l.name.length*2.5),y+12,9,'#1e383c');
    if(active)hit('acres_site_'+l.id,x,y,24,26,l.name);
  }
  label('private_hand',t('hand'),22,567,20);
  hand.forEach((i,j)=>{
    const x=58+(j%8)*80,y=618+Math.floor(j/8)*45;
    if(y>715)return;
    piece('hand_'+i,v.usable[i]==='1'?'atlas_card':'atlas_unusable',x,y);
    label('hand_name_'+i,name(i).slice(0,12),x-34,y-12,12,'#233d41');
    label('hand_symbol_'+i,AF_C[i].symbols||'—',x-33,y+5,12,'#4f6165');
    if(active)hit('acres_hand_'+i,x,y,75,40,name(i));
  });
  if(v.proof.player>=0)label('proof',t('proof',{side:side(v.proof.player),cards:afDec(v.proof.cards).map(name).join(' · ')}),23,732,14);
  if(!active)return;
  const book={...v,hand:['','']};
  book.hand[v.mine]=v.ownHand;
  if(v.suggestion){
    const m=v.suggestion, target=m.target>=0?' · '+AF_L[m.target].name:'';
    button('table_recommend',t('recommend')+' · '+action(m.kind)+target,m);
  }
  if(!local.kind)local.kind=PHASE_ACTIONS[v.phase]?.[0]??'settle';
  if(!local.cards)local.cards=[];
  if(!local.zone)local.zone='hand';
  if(tap==='acres_clear'){local.cards=[];delete local.fields.acres_self;}
  const selectedCard=/^acres_(?:hand|card)_(\d+)$/.exec(tap);
  if(selectedCard){
    const id=Number(selectedCard[1]), cards=local.cards;
    local.cards=cards.includes(id)?cards.filter(c=>c!==id):[...cards,id];
  }
  const offered=v.phase==='act'?AF_KINDS.slice(0,23):PHASE_ACTIONS[v.phase]??[];
  const original=local.kind;
  local.kind=choice('acres_action',t('action'),offered.map(k=>[k,action(k)]),local.kind);
  if(original!==local.kind){
    local.cards=[];
    local.target=-1;
    local.siege=-1;
    local.mode='none';
    for(const id of ['acres_location','acres_siege','acres_mode','acres_source','acres_self'])delete local.fields[id];
    local.zone=local.kind==='draft'?'available':local.kind==='lose'?'committed':'hand';
  }
  const k=local.kind;
  const target=LOCATION_ACTIONS.includes(k)?+choice('acres_location',t('target'),
    [[-1,t('none')],...AF_L.map(l=>[l.id,l.name])],local.target):-1;
  local.target=target;
  const siege=SIEGE_ACTIONS.includes(k)?+choice('acres_siege',t('siege'),
    [[-1,t('none')],[0,side(0)],[1,side(1)]],local.siege):-1;
  local.siege=siege;
  local.mode=['reinforce','besiege'].includes(k)?choice('acres_mode',t('mode'),
    ['none','army','ship'].map(x=>[x,t(x)]),local.mode):'none';
  const zones={
    hand, discard:afDec(v.discard[v.mine]), reserve:afDec(v.reserve[v.mine]),
    committed:v.sieges.flatMap(z=>afDec(z.stacks[v.mine])),
    available:AF_C.filter(c=>v.pool[c.id]==='1'&&[v.mine,-1].includes(c.side)).map(c=>c.id),
  };
  local.zone=choice('acres_source',t('cards'),Object.keys(zones).map(z=>[z,t(z)]),local.zone);
  if(local.zone!=='hand'||hand.length>24)zones[local.zone].forEach(i=>{
    button('acres_card_'+i,(local.cards.includes(i)?'✓ ':'')+name(i)+' · '+AF_C[i].symbols);
  });
  if(local.cards.length)button('acres_clear',t('clear')+' · '+local.cards.map(name).join(' / '));
  const same=k==='intendant'&&local.cards.length===1&&choice('acres_self',t('self_intendant'),
    [['no',t('none')],['yes',t('self_intendant')]],'no')==='yes';
  const draft=afMove(k,same?[local.cards[0],local.cards[0]]:local.cards,target,siege,local.mode);
  if(afValid(book,v.mine,draft))button('acres_confirm',t('submit'),draft);
  const quick=['pass','end','retrieve','decline','suffer','yield','lose','occupy'].map(k=>afMove(k));
  quick.filter(m=>afValid(book,v.mine,m)).forEach(m=>button('acres_quick_'+m.kind,action(m.kind),m));
}
