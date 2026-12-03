const HOUSE_KEYS=['merchants','soldiers','farmers','seasons','winds','dragons'];
const SPECIAL_GLYPHS=['春夏秋冬','↑→↓←','◇✦★'];

function renderDragon({v,t,names,active,tap,local,label,piece,hit,button,choice}){
  const M=DM;
  const castle=DC.layouts[v.layout];
  const type=c=>c==='.'?'void':c==='_'?'down':'dragon_'+dtype(c);
  const glyph=c=>{
    if(c==='.')return '';
    if(c==='_')return '◆';
    const tile=DC.faces[DA.indexOf(c)];
    return tile.number||SPECIAL_GLYPHS[tile.type-3][tile.symbol-1];
  };
  const face=c=>c==='.'?t('empty'):c==='_'?t('facedown'):
    t(HOUSE_KEYS[dtype(c)])+' '+glyph(c);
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
  const over=v.phase==='over';
  const wrapped=(id,value,x,y,size,columns,color)=>{
    const lines=[];
    // Wide characters use roughly twice the space of the average Latin letter.
    const width=text=>Array.from(text).reduce((sum,c)=>sum+(/[\u2e80-\uffef]/u.test(c)?2:1),0);
    let line='';
    for(const word of value.match(/[^\s\u2e80-\uffef]+|[\u2e80-\uffef]/gu)??[]){
      const space=line&&!/[\u2e80-\uffef]/u.test(line.slice(-1)+word[0])?' ':'';
      if(line&&width(line+space+word)>columns){lines.push(line);line='';}
      line+=(line?space:'')+word;
    }
    if(line)lines.push(line);
    lines.forEach((text,i)=>label(id+'_'+i,text,x,y+i*(size+3),size,color));
  };

  if(over){
    const winners=v.winners.map(i=>names[i]);
    wrapped('status',t('winner',{players:winners.join(' · ')}),22,55,19,44,'#f5d781');
  }else{
    label('status',t(active?'your_turn':'waiting',{player:names[v.actor]}),22,55,20,'#f5d781');
    const round=v.firedCountdown?t('final_round'):t('round',{n:v.round});
    label('round',round+' · '+t('countdown',{n:Math.min(v.totalCountdown,v.n),max:v.n}),22,83,15);
  }
  const window=v.phase==='shrine'?dshrineWindow(v.event):{cells:'',limit:0,minimum:0};
  const hint=window.minimum?t('faith_shrines',{n:window.minimum}):v.phase==='second'?face(v.held)+' · '+t('help_second'):
    v.phase==='place'?[...v.held].map(face).join(' / ')+' · '+t('help_place'):t('help_'+v.phase);
  wrapped('hint',hint,22,110,15,56);
  label('castle_head',t('castle_title'),22,151,20);
  label('realm_head',t('realm_of',{player:names[realm]}),22,438,19);

  const castleWidth=438/castle.width;
  const focus=/^dragon_castle_(\d+)$/.exec(tap);
  if(focus)local.fields.spirit_castle=focus[1];
  for(const [i,c] of [...v.castleTop].entries()){
    const picked=i===v.pickCell&&v.phase==='second';
    if(c==='.'&&!picked)continue;
    const x=21+(i%castle.width+0.5)*castleWidth,y=198+Math.floor(i/castle.width)*27;
    const height=Number(v.castleHeight[i]);
    const move=!eligible.has(i)?null:v.phase==='start'?M('take',i,-2):
      c===v.held&&legal(M('pair',i,-2))?M('pair',i,-2):null;
    if(picked||move)piece('castle_mark_'+i,move?'dragon_legal':'dragon_selected',x,y);
    piece('top_'+i,type(c),x,y,String(glyph(c)));
    if(height)label('castle_height_'+i,String(height),x+8,y+2,9,'#2b4140');
    if(move||(active&&local.spirit&&c!=='.'))hit('dragon_castle_'+i,x,y,38,27,
      central(i)+' · '+face(c)+' · '+t('floor',{n:height}),move);
  }

  const held=v.phase==='place'&&active&&v.held.length>1?
    +choice('dragon_held',t('held'),[...v.held].map((c,i)=>[i,face(c)]),0):0;
  const realmSelect=/^dragon_realm_(\d+)$/.exec(tap);
  if(realmSelect)local.fields.spirit_realm=realmSelect[1];
  const shrineSet=window.cells,shrineLimit=Math.min(window.limit,p.pool);
  if(!local.shrines)local.shrines='';
  if(realmSelect&&active&&shrineSet.includes(DA[+realmSelect[1]])){
    const c=DA[+realmSelect[1]];
    if(local.shrines.includes(c))local.shrines=local.shrines.replace(c,'');
    else if(local.shrines.length<shrineLimit)local.shrines+=c;
  }
  const groups=active&&v.phase==='consolidate'?dnormal(publicState.players[realm]):[];
  const groupAt=new Map(groups.flatMap(g=>g.map(i=>[i,g[0]])));
  const free=new Set(active&&v.phase==='place'?dfree(publicState.players[realm]):[]);
  for(const [i,position] of DC.realm_cells.entries()){
    const x=39+position%6*35,y=481+Math.floor(position/6)*30,c=p.top[i];
    const selected=local.shrines.includes(DA[i]);
    const shrineOption=shrineSet.includes(DA[i])&&(selected||local.shrines.length<shrineLimit);
    const move=groupAt.has(i)?M('consolidate',groupAt.get(i),-2):
      free.has(i)&&legal(M('place',held,i))?M('place',held,i):null;
    if(selected||move||(active&&shrineOption))piece('realm_mark_'+i,selected?'dragon_selected':'dragon_legal',x,y);
    piece('realm_'+i,type(c),x,y,p.shrines[i]==='1'||selected?'⌂':String(glyph(c)));
    if(Number(heights[i])>0)label('realm_height_'+i,heights[i],x+8,y+3,9,'#2b4140');
    if(move||(active&&(shrineOption||local.spirit)))hit('dragon_realm_'+i,x,y,35,30,
      cell(i)+' · '+(selected||p.shrines[i]==='1'?t('built_shrine'):face(c)),move);
  }

  v.players.forEach((q,i)=>{
    const y=446+i*52;
    const color=i===v.actor||v.winners.includes(i)?'#f5d781':'#fff2d9';
    const summary=names[i]+' · '+t('points',{n:v.totals[i]??q.vp});
    label('player_'+i,summary,245,y,15,color);
    const counts={pool:q.pool,shrines:[...q.shrines].filter(c=>c==='1').length,tokens:q.countdown};
    if(over){
      const shrineVP=q.height.split(',').reduce((sum,h,j)=>sum+(q.shrines[j]==='1'?Math.min(3,Number(h)):0),0);
      wrapped('total_'+i,t('score_parts',{sets:q.vp,shrines:shrineVP,tokens:q.countdown*2,dragon:v.totals[i]-q.vp-shrineVP-q.countdown*2}),245,y+19,12,32);
    }else wrapped('supply_'+i,t('supplies',counts),245,y+19,12,33);
  });
  if(tap==='dragon_spirit_panel')local.spirit=!local.spirit;
  const detail=active&&local.spirit?'spirit':'dragon';
  const card=v[detail];
  label('card_name',t(detail)+' · '+t(detail+card),22,655,16,'#f5d781');
  wrapped('card_effect',t(detail+'_effect'+card),22,680,13,62);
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
    groups.forEach(g=>action('dragon_group_'+g[0],
      t('consolidate_action',{n:g.length,cell:cell(g[0])}),M('consolidate',g[0],-2)));
  }
  if(v.phase==='shrine'){
    action('dragon_shrine_confirm',local.shrines.length?t('shrine_action',{n:local.shrines.length}):t('skip_shrines'),M('shrine',0,0,0,0,local.shrines));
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
  const spiritPhase=v.spirit===1?['start','second'].includes(v.phase):
    [3,6].includes(v.spirit)?v.phase==='second':v.spirit===8?v.phase==='consolidate':
    v.phase!=='consolidate'||[0,5,9].includes(v.spirit);
  if(v.usedSpirit||!spiritPhase||['shrine','score'].includes(v.phase))return;
  const costs=[...(p.pool?[[-1,t('pay_shrine')]]:[]),...[...p.top].flatMap((c,i)=>
    c!=='.'&&c!=='_'&&p.shrines[i]==='0'?[[i,t('pay_tile',{cell:cell(i),tile:face(c)})]]:[])];
  if(!costs.length)return;
  button('dragon_spirit_panel',local.spirit?t('show_dragon'):t('spirit_optional')+' · '+t('spirit'+v.spirit));
  if(!local.spirit)return;
  const cost=+choice('spirit_cost',t('payment'),costs,-1);
  const spots=DC.realm_cells.map((_,i)=>[i,cell(i)]);
  const realmChoice=(id,key)=>+choice(id,t(key),spots,0);
  const castleSpots=[...v.castleTop].flatMap((c,i)=>c==='.'?[]:[[i,central(i)+' · '+face(c)]]);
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
}
