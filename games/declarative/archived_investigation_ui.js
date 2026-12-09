function mapBoard(ctx,locations,nodes,canMove,move,flag=()=>false){
  const {label,piece,hit,scene}=ctx;
  const links=BOARD.links;
  const coords=BOARD.coords;
  for(const [i,j] of links){
    const [a,b]=[coords[i],coords[j]];
    scene.paths.push({id:'road_'+i+'_'+j,points:[{x:a[0],y:a[1]},{x:b[0],y:b[1]}],color:'#b19772',width:4});
  }
  for(const [i,name] of locations.entries()){
    const [x,y]=coords[i],enabled=canMove(i);
    const occupants=nodes.filter(token=>token.loc===i);
    piece('loc_'+i,enabled?'place_active':flag(i)?'place_flag':'place',x,y);
    label('loc_name_'+i,Array.from(name).slice(0,22).join(''),x-57,y+43,15);
    occupants.forEach((token,j)=>{
      const delta=(j-(occupants.length-1)/2)*20;
      piece('pawn_'+token.id,token.kind,x+delta,y,token.text);
    });
    if(enabled)hit('route_'+i,x,y,116,70,name,move(i));
  }
}

function cluedo(ctx){
  const {v,t,names,active,label,button}=ctx;
  const namesFor=v.card_names;
  const rooms=namesFor.slice(12);
  const phase=v.phase;
  const occupants=v.positions.flatMap((loc,i)=>v.eliminated[i]?[]:[{id:i,kind:'seat_'+i,loc,text:String(i+1)}]);
  mapBoard(ctx,rooms,occupants,i=>active&&v.reachable.includes(i),i=>({move_to:i}));
  label('die',t('roll_label',{roll:v.roll}),24,105,19);
  if(active)label('phase',t(phase+'_turn'),24,135,16);
  names.forEach((name,i)=>label('seat_name_'+i,(i+1)+' · '+name,24+i*161,172,16,v.eliminated[i]?'#c0b0b7':'#ffe1a4'));
  if(v.your_hand_labels.length){
    label('hand',t('your_hand')+' · '+v.your_hand_labels.slice(0,5).join('  /  '),24,623,16);
    if(v.your_hand_labels.length>5)label('extra_hand',v.your_hand_labels.slice(5).join('  /  '),24,644,16);
  }
  const evidence=v.shown_to_you.slice(-3);
  evidence.forEach((rec,i)=>label('shown_'+i,t('shown_line',{by:names[rec.by],card:namesFor[rec.card]}),24,665+i*27,17));
  const suggestion=v.suggestions[v.suggestions.length - 1];
  if(suggestion){
    const {seat,suspect,weapon,room,shown_by}=suggestion;
    label('suggestion',t('suggestion_line',{name:names[seat],suspect:namesFor[suspect],weapon:namesFor[weapon],
      room:namesFor[room],result:shown_by==null?t('shown_none'):t('shown_by',{by:names[shown_by]})}),24,755,15);
  }
  if(!active)return;
  if(phase==='move')button('accuse_start',t('accuse_button'),{accuse_start:true});
  else {
    const base=v.acc.suspect==null?0:v.acc.weapon==null?6:12;
    const count=base===12?9:6;
    for(let i=0;i<count;i++)button('pick_'+i,namesFor[base+i],{pick:i});
    if(phase==='suggest'&&v.acc.suspect==null)button('skip',t('end_turn'),{skip:true});
  }
}

function abbey(ctx){
  const {v,t,names,active,actor,tap,local,label,button,piece,hit}=ctx;
  const current=v.positions[actor];
  if(active&&['find_move','find_question','find_accuse'].includes(tap))local.mode=tap.slice(5);
  const rooms=BOARD.coords.map((_,i)=>t('room_'+i));
  const occupants=v.positions.flatMap((loc,i)=>v.eliminated[i]?[]:[{id:i,kind:'seat_'+i,loc,text:String(i+1)}]);
  mapBoard(ctx,rooms,occupants,i=>active&&local.mode==='move'&&BOARD.adj[current].includes(i),i=>({action:'move',room:i}));
  label('round',t('round_label',{round:v.round,total:20}),24,104,19);
  names.forEach((name,i)=>label('member_'+i,(i+1)+' · '+name+'  /  '+v.strikes[i],24+i*163,139,16));
  const trait=(attr,value)=>attr===0?t('order_'+value):t(attr===1?value?'beard_yes':'beard_no':value?'build_thin':'build_fat');
  const clue=v.clues[v.clues.length - 1];
  if(clue)label('latest',t('clue_reveal',{monk:t('monk_'+clue.monk),
    attr:t('attr_'+['order','beard','build'][clue.attr]),value:trait(clue.attr,clue.value)}),24,507,17);
  if(v.murderer>=0)label('culprit',t('murderer_revealed',{monk:t('monk_'+v.murderer)}),24,540,18);
  for(const [i,monk] of v.monks.entries()){
    const x=99+i%4*164,y=597+Math.floor(i/4)*112;
    const action=local.mode==='accuse'&&!v.cleared[i]?'accuse':
      local.mode==='question'&&monk.room===current&&!v.questioned[i]?'question':null;
    const matches=!v.cleared[i]&&v.clues.every(c=>monk[['order','beard','build'][c.attr]]===c.value);
    piece('monk_'+i,active&&action?'suspect_active':matches?'suspect':'suspect_cleared',x,y);
    label('monk_name_'+i,t('monk_'+i),x-65,y-37,16,matches?'#2f3d45':'#5b5e62');
    label('monk_order_'+i,trait(0,monk.order),x-65,y-12,14,'#35434a');
    label('monk_look_'+i,trait(1,monk.beard)+' / '+trait(2,monk.build),x-65,y+10,12,'#35434a');
    label('monk_room_'+i,rooms[monk.room],x-65,y+29,12,'#35434a');
    if(active&&action)hit('monk_'+action+'_'+i,x,y,147,92,t('monk_'+i),{action,monk:i});
  }
  if(active){
    for(const mode of ['move','question','accuse'])button('find_'+mode,t('mode_'+mode));
    label('hint',t('hint_'+local.mode),24,772,17);
  }
}

function dracula(ctx){
  const {v,t,names,active,actor,label}=ctx;
  const cities=BOARD.coords.map((_,i)=>t('city_'+i));
  const source=actor===0?v.dracula:v.hunters[actor-1];
  const tokens=v.hunters.map((loc,i)=>({id:i+1,kind:'seat_'+(i+1),loc,text:String(i+1)}));
  if(v.dracula>=0)tokens.push({id:0,kind:'seat_0',loc:v.dracula,text:'◈'});
  mapBoard(ctx,cities,tokens,i=>active&&(source===i||BOARD.adj[source].includes(i)),i=>({city:i}),i=>v.trail.includes(i));
  label('round',t('round_label',{round:v.round,total:12}),24,103,19);
  label('trail',v.trail.length?t('trail_label',{trail:v.trail.map(i=>cities[i]).join(' → ')}):t('trail_empty'),24,134,16);
  for(const [i,name] of names.entries()){
    const city=i===0?v.dracula:v.hunters[i-1];
    const role=t(i===0?'role_dracula':'role_hunter');
    label('hunter_'+i,city===-1?name+' · '+role:t('player_line',{name,role,city:cities[city]}),24+(i%2)*327,655+Math.floor(i/2)*32,16);
  }
  if(active)label('hint',t('tap_hint'),24,745,17);
}

function baker(ctx){
  const {v,t,names,actor,active,tap,local,label,button}=ctx;
  const locations=BOARD.coords.map((_,i)=>t('loc_'+i));
  const canAccuse=active&&v.positions[actor]===0;
  if(tap==='deduce_start'&&canAccuse)local.mode='accuse';
  if(tap==='deduce_clear'){local.mode='move';local.picks=[];}
  const picked=/^deduce_pick_(\d+)$/.exec(tap);
  if(canAccuse&&picked&&local.mode==='accuse'&&local.picks.length<3)local.picks=[...local.picks,+picked[1]];
  const tokens=v.positions.flatMap((loc,i)=>v.eliminated[i]?[]:[{id:i,kind:'seat_'+i,loc,text:String(i+1)}]);
  const found=new Set(v.foundClues.map(item=>item.location));
  mapBoard(ctx,locations,tokens,i=>active&&local.mode==='move'&&BOARD.adj[v.positions[actor]].includes(i),
    i=>({action:'move',to:i}),i=>found.has(i));
  label('moves',t('moves_label',{count:v.moves}),24,104,18);
  names.forEach((name,i)=>label('investigator_'+i,
    v.eliminated[i]?t('player_out',{name}):t('player_line',{name,strikes:v.strikes[i],location:locations[v.positions[i]]}),
    24+i%2*325,134+Math.floor(i/2)*27,15));
  const facts=['culprit','weapon','motive'];
  const values=['suspect','weapon','motive'];
  for(const [i,c] of v.foundClues.entries()){
    const which=c.kind%3, name=values[which];
    const clue=t('clue_'+facts[which]+'_'+(c.kind<3?'not':'is'),{[name]:t(name+'_'+c.value)});
    label('clue_'+i,t('clue_line',{location:locations[c.location],clue}),24,648+i*23,15);
  }
  if(v.solution)label('solution',t('solution_line',{culprit:t('suspect_'+v.solution.culprit),
    weapon:t('weapon_'+v.solution.weapon),motive:t('motive_'+v.solution.motive)}),24,874,18);
  if(canAccuse&&local.mode==='move')button('deduce_start',t('accuse_title'));
  if(canAccuse&&local.mode==='accuse'){
    const n=local.picks.length;
    if(n<3){
      for(let i=0;i<(n===0?6:4);i++)button('deduce_pick_'+i,t(values[n]+'_'+i));
    }else{
      const [culprit,weapon,motive]=local.picks;
      button('deduce_submit',t('accuse_button'),{action:'accuse',culprit,weapon,motive});
    }
    if(n)label('selected',local.picks.map((value,i)=>t(values[i]+'_'+value)).join(' · '),24,874,17);
    button('deduce_clear','×');
  }
}

function micro(ctx){
  const {v,t,names,active,tap,local,label,piece,hit,button}=ctx;
  if(tap==='micro_search'||tap==='micro_answer')local.mode=tap.slice(6);
  const selected=local.mode==='answer'?'answer':'search';
  const [foundRow,foundCol]=v.clues[v.question]??[-1,-1];
  label('question',t('current_question',{number:Math.min(3,v.question+1)}),23,105,21);
  label('searches',t('searches_left',{count:v.searchesLeft}),317,109,17);
  label('misses',t('strikes',{count:v.strikes}),508,109,17);
  const marks=['≡','⋮','◆'];
  for(let i=0;i<5;i++){
    label('letter_'+i,String(i+1),142+i*94,160,16);
    label('row_'+i,String(i+1),67,211+i*94,16);
  }
  for(const [i,value] of v.grid.entries()){
    const r=Math.floor(i/5),c=i%5;
    const x=151+c*94,y=227+r*94;
    const group=value<0?-1:value===9?3:Math.floor(value/3);
    const revealed=group>=0&&group<=2;
    const marked=(foundRow===-1||foundRow===r)&&(foundCol===-1||foundCol===c)&&(foundRow>=0||foundCol>=0);
    piece('cell_'+i,revealed?'evidence_'+group:group===3?'empty':marked?'area_hint':(r+c)%2?'city_light':'city_dark',x,y,
      revealed?marks[group]+' '+(value%3+1):group===3?'·':'');
    const key=['cell_row_clue','cell_col_clue','cell_answer','cell_empty'][group]??'cell_unsearched';
    if(active&&(selected==='answer'||value<0))hit(selected+'_'+i,x,y,88,88,
      t(key,{row:r+1,column:c+1,question:value%3+1}),{[selected]:i});
  }
  v.clues.forEach(([row,col],i)=>label('clue_'+i,t('question_line',{
    number:i+1,row:row>=0?row+1:t('unknown'),column:col>=0?col+1:t('unknown')}),24,700+i*29,17));
  if(active){
    if(selected!=='search')button('micro_search',t('mode_search'));
    if(selected!=='answer')button('micro_answer',t('mode_answer'));
  }
}

const gameUI={
  reduce(message,previous){
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view,actor=state.acting_for_player_index,turn=state.turn_of_player_indices?.[0];
    const active=state.status==='ongoing'&&!state.replay&&actor!=null&&actor===turn;
    const tap=event?.type==='tap'?event.id:'';
    const names=state.players.map(p=>Array.from(p.name).slice(0,14).join(''));
    const strings={...WORDS,...state.strings};
    const t=(key,args={})=>(strings[key]??key).replace(/\{(\w+)\}/g,(_,arg)=>args[arg]??'');
    const key=state.move_count+':'+actor;
    const local=previous?.key===key?{...previous}:{key,mode:'move',picks:[]};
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
    const game=BOARD.kind;
    const suspicion=game==='cluedo',cooperative=game==='micromacro';
    const winning=v.winners??(v.winner==null?[]:[v.winner]);
    let terminal;
    if(suspicion){
      terminal=v.draw?t('tie'):v.last_accusation?.right?t('won_line',{name:names[v.winner],suspect:v.card_names[v.solution?.[0]],
        weapon:v.card_names[v.solution?.[1]],room:v.card_names[v.solution?.[2]]}):t('wins',{name:names[v.winner]});
    }else if(game==='fury_of_dracula'){
      terminal=v.caught?t('status_caught',{city:t('city_'+v.dracula)}):t('status_matured',{rounds:12});
    }else if(cooperative)terminal=t(winning.length?'case_solved':'case_failed');
    else terminal=winning.length===1?t('wins',{name:names[winning[0]]}):t('tie');
    const args={name:names[turn],names:names[turn]};
    const status=state.status==='over'?terminal:active?suspicion?names[turn]:t('your_move',args):
      t(suspicion?'waiting':game==='fury_of_dracula'&&turn===0?'status_dracula_turn':'waiting_for',args);
    label('title',t('title'),24,14,35);
    label('status',status,24,62,20,'#f3cf8f');
    const render={cluedo,mystery_of_the_abbey:abbey,fury_of_dracula:dracula,baker_street:baker,micromacro:micro};
    render[game]({v,state,t,names,actor,active,tap,local,scene,label,piece,hit,button});
    const move=active?moves.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
