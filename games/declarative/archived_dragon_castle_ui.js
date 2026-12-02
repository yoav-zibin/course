const HOUSE_KEYS=['merchants','soldiers','farmers','winds','seasons','dragons'];

function renderDragon({v,t,names,active,tap,local,label,piece,hit,button,choice}){
  const M=DM;
  const castle=DC.layouts[v.layout];
  const type=c=>c==='.'?'void':c==='_'?'down':'dragon_'+dtype(c);
  const face=c=>c==='.'?t('empty'):c==='_'?t('facedown'):
    t(HOUSE_KEYS[dtype(c)])+' '+(DC.faces[DA.indexOf(c)]?.number??DA.indexOf(c)+1);
  const glyph=c=>c==='.'?'':c==='_'?'◆':dnumber(c)||['風','春','龍'][dtype(c)-3];
  const cell=i=>{
    const at=DC.realm_cells[i];
    return t('cell',{row:Math.floor(at/6)+1,col:at%6+1});
  };
  const central=i=>t('cell',{row:Math.floor(i/castle.width)+1,col:i%castle.width+1});
  const legal=m=>active&&dragonLegal(v,m);
  const publicState=dragonPublicState(v);
  const eligible=new Set(active&&['start','second'].includes(v.phase)?
    dcandidates(publicState,v.phase==='start',v.elegance):[]);
  const action=(id,title,move)=>{if(legal(move))button(id,title,move);};
  const realm=v.seat>=0?v.seat:Math.max(0,v.actor);
  const p=v.players[realm], heights=p.height.split(',');
  label('status',v.phase==='over'?t('winner',{players:v.winners.map(i=>names[i]).join(' · ')}):
    t(active?'your_turn':'waiting',{player:names[v.actor]}),22,63,18,'#f5d781');
  label('round',t('round',{n:v.round})+' · '+t('countdown',{n:v.totalCountdown,max:v.n}),22,90,17);
  label('castle_head',t('castle_title'),22,130,21);
  label('realm_head',t('realm_of',{player:names[realm]}),471,130,18);
  const castleWidth=410/castle.width,castleHeight=326/castle.height;
  const focus=/^dragon_castle_(\d+)$/.exec(tap);
  if(focus)local.fields.spirit_castle=focus[1];
  for(const [i,c] of [...v.castleTop].entries()){
    if(c==='.')continue;
    const x=41+i%castle.width*castleWidth,y=175+Math.floor(i/castle.width)*castleHeight;
    const height=Number(v.castleHeight[i]);
    for(let h=1;h<height;h++)piece('stack_'+i+'_'+h,'tile_stack',x+2*h,y+3*h);
    piece('top_'+i,type(c),x,y,String(glyph(c)));
    label('castle_height_'+i,String(height),x+9,y+4,10,'#2b4140');
    const move=!eligible.has(i)?null:v.phase==='start'?M('take',i,-2):
      c===v.held?M('pair',i,-2):null;
    if(active)hit('dragon_castle_'+i,x,y,33,31,face(c)+' · '+t('floor',{n:height}),
      move&&(v.phase==='start'||legal(move))?move:null);
  }
  const held=v.phase==='place'&&active?+choice('dragon_held',t('held'),[...v.held].map((c,i)=>[i,face(c)]),0):0;
  const realmSelect=/^dragon_realm_(\d+)$/.exec(tap);
  if(realmSelect)local.fields.spirit_realm=realmSelect[1];
  const shrineSet=v.phase==='shrine'?v.event.split(':')[0]:'';
  if(!local.shrines)local.shrines='';
  if(realmSelect&&active&&shrineSet.includes(DA[+realmSelect[1]])){
    const c=DA[+realmSelect[1]];
    local.shrines=local.shrines.includes(c)?local.shrines.replace(c,''):local.shrines+c;
  }
  const free=new Set(v.phase==='place'&&active?dfree(publicState.players[realm]):[]);
  for(const [i,position] of DC.realm_cells.entries()){
    const x=484+position%6*30,y=189+Math.floor(position/6)*38,c=p.top[i];
    const selected=local.shrines.includes(DA[i]);
    piece('realm_'+i,selected?'dragon_selected':type(c),x,y,p.shrines[i]==='1'?'⌂':String(glyph(c)));
    if(Number(heights[i])>0)label('realm_height_'+i,heights[i],x+8,y+6,9,'#2b4140');
    const move=M('place',held,i);
    if(active&&(v.phase!=='shrine'||shrineSet.includes(DA[i])))hit('dragon_realm_'+i,x,y,31,34,cell(i)+' · '+face(c),
      free.has(i)&&legal(move)?move:null);
  }
  label('spirit_name',t('spirit')+' · '+t('spirit'+v.spirit),471,422,16,'#f1d78d');
  label('dragon_name',t('dragon')+' · '+t('dragon'+v.dragon),471,452,16,'#e9b2a0');
  v.players.forEach((q,i)=>{
    const x=22+(i%2)*324,y=521+Math.floor(i/2)*46;
    label('player_'+i,names[i]+' · '+t('points',{n:v.totals[i]??q.vp}),x,y,16);
    label('supply_'+i,t('supplies',{pool:q.pool,shrines:[...q.shrines].filter(c=>c==='1').length,tokens:q.countdown}),x,y+21,13);
  });
  label('hint',t('help_'+v.phase),22,621,16);
  label('dragon_effect',t('dragon_effect'+v.dragon),22,650,13);
  if(!active)return;
  const recommendation=v.recommendation;
  if(recommendation){
    const key={take:'take_action',pair:'pair_action',place:'place_action',end:'end_turn',consolidate:'consolidate_action',
      goal:'confirm_goal',shrine:'shrine_action',spirit:'activate'}[recommendation.type]??recommendation.type;
    const {type,a,b,cells}=recommendation;
    const tile=face((type==='place'?v.held[a]:v.castleTop[a])??'.');
    const coord=type==='place'?cell(b):type==='consolidate'?cell(a):central(a);
    button('table_recommend',t('suggested',{action:t(key,{tile,cell:coord,n:cells.length})}),recommendation);
  }
  if(v.phase==='start')action('dragon_summon',t('summon'),M('summon'));
  if(v.phase==='second'){
    action('dragon_single',t('single'),M('single'));
    action('dragon_discard',t('discard'),M('discard'));
  }
  if(v.phase==='consolidate'){
    dnormal(publicState.players[realm]).forEach(g=>action('dragon_group_'+g[0],
      t('consolidate_action',{n:g.length,cell:cell(g[0])})+' · '+g.map(i=>i+1).join('/'),M('consolidate',g[0],-2)));
  }
  if(v.phase==='shrine'){
    action('dragon_shrine_confirm',t('shrine_action',{n:local.shrines.length}),M('shrine',0,0,0,0,local.shrines));
  }
  if(v.phase==='end')action('dragon_end',t('end_turn'),M('end'));
  if(v.phase==='score'){
    const axis=Array.from({length:6},(_,i)=>[i,i+1]);
    const goals=()=>[0,1,2].map(type=>choice('dragon_goal_'+type,t(HOUSE_KEYS[type]),
      [...p.top].flatMap((c,i)=>c!=='.'&&c!=='_'&&dtype(c)===type&&(v.dragon!==1||Number(heights[i])>=3)?
        [[DA[i],cell(i)+' · '+face(c)]]:[]),'-')??'-').join('');
    const move=v.dragon===4?M('goal',+choice('goal_row',t('row'),axis,0),+choice('goal_col',t('column'),axis,0)):
      M('goal',0,0,0,0,goals());
    action('dragon_goal_confirm',t('confirm_goal'),move);
  }
  if(v.usedSpirit||['shrine','score'].includes(v.phase))return;
  const costs=[...(p.pool?[[-1,t('pay_shrine')]]:[]),...[...p.top].flatMap((c,i)=>
    c!=='.'&&c!=='_'&&p.shrines[i]==='0'?[[i,t('pay_tile',{cell:cell(i),tile:face(c)})]]:[])];
  if(!costs.length)return;
  if(tap==='dragon_spirit_panel')local.spirit=!local.spirit;
  button('dragon_spirit_panel',t('spirit_optional')+' · '+t('spirit'+v.spirit));
  if(!local.spirit)return;
  const cost=+choice('spirit_cost',t('payment'),costs,-1);
  const spots=DC.realm_cells.map((_,i)=>[i,cell(i)]);
  const realmChoice=(id,key)=>+choice(id,t(key),spots,0);
  const castleSpots=[...v.castleTop].flatMap((c,i)=>c==='.'?[]:[[i,String(i+1)+' · '+face(c)]]);
  let move=null;
  if([1,3,6,7].includes(v.spirit)&&castleSpots.length){
    const at=+choice('spirit_castle',t('choose_tile'),castleSpots,0);
    if(v.spirit===7)move=M('spirit',cost,at);
    else if(v.phase==='start'&&v.spirit===1)move=M('take',at,cost);
    else if(v.phase==='second')move=M('pair',at,cost);
  }else if(v.spirit===2){
    const flip=+choice('spirit_flip',t('flip_tile'),[[-1,t('no_flip')],...spots],-1);
    move=M('spirit',cost,flip,realmChoice('spirit_from','from_shrine'),realmChoice('spirit_to','to_shrine'));
  }else if(v.spirit===4){
    const count=+choice('spirit_count',t('moves'),[[1,t('one_move')],[2,t('two_moves')]],1);
    let cells=DA[realmChoice('spirit_source','from_tile')]+DA[realmChoice('spirit_destination','to_tile')];
    if(count===2)cells+=DA[realmChoice('spirit_source_two','second_from')]+DA[realmChoice('spirit_destination_two','second_to')];
    move=M('spirit',cost,0,0,0,cells);
  }else if([0,5,8,9].includes(v.spirit)){
    const at=realmChoice('spirit_realm','choose_tile');
    if(v.spirit===8)move=M('consolidate',at,cost);
    else if(v.spirit===5)move=M('spirit',cost,at,
      +choice('spirit_type',t('as_type'),HOUSE_KEYS.map((key,i)=>[i,t(key)]),0));
    else move=M('spirit',cost,at);
  }
  if(move)action('dragon_activate',t('activate'),move);
  label('spirit_effect',t('spirit_effect'+v.spirit),22,679,13);
}
