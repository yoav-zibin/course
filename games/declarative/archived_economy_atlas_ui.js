const MARK=['◆','●','▲','■','✦','✚'];
const MAT=['⛏','⚒','▧','⚓'];
const CURES=['red','blue','yellow','black'];

function atlas(ctx) {
  const {kind,v,t,names,actor,active,tap,local,label,piece,hit,button,scene}=ctx;
  const coords=BOARD.coords,nodes=BOARD.nodes.map(key=>t(key));
  const options=active?v.board_options:[];
  const steam=kind==='age_of_steam',brass=kind==='brass_lancashire',railway=kind==='railway_1830';
  const empire=kind==='imperial',health=kind==='pandemic_legacy';
  const selecting=/^market_select_(\d+)$/.exec(tap);
  if(active&&selecting)local.slot=local.slot===+selecting[1]?null:+selecting[1];
  if(tap==='market_reset')local.slot=null;
  const links=v.links??[];
  const title=steam||railway?t('phase_'+v.phase):brass?t('moves_info',{moves:v.moves,total:v.movesTotal}):
    empire?t('phase_line',{round:v.round}):t('actions_left',{count:4-v.actions});
  label('market_phase',title,23,102,20);
  for(const [i,name] of names.entries()){
    const n=steam?v.finalScore[i]:brass?v.points[i]:health?v.positions[i]+1:v.wealth[i];
    const money=health?'':(v.cash??v.coins)[i];
    label('account_'+i,MARK[i]+' '+name+' · '+n+(money===''?'':'  /  '+money),
      23+i%2*327,137+Math.floor(i/2)*27,15);
  }
  const linksMoves=options.filter(m=>m.action==='link'||m.action==='lay'||steam&&m.action==='build');
  const stock=options.filter(m=>m.action==='deliver');
  const destinations=options.filter(m=>m.action==='move');
  const starts=new Set(destinations.map(m=>m.from));
  for(const [i,[a,b]] of BOARD.edges.entries()){
    const [x1,y1]=coords[a],[x2,y2]=coords[b],x=(x1+x2)/2,y=(y1+y2)/2;
    const controlled=links[i]>=0;
    const move=linksMoves.find(m=>(m.edge??m.link)===i);
    const transit=stock.find(m=>m.good===local.slot&&m.link===i);
    const hot=Boolean(move||transit);
    scene.paths.push({id:'route_'+i,points:[{x:x1,y:y1},{x:x2,y:y2}],
      color:controlled?BOARD.colors[links[i]]:hot?'#d8e6b1':'#829c97',width:controlled?8:hot?5:3});
    if(hot){
      piece('rail_button_'+i,'edge_hot',x,y,transit?'⇢':'+');
      hit(transit?'ship_'+i:'route_'+(move.action==='link'?'edge':move.action)+'_'+i,x,y,39,38,nodes[a]+' · '+nodes[b],transit??move);
    }
  }
  for(const [i,[x,y]] of coords.entries()){
    const m=health?destinations.find(m=>m.to===i):empire?destinations.find(m=>m.from===local.slot&&m.to===i):null;
    const selectable=brass&&options.some(m=>m.action==='build'&&m.town===i)||empire&&starts.has(i);
    piece('city_'+i,m||selectable?'town_hot':local.slot===i?'town_selected':'town',x,y);
    label('name_'+i,Array.from(nodes[i]).slice(0,20).join(''),x-44,y+38,14);
    if(m)hit('to_'+i,x,y,74,61,nodes[i],m);
    else if(selectable)hit('market_select_'+i,x,y,74,61,nodes[i]);
    if(steam){
      const goods=v.goodCity.flatMap((at,g)=>at===i&&!v.goodDelivered[g]?[g]:[]);
      goods.forEach((g,j)=>{
        const px=x+(j-(goods.length-1)/2)*22;
        piece('good_'+g,'cargo_'+v.goodColour[g],px,y,String(g+1));
      });
    }
    if(brass)for(let j=0;j<2;j++){
      const index=i*2+j;
      if(v.slotOwner[index]>=0)piece('industry_'+index,'player_'+v.slotOwner[index],x-14+j*28,y,MAT[v.slotKind[index]]);
    }
    if(empire&&v.owner[i]>=0)piece('army_'+i,'player_'+v.owner[i],x,y,String(v.count[i]));
    if(health){
      const occupants=v.positions.flatMap((at,seat)=>at===i?[seat]:[]);
      occupants.forEach((seat,j)=>piece('worker_'+seat,'player_'+seat,x+(j-(occupants.length-1)/2)*17,y+14,String(seat+1)));
      piece('infection_'+i,'cargo_'+BOARD.diseases[i],x,y-11,String(v.cubes[i]));
    }
  }
  if(steam){
    for(const [g,dest] of v.goodDest.entries()){
      if(v.goodDelivered[g])continue;
      const description=(g+1)+' · '+nodes[v.goodCity[g]]+' ⇢ '+nodes[dest];
      label('good_line_'+g,description,24+(g%2)*327,645+Math.floor(g/2)*23,15);
      if(stock.some(m=>m.good===g))button('market_select_'+g,t('deliver_button',{good:g+1,link:description})+' · '+description);
    }
  }
  if(railway)BOARD.companies.forEach((key,i)=>{
    const short=t(key);
    label('corporation_'+i,short+' · '+v.prices[i]+'  /  '+(v.treasury[i]<0?'—':v.treasury[i]),24+i*164,655,16);
    label('shares_'+i,names.map((_,seat)=>String(v.shares[seat][i])).join(' · '),24+i*164,682,15);
  });
  if(empire)BOARD.companies.forEach((key,i)=>{
    label('corporation_'+i,t(key)+' · '+v.treasury[i],24+(i%2)*327,644+Math.floor(i/2)*43,17);
    if(v.controllers[i]>=0)label('chief_'+i,names[v.controllers[i]],24+(i%2)*327,665+Math.floor(i/2)*43,14);
  });
  if(brass)BOARD.industry.forEach((key,i)=>label('stock_'+i,MAT[i]+' '+t(key)+' · '+v.supply[i],24+i*164,654,15));
  if(health){
    label('outbreaks',t('outbreaks',{count:v.outbreaks}),24,645,18);
    label('cards_left',t('draw_left',{count:v.drawLeft})+' · '+t('inf_left',{count:v.infLeft}),324,645,15);
    CURES.forEach((name,i)=>label('cure_status_'+i,t('disease_'+name)+' '+(v.cured[i]?'✓':'–'),24+i*165,683,16));
    label('hand',t('hand_label')+' · '+v.hand.slice(0,8).map(c=>nodes[c]).join(' / '),24,724,16);
  }
  if(!active)return;
  if(local.slot!=null)button('market_reset','×');
  for(const m of options){
    if(linksMoves.includes(m)||m.action==='deliver'||m.action==='move')continue;
    if(m.action==='build'&&brass){
      if(m.town!==local.slot)continue;
      const name=t(BOARD.industry[m.industry])+' · '+(m.slot+1);
      button('build_'+m.town+'_'+m.slot+'_'+m.industry,name,m);
    }else if(m.action==='buy'&&railway)button('buy_'+m.company,t('buy_button',{company:t(BOARD.companies[m.company])}),m);
    else if(m.action==='buy'&&empire)button('buy_'+m.power+'_'+m.bond,
      t('buy_button',{power:t(BOARD.companies[m.power]),value:BOARD.bonds[m.bond],cost:BOARD.bonds[m.bond]}),m);
    else if(empire&&m.power!=null)button(m.action+'_'+m.power,
      t(m.action+'_button',{power:t(BOARD.companies[m.power])}),m);
    else if(health&&m.action==='cure')button('cure_'+m.disease,t('cure_label',{disease:t('disease_'+CURES[m.disease])}),m);
    else if(m.action!=='bid')button(m.action,t(m.action+'_button'),m);
  }
}

function frontier({v,t,names,active,label,piece,hit,button}){
  const xy=i=>[43+(i%15)*42,228+Math.floor(i/15)*42];
  const cities=BOARD.cities.flat();
  const playable=new Set(active?v.legal:[]);
  label('round',t('meta',{round:v.round,points:v.points_left,track:v.track_left,threshold:v.threshold}),24,104,19);
  names.forEach((name,i)=>label('standing_'+i,MARK[i]+' '+name+' · '+v.scores[i],
    24+i%3*216,146+Math.floor(i/3)*24,16));
  BOARD.rows.forEach((row,r)=>[...row].forEach((terrain,c)=>{
    if(terrain===' ')return;
    const i=r*15+c,[x,y]=xy(i),mine=v.my_cities.some(id=>cities[id]===i);
    const type=terrain==='^'?'ridge':terrain==='~'?'stream':r%2?'grass_light':'grass_dark';
    piece('site_'+i,mine?'town_hot':type,x,y,mine?'◆':terrain==='^'?'∧':terrain==='~'?'≋':undefined);
    if(active&&v.phase==='start')hit('start_'+i,x,y,36,36,String(r+1)+' / '+String(c+1),{start:i});
  }));
  const built=new Map(v.track);
  BOARD.edges.forEach(([a,b,cost],i)=>{
    if(!built.has(i)&&!playable.has(i))return;
    const [x,y]=xy(a),[u,w]=xy(b),cx=(x+u)/2,cy=(y+w)/2;
    piece('track_'+i,built.has(i)?'rail_'+built.get(i):'rail_open',cx,cy,undefined,Math.atan2(w-y,u-x)*180/Math.PI,
      Math.hypot(u-x,w-y)/42);
    if(playable.has(i)){
      piece('track_point_'+i,'edge_hot',cx,cy,String(cost));
      hit('edge_'+i,cx,cy,25,25,t('build',{cost,from:a,to:b}),{edge:i});
    }
  });
  v.starts.forEach((n,i)=>{
    if(n==null)return;
    const [x,y]=xy(n);
    piece('start_marker_'+i,'player_'+i,x+(i-2)*6,y-8,String(i+1));
  });
  if(v.my_cities.length)label('objectives',t('your_cities')+' · '+v.my_cities.map(n=>{
    const region='YROBG'[Math.floor(n/7)];
    return t('region_'+region)+' '+(n%7+1)+(v.connected.includes(n)?' ✓':'');
  }).join(' / '),24,697,16);
  if(active&&v.phase==='build'&&(v.built>0||!v.legal.length))button('end',t('end_turn'),{end:true});
}

function civics({kind,v,t,names,active,label,piece,hit,button}){
  const florence=kind==='princes_of_florence';
  if(florence){
    label('round',t('round_label',{round:v.round,total:8,n:v.round}),24,101,20);
    piece('auction','auction',338,303,'◆');
    label('item',t('item_'+v.item),237,193,23,'#283940');
    label('high_bid',v.bidder<0?t('no_bid'):t('current_bid',{bid:v.bid,amount:v.bid})+' · '+names[v.bidder],24,438,21);
    for(const [i,name] of names.entries()){
      const x=24+i%2*325,y=488+Math.floor(i/2)*72;
      label('estate_'+i,MARK[i]+' '+name+' · '+v.florins[i]+'  /  '+v.points[i],x,y,17,v.passed[i]?'#b4aca6':'#fce3b7');
      label('items_'+i,v.estates[i].slice(-4).map(key=>t('item_'+key)).join(' / ')||t('estate_empty'),x,y+28,14);
    }
    if(active)button('pass',t('pass_button'),{action:'pass',amount:0});
    return;
  }
  label('age',t('age_line',{age:v.age,turn:v.turnsInAge,turns:v.turnsInAge}),24,102,22);
  const income=v.food.map((f,i)=>[f,v.stone[i],v.scores[i]]);
  for(const [i,[food,stone,score]] of income.entries()){
    label('culture_'+i,MARK[i]+' '+names[i]+' ·  ◒ '+food+'   ◆ '+stone+'   ★ '+score,
      24+i%2*327,144+Math.floor(i/2)*31,17);
  }
  const face=v.row;
  const legal=active?v.board_options:[];
  face.forEach((id,i)=>{
    const x=83+i%5*129,y=307+Math.floor(i/5)*162;
    const move=legal.find(m=>m.action==='take'&&m.card===id);
    piece('civic_'+id,move?'civic_hot':'civic',x,y,MAT[id%4]);
    label('civic_name_'+id,t(BOARD.cards[id]),x-52,y-49,15,'#273b43');
    label('civic_cost_'+id,'◒ '+BOARD.food[id]+'   ◆ '+BOARD.stone[id],x-42,y+25,17,'#273b43');
    label('civic_vp_'+id,'★ '+BOARD.points[id],x-25,y+47,17,'#273b43');
    if(move)hit('take_'+id,x,y,118,126,t(BOARD.cards[id]),move);
  });
  label('tableau',t('row_label'),24,217,18);
  names.forEach((name,i)=>{
    const cards=v.taken[i].slice(-5).map(id=>t(BOARD.cards[id]));
    if(cards.length)label('history_'+i,name+' · '+cards.join(' / '),24,650+i*22,14);
  });
  legal.filter(m=>m.action!=='take').forEach(m=>button(m.action,t(m.action+'_button'),m));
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
    const local=previous?.key===key?{...previous}:{key,slot:null,amount:null};
    const scene={pieces:[],targets:[],controls:[],labels:[],paths:[]},moves=new Map();
    const label=(id,text,x,y,font_size=18,color='#f7ead4')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text,rotation,scale)=>scene.pieces.push({id,type,text,position:{x,y},board:'main',actions:[],rotation,scale});
    const hit=(id,x,y,width,height,aria_label,move)=>{
      scene.targets.push({id,board:'main',position:{x,y},aria_label,color:'#00000000',
        hit_area:{x:-width/2,y:-height/2,width,height}});
      if(move)moves.set(id,move);
    };
    const button=(id,label,move)=>{
      scene.controls.push({id,label,kind:'button'});
      if(move)moves.set(id,move);
    };
    const kind=BOARD.kind;
    const health=kind==='pandemic_legacy',florence=kind==='princes_of_florence',front=kind==='frontier_rails';
    const winners=v.winners;
    const status=state.status==='over'?health?t(v.won?'team_wins':'team_loses'):
      winners.length===1?t(front?'player_wins':'wins',{name:names[winners[0]]}):
      front?t('players_win',{names:winners.map(i=>names[i]).join(' · ')}):t('tie'):
      active?t(front?v.phase==='start'?'start_hint':'build_hint':'your_move',{name:names[turn]}):
      t(front?v.phase==='start'?'waiting_start':'waiting_build':'waiting_for',{name:names[turn],names:names[turn]});
    label('title',t('title'),24,14,35);
    label('status',status,24,64,19,'#f1d396');
    const context={kind,v,state,t,names,actor,active,tap,local,label,piece,hit,button,scene};
    if(front)frontier(context);
    else if(florence||kind==='through_the_ages')civics(context);
    else atlas(context);
    if(active&&(florence||kind==='age_of_steam'&&v.phase==='bid')){
      const wallet=(v.florins??v.cash)[actor],step=florence?10:1,min=florence?v.bid+10:0;
      const max=Math.floor(Math.min(wallet,florence?1000:99)/step)*step;
      if(max>=min){
        if(event?.type==='change'&&event.id==='amount'&&Number.isFinite(event.value)){
          local.amount=Math.max(min,Math.min(max,Math.floor(event.value/step)*step));
        }
        const amount=local.amount??min;
        scene.controls.push({id:'amount',kind:'number',label:t('bid_amount'),value:amount,min,max,step});
        button('bid',t('bid_button',{amount,bid:amount})+' · '+amount,{action:'bid',amount});
      }
    }
    const move=active?moves.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
