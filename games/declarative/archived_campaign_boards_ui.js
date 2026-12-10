const ICONS=['◆','●','▲','■','✦','✚'];
const ACTION_KEYS=['choose_character','choose_first','draw_movement','end_turn','move_power','step','stop_moving','special',
  'use_item','attempt','select_dice','roll_selected','reroll','modify','item_die','ask_assist','finish_assist',
  'resolve_all','resolve_wilds','use_item','ask_recorder','decline','finish_challenge','refresh','finish_refresh',
  'discard_power','keep_power','choose_movement'];
const REGION_NAMES={S:'setup_move',H:'sell_move',B:'border_move',N:'knight_move',X:'expand_move',A:'alliance_move',
  R:'deserter_move',b:'extra_border',n:'extra_knight',x:'extra_expand',F:'finish',D:'draw_deck',M:'draw_market'};
const cellName=i=>String.fromCharCode(65+i%12)+(1+Math.floor(i/12));
const spotName=n=>n<0?'—':String(Math.floor(n/16)+1)+' · '+'ABCD'[n%4]+(Math.floor(n%16/4)+1);
const domainCard=i=>i>=0?'ABCD'[Math.floor(i/15)]+String(i%15+1):'—';
const bannerCard=(key,t)=>/^s[234][012]$/.test(key)?t('section_card',{count:key[1],section:t(['left','center','right'][+key[2]])}):
  t(key==='rally'?'rally_card':key);

function domainBoard(ctx){
  const {v,t,names,label,piece,hit,active,local}=ctx;
  const terrain={F:'forest',M:'field',V:'village',D:'mine',G:'mine',S:'mine',C:'mine',R:'mine'};
  const xy=i=>[54+i%12*51,197+Math.floor(i/12)*43];
  const possible=new Set(ctx.options.filter(item=>local.group==null||item.group===local.group).map(item=>item.loc));
  label('count',t('resources',{cash:v.cash[v.seat],gold:v.gold?.[v.seat],vp:v.vp[v.seat]})+' · '+t(v.phase),24,100,20);
  names.forEach((name,i)=>label('noble_'+i,ICONS[i]+' '+name+' · '+v.vp[i]+'  /  '+v.cash[i],
    24+i%2*328,134+Math.floor(i/2)*23,16));
  for(const [i,land] of [...v.terrain].entries()){
    const [x,y]=xy(i),owner=v.owners[i],figure=v.figures[i];
    const selected=local.loc===i;
    const own=owner!=='.'&&owner!=null;
    const tile=selected?'highlight':terrain[land]??'field';
    piece('map_'+i,tile,x,y,land==='F'?'✣':land==='V'?'⌂':!['F','M'].includes(land)?'◈':undefined);
    if(own){
      const num=owner.charCodeAt(0)-(owner>='a'?97:65);
      if(num>=0&&num<5)piece('claim_'+i,'banner_'+num,x+13,y-11);
    }
    if(figure&&figure!=='.')piece('figure_'+i,'marker',x,y,figure);
    if(v.castles.includes(i))piece('castle_'+i,'tower',x,y,'♜');
    if(active&&possible.has(i))hit('campaign_loc_'+i,x,y,47,41,cellName(i));
  }
  for(const [i,border] of [...v.borders].entries()){
    if(border==='0')continue;
    const edge=i<132?[Math.floor(i/11)*12+i%11,Math.floor(i/11)*12+i%11+1]:[i-132,i-120];
    const [[x,y],[a,b]]=edge.map(xy);
    piece('border_'+i,'road',(x+a)/2,(y+b)/2,undefined,y===b?90:0);
  }
  if(v.ownHand)label('hand',t('inventory')+' · '+[...v.ownHand].map(c=>domainCard(BOARD.alphabet.indexOf(c))).join(' / '),24,739,16);
}

function valley(ctx){
  const {v,t,names,label,piece,hit,scene,active,local}=ctx;
  label('meters',t('love')+' '+v.love+'   ◆   '+t('photo')+' '+v.photo+'   ◆   '+t('car')+' '+v.car,24,102,20);
  label('time',t('time')+' '+v.tick+'   ·   '+t('parts')+' '+v.parts,24,138,17);
  const possible=new Set(ctx.options.filter(item=>local.group==null||item.group===local.group).map(item=>item.loc));
  for(const [i,next] of BOARD.adj.entries()){
    for(const j of next)if(i<j){
      const [[x,y],[a,b]]=[BOARD.coords[i],BOARD.coords[j]];
      scene.paths.push({id:'street_'+i+'_'+j,points:[{x,y},{x:a,y:b}],color:'#b69772',width:4});
    }
  }
  for(const [i,[x,y]] of BOARD.coords.entries()){
    const name=t('location'+i);
    piece('building_'+i,local.loc===i?'highlight':i===9?'square':'building',x,y);
    label('place_'+i,Array.from(name).slice(0,25).join(''),x-52,y+39,14);
    if(v.george===i)piece('george','marker',x-21,y-4,'G');
    if(v.lorraine===i)piece('lorraine','marker',x+2,y-4,'L');
    if(v.biff===i)piece('biff','danger',x+24,y-4,'B');
    const attendees=[...v.positions].flatMap((value,j)=>+value===i?[j]:[]);
    attendees.forEach((seat,j)=>piece('teammate_'+seat,'banner_'+seat,x+(j-(attendees.length-1)/2)*20,y+18,String(seat+1)));
    if(active&&possible.has(i))hit('campaign_loc_'+i,x,y,107,65,name);
  }
  names.forEach((name,i)=>{
    const c=+v.chars[i];
    label('member_'+i,ICONS[i]+' '+name+(Number.isInteger(c)?' · '+t('character'+c):''),24+i%2*328,645+Math.floor(i/2)*29,16);
  });
  if(v.dice)label('dice',t('dice')+' · '+String(v.dice).slice(0,35),24,735,18);
}

function battles(ctx){
  const {v,t,names,active,local,label,piece,hit}=ctx;
  const xy=i=>[56+i%13*44+(Math.floor(i/13)%2)*22,229+Math.floor(i/13)*42];
  const units=v.units.map(s=>s.split(':'));
  const leaders=v.leaders.map(s=>s.split(':'));
  const positions=new Set(ctx.options.filter(item=>local.group==null||item.group===local.group).map(item=>item.loc));
  label('banners',names.map((name,i)=>name+' · '+t('banners',{count:v.banners[i]})).join('       '),24,102,20);
  label('round',t('round',{round:v.round,n:v.round})+' · '+t(v.phase),24,140,17);
  for(let i=0;i<117;i++){
    if(Math.floor(i/13)%2&&i%13===12)continue;
    const [x,y]=xy(i);
    piece('hex_'+i,local.loc===i?'hex_focus':i%13<4?'hex_0':i%13>8?'hex_2':'hex_1',x,y);
    if(active&&positions.has(i))hit('campaign_loc_'+i,x,y,40,41,cellName(i));
  }
  units.forEach(([side,type,at,blocks],i)=>{
    if(+at<0||+blocks===0)return;
    const [x,y]=xy(+at);
    piece('unit_'+i,'banner_'+side,x,y,type+' '+blocks);
  });
  leaders.forEach(([side,at],i)=>{
    if(+at<0)return;
    const [x,y]=xy(+at);
    piece('leader_'+i,'tower',x+17,y-15,'✦');
  });
  label('hand',t('hand')+' · '+v.hand.map(key=>bannerCard(key,t)).join(' / '),24,628,16);
  if(v.card)label('played',t('current')+' · '+bannerCard(v.card,t),24,666,17);
  if(v.dice.length)label('dice',v.dice.map(n=>ICONS[n]??n).join(' '),24,702,19);
}

function burgle(ctx){
  const {v,t,names,active,local,label,piece,hit,scene}=ctx;
  const xy=i=>[49+Math.floor(i/16)*218+(i%4)*52,223+Math.floor((i%16)/4)*58];
  const destinations=new Set(ctx.options.filter(item=>local.group==null||item.group===local.group).map(item=>item.loc));
  for(let floor=0;floor<3;floor++)label('floor_'+floor,t('floor',{floor:floor+1}),26+floor*218,149,19);
  label('pips',t('actions')+' · '+v.ap,23,104,20);
  for(const [i,record] of (v.rooms.match(/.{8}/g)??[]).entries()){
    const [x,y]=xy(i);
    const known=record[0]!=='?',flags=parseInt(record.slice(2,4),16);
    const name=known?BOARD.rooms[parseInt(record[0],36)]:null;
    const type=local.loc===i?'highlight':!known?'sealed':name===18?'lead':name===19?'floor_step':'room';
    const code=known?(name===18?'▣':name===19?'↗':name===8?'◉':record[1]):'◇';
    piece('room_'+i,type,x,y,code);
    if(flags&2)piece('open_'+i,'marker',x+15,y-14,'✓');
    if(v.alarms.includes(i))piece('alarm_'+i,'danger',x-14,y-12,'!');
    const residents=v.agents.flatMap((a,j)=>a.started&&!a.escaped&&a.pos===i?[j]:[]);
    residents.forEach((seat,j)=>piece('agent_'+seat,'banner_'+seat,x-12+j*13,y+14,String(seat+1)));
    if(active&&destinations.has(i))hit('campaign_loc_'+i,x,y,49,55,spotName(i)+(known?' · '+t('room_'+name):''));
  }
  for(const [f,floor] of v.walls.entries())for(const [a,b] of floor){
    const [[x,y],[u,w]]=[xy(f*16+a),xy(f*16+b)];
    const cx=(x+u)/2,cy=(y+w)/2;
    scene.paths.push({id:'wall_'+f+'_'+a+'_'+b,points:x===u?[{x:cx-22,y:cy},{x:cx+22,y:cy}]:
      [{x:cx,y:cy-25},{x:cx,y:cy+25}],color:'#b79f80',width:4});
  }
  v.guards.forEach((g,i)=>{
    if(g.pos<0)return;
    const [x,y]=xy(g.pos);
    piece('guard_'+i,'danger',x+14,y-12,'G');
    if(g.target>=0){
      const [u,w]=xy(g.target);
      piece('target_'+i,'marker',u-12,w-13,'✦');
    }
  });
  v.agents.forEach((a,i)=>{
    label('crew_'+i,t('crew_line',{name:names[i],pos:spotName(a.pos),stealth:a.stealth}),24+i%2*328,505+Math.floor(i/2)*33,16);
    if(a.loot.length||a.tools.length)label('kit_'+i,'◆ '+a.loot.length+'   ⚒ '+a.tools.length,24+i%2*328,579+Math.floor(i/2)*24,15);
  });
  if(v.lastRoll.length)label('dice',t('last_roll',{dice:v.lastRoll.join(' · '),roll:v.lastRoll.join(' · ')}),24,644,17);
}

function catalog(v,kind,t,names){
  const name=i=>names[i]??String(i+1);
  if(kind==='domaine'){
    const edgeName=e=>e<132?[Math.floor(e/11)*12+e%11,Math.floor(e/11)*12+e%11+1].map(cellName).join(' ↔ '):
      [e-132,e-120].map(cellName).join(' ↔ ');
    return v.choices.split('|').filter(Boolean).map((value,index)=>{
      const [group,...raw]=value.split(':'),a=raw.map(Number);
      const loc=group==='S'?a[0]:['x','n'].includes(group)?a[0]:
        ['X','R'].includes(group)?a[2]:group==='N'?a[1]:null;
      const cost=BOARD.cards[a[0]]?.cost??0;
      const edge=group==='B'?a[1]:a[0];
      const label=t(REGION_NAMES[group]??'draw_market',{color:ICONS[v.placingColor]??'◆',castle:cellName(a[0]),
        knight:cellName(a[1]),card:domainCard(a[0]),cell:loc==null?'':cellName(loc),edge:Number.isInteger(edge)&&edge<264?edgeName(edge):'',
        value:BOARD.cards[a[0]]?.sell??'',cost,domain:(a[1]??v.anchor)+1,other:(a[2]??-1)+1,
        group:'ABCD'[v.nextGroup],count:v.deckCount});
      return {index,group,loc,label,move:{choice:index}};
    });
  }
  if(kind==='commands_and_colors_ancients'){
    const field=v.units.map(s=>s.split(':'));
    const leaders=v.leaders.map(s=>s.split(':'));
    const square=i=>i<0?'—':String.fromCharCode(65+i%13)+(1+Math.floor(i/13));
    const who=i=>i<0?'—':i>=100?t('leader',{name:BOARD.leaders[+leaders[i-100]?.[2]],hex:square(+leaders[i-100]?.[1])}):
      (field[i]?.[1]??'')+' · '+square(+field[i]?.[2]);
    return v.choices.map((value,index)=>{
      const [group,x,y,z,line]=value.split('|'),path=line?line.split(',').map(Number):[];
      const loc=path.length?path[path.length - 1]:+x>=100?+(leaders[x-100]?.[1]??-1):+(field[x]?.[2]??-1);
      const fact=group==='card'&&+z===1?'card_one':group==='move'&&!path.length?'hold':group;
      const label=t(fact,{piece:who(+x),target:who(+y),path:path.map(square).join(' → '),
        ignore:y,loss:z,section:t(['left','center','right'][+y]??'all'),card:v.hand[x]?bannerCard(v.hand[x],t):''});
      return {index,group,loc:loc>=0?loc:null,label,move:{action:index}};
    });
  }
  if(kind==='burgle_bros')return v.moves.map((move,index)=>{
    const group=move.kind,loc=move.to>=0?move.to:null;
    const keyword=group==='move'&&move.mode===1?'quiet':group;
    const label=t(keyword,{pos:spotName(move.to??-1),name:name(move.who??move.index??0),
      card:move.index!=null?String(move.index+1):'◆'});
    const choice=group==='choose'&&(move.index!=null||move.value!=null)?
      ' · '+[move.index,move.value].filter(n=>n!=null).join(' / '):'';
    return {index,group,loc,label:label+choice,move};
  });
  return v.options.map((move,index)=>{
    const a=move.values===''?[]:move.values.split(',').map(Number),group=String(move.code);
    const key=move.code===5&&a[1]?'step_escort':move.code===2&&a[0]?'helmet_two':ACTION_KEYS[move.code];
    const other=move.code===9&&a[2]>=0?t('attempt_item',{challenge:t('challenge')+' '+(a[1]+1),item:t('item'+a[2])}):null;
    const label=other??t(key,{character:t('character'+a[0]),player:name(a[0]),location:t('location'+a[0]),
      parent:t(a[1]===1?'george':'lorraine'),power:t('power'+a[0]),item:t('item'+a[0]),n:(a[1]??a[0]??0)+1,
      challenge:t('challenge')+' '+((a[1]??a[0]??0)+1),dice:a.slice(1).join(' · '),card:a[0]+1});
    const title=label+(label===key||[9,10,12,13,14,18,26].includes(move.code)?' · '+move.values:'');
    return {index,group,loc:move.code===5&&a[0]>=0?a[0]:null,label:title,move};
  });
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
    const t=(key,args={})=>(strings[key]??key).replace(/\{(\w+)\}/g,(_,arg)=>args[arg]??'').trim();
    const key=state.move_count+':'+actor;
    const local=previous?.key===key?{...previous}:{key,group:null,loc:null,page:0};
    const scene={pieces:[],targets:[],controls:[],labels:[],paths:[]},moves=new Map();
    const label=(id,text,x,y,font_size=18,color='#f9ebd4')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text,rotation)=>scene.pieces.push({id,type,text,position:{x,y},board:'main',actions:[],rotation});
    const hit=(id,x,y,width,height,aria_label)=>scene.targets.push({id,board:'main',position:{x,y},aria_label,color:'#00000000',
      hit_area:{x:-width/2,y:-height/2,width,height}});
    const button=(id,label,move)=>{
      scene.controls.push({id,label,kind:'button'});
      if(move)moves.set(id,move);
    };
    const kind=BOARD.kind,btt=kind==='back_to_the_future_back_in_time',cc=kind==='commands_and_colors_ancients';
    const cooperative=btt||kind==='burgle_bros';
    const options=active?catalog(v,kind,t,names):[];
    const choose=/^campaign_(group|loc)_(\w+)$/.exec(tap);
    if(active&&choose){
      if(choose[1]==='group'){local.group=choose[2];local.loc=null;}
      else local.loc=local.loc===+choose[2]?null:+choose[2];
      local.page=0;
    }
    if(tap==='campaign_clear'){local.group=null;local.loc=null;local.page=0;}
    const groups=[...new Set(options.map(p=>p.group))];
    const filtered=options.filter(p=>(local.group==null||local.group===p.group)&&(local.loc==null||local.loc===p.loc));
    const display=options.length<=18||local.group!=null||local.loc!=null;
    const max=Math.max(0,Math.ceil(filtered.length/18)-1);
    if(tap==='campaign_previous')local.page=Math.max(0,local.page-1);
    if(tap==='campaign_next')local.page=Math.min(max,local.page+1);
    const won=btt?v.result===1:v.status==='win';
    const winner=v.winners?.map(i=>names[i]).join(' · ')??names[v.winner];
    const status=state.status==='over'?cooperative?t(btt?won?'victory':'defeat':won?'win':'caught'):
      t(cc?'win':'winner',{name:winner,names:winner}):
      t(active?cc||kind==='burgle_bros'?'turn':'your_turn':cc?'wait':'waiting',{name:names[turn],player:names[turn]});
    label('title',t('title'),24,14,35);
    label('status',status,24,62,20,'#f0d199');
    const render={domaine:domainBoard,back_to_the_future_back_in_time:valley,
      commands_and_colors_ancients:battles,burgle_bros:burgle};
    render[kind]({v,state,t,names,actor,active,tap,local,options,scene,label,piece,hit,button});
    if(active&&options.length>18&&local.group==null&&local.loc==null){
      groups.forEach(group=>{
        const labelKey=btt?ACTION_KEYS[+group]:kind==='domaine'?REGION_NAMES[group]??'draw_market':group;
        const sample=options.find(item=>item.group===group);
        button('campaign_group_'+group,t(labelKey)||sample.label);
      });
    }
    if(local.group!=null||local.loc!=null)button('campaign_clear',t('campaign_all'));
    if(display){
      filtered.slice(local.page*18,(local.page+1)*18).forEach(item=>button('campaign_pick_'+item.index,item.label,item.move));
      if(local.page>0)button('campaign_previous','‹');
      if(local.page<max)button('campaign_next','›');
    }
    const move=active?moves.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
