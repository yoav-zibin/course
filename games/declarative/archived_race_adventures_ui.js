const MARKS={A:'⚓',C:'✥',L:'◈',S:'◓',T:'★',W:'≋'};
const GEMS=['purple','white','yellow','blue','red'];
const GOLD={4:10,11:15,17:10,24:15,29:10,34:20};

function quest({v,t,names,active,label,piece,hit}){
  const choices=new Set(active?v.options.map(move=>move.to):[]);
  const walls=new Set([8,14,15,21,27]);
  label('distance',t('allowance',{n:v.allow}),25,103,21);
  for(let i=0;i<36;i++){
    const x=110+i%6*89,y=206+Math.floor(i/6)*80;
    const wall=walls.has(i);
    const options=choices.has(i);
    const gold=GOLD[i]&&!v.gone.includes(i)?GOLD[i]:0;
    piece('floor_'+i,wall?'stone':options?'path_active':i%2?'path_light':'path_dark',x,y);
    if(gold)piece('gold_'+i,'loot',x+21,y-19,String(gold));
    if(i===35)label('exit',t('exit'),x-24,y+24,15,'#2c3f4a');
    if(v.monster===i)piece('monster','monster',x,y,'✦');
    const pawns=v.pos.flatMap((pos,n)=>pos===i?[n]:[]);
    pawns.forEach((n,j)=>piece('hero_'+n,'team_'+n,x+(j-(pawns.length-1)/2)*19,y,String(n+1)));
    if(options)hit('to_'+i,x,y,84,76,t('go_label',{n:i+1}),{to:i});
  }
  for(const [i,name] of names.entries()){
    label('gold_total_'+i,(i+1)+' · '+t('gold_label',{name,n:v.gold[i]}),25+(i%2)*330,682+Math.floor(i/2)*35,18);
  }
}

function chariots({v,t,names,active,actor,tap,local,label,piece,hit,button}){
  const wrist=/^race_card_(\d+)$/.exec(tap);
  const car=v.cars[actor??v.my_seat];
  if(active&&wrist&&v.moves.some(m=>m.card===+wrist[1])){
    const card=+wrist[1];
    local.card=card===local.card?null:card;
  }
  const choices=active?v.moves.filter(m=>m.card===local.card):[];
  const unitX=49,unitY=46;
  const col=p=>((p%24)+24)%24;
  const xy=(p,l)=>{
    const c=col(p),last=c>=12;
    return [70+(last?23-c:c)*unitX,209+(last?275:0)+l*unitY];
  };
  label('round',t('meta',{round:v.round,laps:v.laps}),24,105,21);
  for(let c=0;c<24;c++){
    for(let l=0;l<4;l++){
      const [x,y]=xy(c,l);
      const open=l<3?Boolean((v.open[c]>>l)&1):v.box.includes(c);
      if(!open)continue;
      const choice=choices.find(m=>m.to>=0&&m.to<72&&col(m.to)===c&&m.lane===l);
      const type=choice?'track_active':l===3?'box':c===0?'finish_line':c%2?'track_light':'track_dark';
      piece('track_'+c+'_'+l,type,x,y,l===0?String(c+1):undefined);
      if(choice)hit('race_lane_'+l,x,y,47,45,t('square',{col:c+1,lane:l+1}),{card:choice.card,lane:l});
    }
  }
  for(const [i,u] of v.cars.entries()){
    if(u.status==='racing'){
      const [x,y]=xy(u.progress,u.lane);
      piece('car_'+i,'team_'+i,x+(Math.floor(Math.max(0,u.progress)/24)-1)*9,y,String(i+1));
    }
    const category=u.status==='racing'?u.saluted?'chip_saluted':'chip':u.status==='finished'?'chip_finished':'chip_out';
    label('standing_'+i,(i+1)+' · '+t(category,{name:names[i],lap:Math.min(3,Math.floor(Math.max(0,u.progress)/24)+1),cards:u.cards_left}),
      24+i%2*328,670+Math.floor(i/2)*26,16);
  }
  if(car?.hand?.length){
    label('hand',t('hand_label'),24,766,19);
    car.hand.forEach((value,i)=>{
      const x=57+i*73;
      piece('race_hand_'+i,v.moves.some(m=>m.card===value)?local.card===value?'card_selected':'card':'card_disabled',x,831,String(value));
    });
  }
  if(active){
    for(const value of new Set(v.moves.map(m=>m.card))){
      const x=57+car.hand.indexOf(value)*73;
      hit('race_card_'+value,x,831,67,72,String(value));
    }
    for(const m of choices.filter(m=>m.to>=72)){
      button('race_lane_'+m.lane,t('finish_move')+' '+(m.lane+1),{card:m.card,lane:m.lane});
    }
    if(!v.moves.length)button('pass',t('pass'),{pass:true});
    label('hint',t(v.moves.length?(local.card?'pick_square':'salute_hint'):'no_move'),24,723,17);
  }
}

function smugglers({v,t,names,actor,active,tap,local,label,piece,hit,button}){
  const choices=active?v.moves:[];
  const sources=new Set(choices.flatMap(m=>m.from==null?[]:[m.from]));
  const picked=/^smuggle_from_(-?\d+)$/.exec(tap);
  const origin=picked&&sources.has(+picked[1])?+picked[1]:local.from!=null&&sources.has(local.from)?local.from:[...sources][0];
  local.from=origin??null;
  const moves=choices.filter(m=>m.from===origin);
  const xy=n=>{
    if(n===-1)return [49,210];
    if(n===36)return [618,610];
    const row=Math.floor(n/6),column=n%6;
    return [105+(row%2?5-column:column)*87,230+row*66];
  };
  label('stock',t('deck',{count:v.deck_count}),24,107,20);
  const nm=v.pieces.map(list=>list.filter(p=>p===36).length);
  v.pieces.forEach((_,i)=>label('crew_'+i,(i+1)+' · '+t('player_line',{name:names[i],boat:nm[i],cards:v.hand_counts[i]}),
    24+i%2*326,138+Math.floor(i/2)*24,15));
  for(let i=-1;i<=36;i++){
    const [x,y]=xy(i), sym=v.track[i];
    const special=i===-1||i===36;
    const selectable=active&&sources.has(i);
    piece('island_'+i,special?'harbor':origin===i?'track_active':i%2?'track_light':'track_dark',x,y,
      special?i===-1?'◒':'⛵':MARKS[sym]);
    if(special)label('harbor_'+i,t(i===-1?'cave':'boat'),x-34,y+37,15);
    const participants=[];
    v.pieces.forEach((list,seat)=>{
      const count=list.filter(p=>p===i).length;
      if(count)participants.push([seat,count]);
    });
    participants.forEach(([seat,count],j)=>piece('token_'+i+'_'+seat,'team_'+seat,x+(j-(participants.length-1)/2)*15,y+17,String(count)));
    if(selectable){
      const name=special?t('cave'):t('square_label',{number:i+1,symbol:t('sym_'+sym),count:participants.reduce((n,[,num])=>n+num,0)});
      hit('smuggle_from_'+i,x,y,51,54,name);
    }
  }
  const back=moves.find(m=>m.kind==='back');
  if(back)button('smuggle_back',t('back_'+back.draw),{kind:'back',from:origin});
  if(choices.some(m=>m.kind==='end'))button('smuggle_end',t(v.actions?'end_turn':'pass_draw'),{kind:'end'});
  if(v.hand.length)label('hand',t('your_hand'),24,678,20);
  [...new Set(v.hand)].forEach((value,i)=>{
    const x=51+i%9*71,y=742+Math.floor(i/9)*70;
    const move=moves.find(m=>m.kind==='forward'&&m.card===value);
    const count=v.hand.filter(card=>card===value).length;
    piece('smuggle_card_'+i,move?'card':'card_disabled',x,y,MARKS[value]+(count>1?' ×'+count:''));
    if(move)hit('smuggle_play_'+value,x,y,67,72,t('card_label',{symbol:t('sym_'+value)}),
      {kind:'forward',from:origin,card:value});
  });
  if(active)label('hint',t(v.actions?'pick_more':'pick_smuggler',{left:3-v.actions}),24,856,17);
}

function niagara({v,t,names,actor,active,tap,local,label,piece,hit,button,scene}){
  const spots=[[99,282],[175,282],[248,282],[323,282],[400,282],[477,282],[555,213],[628,167],[555,349],[628,398]];
  const links=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[5,8],[8,9]];
  const moves=active?v.options.map((value,i)=>({command:JSON.parse(value),move:v.legal[i],index:i})):[];
  const forBoat=entry=>entry.command.type==='start'?entry.command.play:entry.command;
  const isCanoe=entry=>forBoat(entry).type==='canoe';
  const o=/^niagara_(boat|to)_(\d+)$/.exec(tap);
  if(active&&o){
    if(o[1]==='boat'){local.boat=+o[2];local.destination=null;}
    else local.destination=+o[2];
    local.page=0;
  }
  if(tap==='niagara_cancel'){local.boat=null;local.destination=null;local.page=0;}
  const selection=moves.filter(entry=>isCanoe(entry)&&forBoat(entry).boat===local.boat);
  const finalists=selection.filter(entry=>forBoat(entry).to===local.destination);
  const lastPage=Math.max(0,Math.ceil(finalists.length/11)-1);
  if(tap==='niagara_previous')local.page=Math.max(0,local.page-1);
  if(tap==='niagara_next')local.page=Math.min(lastPage,local.page+1);
  const nameGem=i=>t(GEMS[i]);
  const op=m=>m.kind==='none'?'—':t(m.kind,{gem:m.gem>=0?nameGem(m.gem):''});
  const place=p=>p<0?t('fallen'):p===0?t('jetty'):t('space',{n:p});
  function caption(m){
    if(m.type==='start')return t('reveal_and',{action:caption(m.play)});
    if(m.type==='buy')return t('buy',{boat:m.boat+1,gem:nameGem(m.gem)});
    if(m.type==='commit')return t('commit',{card:m.card||t('cloud')});
    if(m.type==='weather')return t(m.delta<0?'weather_down':'weather_up');
    if(m.type!=='canoe')return t(m.type);
    return t(m.victim<0?'canoe_move':'canoe_steal',{
      boat:m.boat+1,direction:t(m.direction==='up'?'upstream':'downstream'),
      place:place(m.to),pre:op(m.pre),post:op(m.post),victim:1+Math.floor(m.victim/2),
    });
  }
  label('round',t('round',{n:v.round})+'  ·  '+t('phase_'+v.phase),24,103,20);
  label('weather',t('weather_label')+' '+(v.weather>0?'+':'')+v.weather,24,140,16);
  label('flow',t('last_flow',{n:v.last_flow}),434,141,16);
  for(const [a,b] of links){
    const [x,y]=spots[a], [u,w]=spots[b];
    scene.paths.push({id:'river_'+a+'_'+b,points:[{x,y},{x:u,y:w}],color:'#6da5bc',width:23});
  }
  for(const [i,[x,y]] of spots.entries()){
    const open=selection.some(m=>forBoat(m).to===i);
    piece('river_space_'+i,open?'water_active':i===0?'harbor':i===7||i===9?'falls':'water',x,y,i===0?'⚓':String(i));
    if(open)hit('niagara_to_'+i,x,y,61,59,place(i));
    let seen=0;
    v.boats.forEach((list,seat)=>list.forEach((boat,k)=>{
      if(boat.p!==i)return;
      const cx=x-25+(seen%4)*15,cy=y+26+Math.floor(seen/4)*17;
      piece('canoe_'+seat+'_'+k,'team_'+seat,cx,cy,String(k+1));
      if(boat.g>=0)piece('boat_cargo_'+seat+'_'+k,'gem_'+boat.g,cx+8,cy-8);
      seen++;
    }));
  }
  v.areas.forEach((list,i)=>{
    const sum=list.reduce((n,q)=>n+q,0);
    const x=133+i*116,y=446;
    piece('stock_color_'+i,'gem_'+i,x-20,y);
    label('stock_'+i,nameGem(i)+' '+sum,x-8,y-8,14);
  });
  v.bank.forEach((list,i)=>{
    const x=25+(i%2)*325,y=492+Math.floor(i/2)*62;
    const publicCard=v.cards[i];
    const playerState=publicCard>=0?t('played',{card:publicCard||t('cloud')}):v.committed[i]?t('committed'):t('choosing');
    label('niagara_seat_'+i,names[i]+' · '+playerState,x,y,16);
    list.forEach((n,j)=>{
      piece('bank_color_'+i+'_'+j,'gem_'+j,x+7+j*55,y+26);
      label('bank_value_'+i+'_'+j,String(n),x+19+j*55,y+17,15);
    });
  });
  if(v.own_choice>=0)label('own',t('your_choice',{card:v.own_choice||t('cloud')}),24,700,19);
  if(!active)return;
  if(!selection.length){
    for(const boat of new Set(moves.filter(isCanoe).map(entry=>forBoat(entry).boat))){
      const p=v.boats[actor][boat].p;
      button('niagara_boat_'+boat,'◆ '+(boat+1)+' · '+place(p));
    }
  }
  if(local.boat!=null)button('niagara_cancel','×');
  for(const choice of moves.filter(entry=>!isCanoe(entry))){
    button('niagara_action_'+choice.index,caption(choice.command),choice.move);
  }
  const page=local.page*11;
  finalists.slice(page,page+11).forEach(entry=>button('niagara_action_'+entry.index,caption(entry.command),entry.move));
  if(local.page>0)button('niagara_previous','‹');
  if(local.page<lastPage)button('niagara_next','›');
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
    const local=previous?.key===key?{...previous}:{key,card:null,from:null,boat:null,destination:null,page:0};
    const scene={pieces:[],targets:[],controls:[],labels:[],paths:[]},moves=new Map();
    const label=(id,text,x,y,font_size=18,color='#fbebd3')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text)=>scene.pieces.push({id,type,text,position:{x,y},board:'main',actions:[]});
    const hit=(id,x,y,width,height,aria_label,move)=>{
      scene.targets.push({id,board:'main',position:{x,y},aria_label,color:'#00000000',
        hit_area:{x:-width/2,y:-height/2,width,height}});
      if(move)moves.set(id,move);
    };
    const button=(id,label,move)=>{
      scene.controls.push({id,kind:'button',label});
      if(move)moves.set(id,move);
    };
    const game=BOARD.kind,winner=v.winner;
    const terminal=game==='niagara'?t('winners',{names:v.winners.map(i=>names[i]).join(' · ')}):
      game==='heroquest'?(winner==null?t('draw'):t('wins',{name:names[winner]})):
      winner==null?t('nobody'):t('player_wins',{name:names[winner]});
    const activeKey={heroquest:'your_move',laurel_chariots:'your_turn',smugglers_tide:'pick_smuggler',niagara:'actor'}[game];
    const waitKey=game==='laurel_chariots'||game==='niagara'?'waiting':'waiting_for';
    label('title',t('title'),24,14,35);
    label('status',state.status==='over'?terminal:t(active?activeKey:waitKey,{name:names[turn]}),24,62,20,'#efd193');
    const render={heroquest:quest,laurel_chariots:chariots,smugglers_tide:smugglers,niagara};
    render[game]({v,state,t,names,actor,active,tap,local,scene,label,piece,hit,button});
    const move=active?moves.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
