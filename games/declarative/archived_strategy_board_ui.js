function symbolMoveBoard(ctx) {
  const {v,active,t,tap,label,piece,hit,local,button,names}=ctx;
  const origin=(i)=>[106+i%8*56,176+Math.floor(i/8)*48];
  const coordinates=i=>'ABCDEFGH'[i%8]+(12-Math.floor(i/8));
  const options=active?v.options:[];
  const from=/^math_from_(\d+)$/.exec(tap);
  if(from&&options.some(m=>m.from===+from[1])){
    local.source=local.source===+from[1]?null:+from[1];
  }
  if(tap==='clear')local.source=null;
  for(let col=0;col<8;col++)label('col_'+col,'ABCDEFGH'[col],100+col*56,136,17);
  for(let row=0;row<12;row++)label('row_'+row,String(12-row),53,164+row*48,16);
  label('score',t('taken_label',{a:v.capv[0],b:v.capv[1]}),25,103,20);
  for(let i=0;i<v.cells.length;i++) {
    const [x,y]=origin(i), column=i%8, row=Math.floor(i/8);
    const value=v.cells[i];
    piece('square_'+i,(column+row)%2?'square_light':'square_dark',x,y);
    const allowed=options.find(move=>move.from===local.source&&move.to===i);
    if(local.source===i)piece('selection_'+i,'selected',x,y);
    if(allowed)piece('option_'+i,value?'capture':'destination',x,y);
    if(value){
      const token=value[1], n=value.slice(2);
      piece('force_'+i,'faction_'+value[0],x,y,n);
      label('rank_'+i,{C:'○',T:'△',S:'□',P:'◇'}[token],x+16,y-22,13,'#322f3d');
    }
    const selectable=options.some(m=>m.from===i);
    if(allowed)hit('math_to_'+i,x,y,56,48,t('move_label',{from:coordinates(local.source),to:coordinates(i)}),allowed);
    else if(selectable)hit('math_from_'+i,x,y,56,48,coordinates(i)+' · '+value.slice(2));
  }
  if(local.source!=null)button('clear','×');
  for(const [i,name] of names.entries()){
    label('side_'+i,name+' · '+v.capn[i],25+i*312,757,19,i===v.seat?'#fbd389':'#fff0d8');
  }
}

function joinBoard(ctx) {
  const {v,actor,active,t,tap,label,piece,hit,local,button,names}=ctx;
  const coordinates=i=>{
    const {q,r}=CELLS[i];
    return [339+(q+r/2)*36,401+r*31.2];
  };
  const stacks=buildStacks(v.pieces,-1);
  const movable=(i)=>v.pieces[i]?.o===actor&&!pieceCovered(v.pieces,i,stacks);
  const pick=/^pick_([pm])_(\d+)$/.exec(tap);
  if(active&&pick){
    const n=+pick[2];
    if((pick[1]==='p'&&v.supply[actor][n]>0)||(pick[1]==='m'&&movable(n))){
      local.mode=pick[1];
      local.source=n;
      local.orientation=0;
    }
  }
  if(tap==='clear'){
    local.mode=null;
    local.source=null;
  }
  const shape=local.mode==='p'?local.source:local.mode==='m'?v.pieces[local.source]?.k:null;
  if(shape!=null&&tap==='rotate')local.orientation=(local.orientation+1)%ORIENTS[shape].length;
  const choices=new Map();
  if(active&&shape!=null){
    const move=local.mode==='m'?v.pieces[local.source]:null;
    const support=move?buildStacks(v.pieces,local.source):stacks;
    const inLine=move?new Set((move.k===5?move.c:[move.p]).flatMap(i=>RAYS[i].flat())):null;
    DEST[shape][local.orientation].forEach((cells,i)=>{
      if(!cells)return;
      if(move){
        if(!inLine.has(i))return;
        const rest=evaluateRest(support,cells,MID[shape][local.orientation]);
        if(!rest)return;
        if(rest.level>1&&(support.tops[i]!==rest.level-1||v.pieces[support.topIdx[i]]?.o!==actor))return;
      }else if(cells.some(c=>support.tops[c]||(v.moves===0&&CENTRE[c])))return;
      const sorted=cells.slice().sort((a,b)=>a-b);
      if(move&&move.c.every((c,j)=>c===sorted[j])&&(move.k===5||move.p===i))return;
      choices.set(i,{[move?'move':'place']:local.source,cells:sorted,punct:i});
    });
  }
  label('phase',t(v.moves===0?'phase_open':'phase_play'),23,99,19);
  label('counter',t('moves_count',{count:v.moves}),514,101,17);
  const buttons=new Set();
  for(let i=0;i<CELLS.length;i++){
    const [x,y]=coordinates(i);
    const {q,r,s}=CELLS[i];
    piece('base_'+i,CENTRE[i]?'center':Math.max(Math.abs(q),Math.abs(r),Math.abs(s))===8?'outside':'base',x,y);
    const index=stacks.topIdx[i], p=v.pieces[index];
    if(choices.has(i))piece('glow_'+i,'destination',x,y);
    if(p){
      const selected=local.mode==='m'&&local.source===index;
      const marked=p.p===i;
      if(selected)piece('selection_'+i,'selected',x,y);
      piece('stone_'+i,'faction_'+p.o,x,y,marked?'●':p.l>1?String(p.l):undefined);
      if(marked&&p.l>1)label('level_'+i,String(p.l),x+8,y-13,10,'#303340');
    }
    if(choices.has(i)){
      hit('punct_to_'+i,x,y,33,31,t('target_space',{space:i+1}),choices.get(i));
    }else if(active&&local.mode==null&&p&&movable(index)&&!buttons.has(index)){
      // The marked dot identifies the movable piece, with a second board dot
      // offered for a triangle whose three points are interchangeable.
      if(p.p===i||p.k===5){
        hit('pick_m_'+index,x,y,32,31,t('your_dot_level',{space:i+1,level:p.l}));
        buttons.add(index);
      }
    }
  }
  for(const [i,name] of names.entries()){
    const supply=v.supply[i].reduce((a,b)=>a+b,0);
    label('player_'+i,t('player_line',{name,supply,board:v.pieces.filter(p=>p.o===i).length}),24+i*331,688,17,
      i===v.to_move?'#fbd389':'#fff0d8');
  }
  if(!active)return;
  if(local.mode==null){
    label('hint',t('hint_select'),23,724,17);
    v.supply[actor].forEach((n,i)=>{
      if(n>0)button('pick_p_'+i,t('kind_'+i)+' · '+t('kind_count',{count:n}));
    });
  }else if(shape!=null){
    label('hint',t('hint_target'),23,724,16);
    const centers=[[0,0],...ORIENTS[shape][local.orientation]];
    centers.forEach(([q,r],i)=>piece('sample_'+i,'faction_'+actor,337+(q+r/2)*19,792+r*17,i===0?'●':undefined));
    button('rotate',t('rotate'));
    button('clear',t('cancel'));
  }
}

const gameUI = {
  reduce(message,previous) {
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const actor=state.acting_for_player_index, turn=state.turn_of_player_indices?.[0];
    const active=state.status==='ongoing'&&!state.replay&&actor!=null&&actor===turn;
    const v=state.view;
    const tap=event?.type==='tap'?event.id:'';
    const names=state.players.map(p=>Array.from(p.name).slice(0,13).join(''));
    const strings={...WORDS,...state.strings};
    const t=(key,args={})=>(strings[key]??key).replace(/\{(\w+)\}/g,(_,n)=>args[n]??'');
    const key=state.move_count+':'+actor;
    const local=previous?.key===key?{...previous}:{key,source:null,mode:null,orientation:0};
    const scene={pieces:[],labels:[],controls:[],targets:[]};
    let move=null;
    const label=(id,text,x,y,font_size=18,color='#fff0d8')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text)=>scene.pieces.push({id,type,board:'main',position:{x,y},text,actions:[]});
    const hit=(id,x,y,width,height,aria_label,emit)=>{
      scene.targets.push({id,board:'main',position:{x,y},color:'#00000000',aria_label,
        hit_area:{x:-width/2,y:-height/2,width,height}});
      if(emit&&tap===id)move=emit;
    };
    const button=(id,label)=>scene.controls.push({id,kind:'button',label});
    const terminal=v.winner!=null?t('wins',{name:names[v.winner]}):t('draw');
    const arg={name:names[turn],names:names[turn]};
    label('title',t('title'),24,14,35);
    label('status',state.status==='over'?terminal:active?t('your_move',arg):t('waiting_for',arg),24,62,21,'#f4d396');
    const render=BOARD.kind==='punct'?joinBoard:symbolMoveBoard;
    render({v,actor,active,t,tap,label,piece,hit,local,button,names});
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
