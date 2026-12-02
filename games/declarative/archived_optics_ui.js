const MIRRORS = ['angled','double','square','hole'];
const MIRROR_MARK = {angled:['╱','╲'],double:['━','┃'],square:['■'],hole:['●']};
const CLUE_COLORS = ['#a4d9bb','#f3d985','#bec8cd'];

function laser({v,t,label,piece,target,button,scene,active,tap,local}) {
  const build=v.phase==='build';
  const pieces=(build?v.own_board?.pieces:v.hypothesis?.pieces)??[];
  const available=type=>v.stock.filter(x=>x===type).length-pieces.filter(p=>p.type===type).length;
  const point=i=>({x:165+i%5*80,y:227+Math.floor(i/5)*77});
  const port=i=>{
    const n=i%5,side=Math.floor(i/5);
    if(side===0)return {x:165+n*80,y:150};
    if(side===1)return {x:562,y:227+n*77};
    if(side===2)return {x:165+n*80,y:616};
    return {x:88,y:227+n*77};
  };
  const clue=/^laser_clue_(\d+)$/.exec(tap);
  if(clue&&v.opp_clues)local.ray=local.ray===+clue[1]?null:+clue[1];
  const type=/^laser_type_(\w+)$/.exec(tap)?.[1];
  if(active&&type&&available(type)>0){
    local.rotation=0;
    local.type=type;
    local.cell=null;
  }
  if(active&&tap==='laser_toggle'&&local.type&&MIRROR_MARK[local.type].length===2)local.rotation=1-local.rotation;
  if(tap==='clear'){local.type=null;local.cell=null;}
  const cell=/^laser_piece_(\d+)$/.exec(tap);
  if(active&&cell&&pieces.some(p=>p.cell===+cell[1])){
    local.cell=local.cell===+cell[1]?null:+cell[1];
    local.type=null;
  }
  const current=pieces.find(p=>p.cell===local.cell);
  const editing=active&&(!build||!v.own_confirmed);
  label('phase',t('phase_'+v.phase),24,99,20);
  if(!build&&v.matches!=null)label('clues',t('clues_match',{count:v.matches}),380,100,18);
  for(let i=0;i<25;i++){
    const {x,y}=point(i), p=pieces.find(item=>item.cell===i);
    const placing=!p&&local.type&&available(local.type)>0;
    const moving=!p&&!build&&current;
    piece('square_'+i,(Math.floor(i/5)+i%5)%2?'laser_even':'laser_odd',x,y);
    if((placing||moving)&&editing)piece('option_'+i,'laser_available',x,y);
    if(local.cell===i)piece('select_'+i,'laser_selected',x,y);
    if(p){
      piece('object_'+i,'laser_'+p.type,x,y,MIRROR_MARK[p.type][p.rot]);
      if(editing)target('laser_piece_'+i,x,y,78,75,t('piece_'+p.type));
    }else if(editing&&placing){
      target('laser_to_'+i,x,y,78,75,t('cell_label',{n:i+1}),{action:'place',cell:i,type:local.type,rot:local.rotation});
    }else if(editing&&moving){
      target('laser_to_'+i,x,y,78,75,t('cell_label',{n:i+1}),{action:'move',from_cell:current.cell,cell:i});
    }
  }
  if(v.opp_clues)for(const [i,clue] of v.opp_clues.entries()){
    const {x,y}=port(i), matched=v.matched?.[i];
    piece('clue_token_'+i,matched?'matched':'clue',x,y);
    label('distance_'+i,String(Math.floor(clue/4)),x-10,y-12,19,CLUE_COLORS[clue%4]);
    target('laser_clue_'+i,x,y,54,46,t('cell_label',{n:i+1}));
  }
  if(local.ray!=null&&v.opp_clues){
    const path=tracePathArr(boardArray(pieces),local.ray);
    if(path.length)scene.paths.push({id:'beam',points:[port(local.ray),...path.map(point)],color:'#f4daa1',width:4});
  }
  if(active&&build&&v.own_confirmed)button('pass',t('pass_button'),{action:'pass'});
  if(!editing)return;
  if(build&&pieces.length===v.stock.length)button('confirm',t('confirm_button'),{action:'confirm'});
  if(local.type||local.cell!=null)button('clear',t('clear'));
  for(const type of MIRRORS){
    const left=available(type);
    if(left<=0)continue;
    const caption=t('piece_'+type)+' · '+t('remaining',{count:left});
    button('laser_type_'+type,caption);
  }
  if(local.type){
    label('selected',t('selected_piece',{name:t('piece_'+local.type)})+' '+MIRROR_MARK[local.type][local.rotation],24,684,18);
    if(MIRROR_MARK[local.type].length===2)button('laser_toggle',t('rotate_button'));
  }else if(current){
    if(MIRROR_MARK[current.type].length===2)button('rotate',t('rotate_button'),{action:'rotate',cell:current.cell,rot:1-current.rot});
    button('remove',t('remove_button'),{action:'remove',cell:current.cell});
  }
}

function orapa({v,t,label,piece,target,button,scene,active,tap,local,event}) {
  const place=v.phase==='place';
  const asking=active&&v.phase==='play';
  if(tap==='edit_guess')local.mode='guess';
  if(tap==='wave_mode')local.mode='wave';
  if(tap==='ask_mode')local.mode='ask';
  if(tap==='note_mode')local.mode='note';
  if(tap==='own_mine')local.mode='own';
  if(v.phase==='final')local.mode='guess';
  const edit=(v.phase==='place'&&!v.my_ready)||local.mode==='guess';
  if(active&&tap.startsWith('gem_')){
    const name=tap.slice(4), old=local.draft.find(p=>p.piece===name);
    if(PIECES.includes(name)){
      local.selected=name;
      local.orientation=old?.o??0;
    }
  }
  if(active&&local.selected&&tap==='rotation')local.orientation=(local.orientation+1)%ORIENTS[local.selected].length;
  if(active&&tap==='remove_gem')local.draft=local.draft.filter(p=>p.piece!==local.selected);
  if(active&&tap==='clear_draft')local.draft=[];
  if(event?.type==='change'&&event.id==='mark'&&typeof event.value==='string')local.mark=Array.from(event.value).slice(0,16).join('');
  const vertex=/^vertex_(\d+)_(\d+)$/.exec(tap);
  const cells=local.selected&&ORIENTS[local.selected][local.orientation];
  const fits=(x,y)=>cells.every(([dx,dy])=>x+dx<=10&&y+dy<=8);
  if(active&&edit&&cells&&vertex&&fits(+vertex[1],+vertex[2])){
    const position={piece:local.selected,x:+vertex[1],y:+vertex[2],o:local.orientation};
    const index=local.draft.findIndex(gem=>gem.piece===position.piece);
    local.draft=index===-1?[...local.draft,position]:local.draft.map((p,i)=>i===index?position:p);
    local.selected=null;
  }
  const origin=[120,181],unit=44;
  const px=x=>origin[0]+unit*x, py=y=>origin[1]+unit*y;
  const coord=(x,y)=>String.fromCharCode(65+x)+(y+1);
  const own=local.mode==='own'||place&&v.my_ready;
  const boardTitle=place||own?'own_board':'target_board';
  label('board_title',t(boardTitle),25,111,22);
  for(let y=0;y<8;y++)for(let x=0;x<10;x++){
    const center=[px(x+.5),py(y+.5)];
    const key=x+'_'+y;
    const answer=v.my_asks.find(a=>a.col===x&&a.row===y);
    const note=v.my_notes[x+','+y];
    piece('grid_'+key,(x+y)%2?'mine_even':'mine_odd',...center);
    if(!own&&!place&&answer){
      piece('answer_'+key,'mineral_'+(answer.color??'transparent'),...center);
    }
    if(!own&&!place&&note)label('written_'+key,note,center[0]-15,center[1]-11,13,'#263944');
    if(asking&&local.mode==='ask'&&!answer)target('ask_'+key,...center,42,42,t('ask_cell')+' '+coord(x,y),{type:'ask',col:x,row:y});
    if(asking&&local.mode==='note')target('note_'+key,...center,42,42,t('edit_notes')+' '+coord(x,y),{type:'note',col:x,row:y,mark:local.mark});
  }
  const layout=own?v.my_board??[]:edit?local.draft:[];
  for(const {piece:name,x,y,o} of layout){
    const shape=ORIENTS[name][o];
    const w=Math.max(...shape.map(p=>p[0])),h=Math.max(...shape.map(p=>p[1]));
    const id=name+'_'+o;
    piece('gem_on_board_'+name,id,px(x+w/2),py(y+h/2),undefined,id);
  }
  if(cells&&edit&&!own&&active){
    for(let y=0;y<=8;y++)for(let x=0;x<=10;x++)if(fits(x,y)){
      piece('corner_'+x+'_'+y,'corner',px(x),py(y));
      target('vertex_'+x+'_'+y,px(x),py(y),27,27,coord(x,y)+', '+t('piece_'+local.selected));
    }
  }
  for(const entry of ENTRIES){
    const [x,y]=entryStart(entry), sx=px(x/2),sy=py(y/2);
    const shot=v.my_shots.find(row=>row.entry===entry);
    const glyph=shot?shot.exit??'·':entry;
    if(shot&&!own&&local.mode!=='guess')piece('wave_color_'+entry,'mineral_'+shot.color,sx,sy);
    label('edge_'+entry,String(glyph),sx-10,sy-10,14,shot&&!own&&local.mode!=='guess'?'#263944':'#f8ecd4');
    if(asking&&!shot&&local.mode==='wave'){
      target('wave_'+entry,sx,sy,41,37,t('fire_wave')+' '+entry,{type:'wave',entry});
    }
  }
  const records=v.my_shots.slice(-4);
  if(!place)records.forEach((shot,i)=>label('wave_record_'+i,t(shot.exit?'shot_line':'shot_no_exit',
    {entry:shot.entry,exit:shot.exit,color:t('color_'+shot.color)}),24+i%2*321,590+Math.floor(i/2)*28,16));
  if(active&&v.phase==='play'){
    button('wave_mode',t('fire_wave'));
    button('ask_mode',t('ask_cell'));
    button('note_mode',t('edit_notes'));
    button('edit_guess',t('make_guess'));
    button('own_mine',t('own_board'));
  }
  if(active&&local.mode==='note')scene.controls.push({id:'mark',kind:'text',label:t('note_mark_label'),value:local.mark});
  if(!active||!edit||own)return;
  for(const name of PIECES){
    const placed=local.draft.some(p=>p.piece===name);
    button('gem_'+name,t('piece_'+name)+(placed?' ✓':''));
  }
  if(local.selected){
    label('chosen',t('piece_'+local.selected),24,664,18);
    const id=local.selected+'_'+local.orientation;
    piece('sample_gem',id,510,749,undefined,id,.62);
    if(ORIENTS[local.selected].length>1)button('rotation',t('rotate'));
    if(local.draft.some(p=>p.piece===local.selected))button('remove_gem',t('remove_piece'));
  }
  if(local.draft.length)button('clear_draft',t('clear_board'));
  if(local.draft.length===PIECES.length&&validatePlacement(local.draft)){
    button('lock_layout',t(place?'lock_in':'submit_guess'),{type:place?'place':'guess',pieces:local.draft});
  }
}

const gameUI = {
  reduce(message,previous) {
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view,actor=state.acting_for_player_index,turn=state.turn_of_player_indices?.[0];
    const active=state.status==='ongoing'&&!state.replay&&actor!=null&&actor===turn;
    const tap=event?.type==='tap'?event.id:'';
    const names=state.players.map(p=>Array.from(p.name).slice(0,14).join(''));
    const strings={...WORDS,...state.strings};
    const t=(key,args={})=>(strings[key]??key).replace(/\{(\w+)\}/g,(_,n)=>args[n]??'');
    const isLaser=BOARD.kind==='laser_reflection';
    const key=(isLaser?state.move_count:v.phase)+':'+(actor??state.my_player_index);
    const local=previous?.key===key?{...previous}:isLaser?
      {key,type:null,rotation:0,cell:null,ray:null}:{key,mode:null,selected:null,orientation:0,draft:[],mark:''};
    const scene={pieces:[],labels:[],controls:[],targets:[],paths:[]};
    const commands=new Map();
    const label=(id,text,x,y,font_size=18,color='#f8ecd4')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text,asset,scale)=>scene.pieces.push({id,type,board:'main',position:{x,y},text,asset,scale,actions:[]});
    const target=(id,x,y,width,height,aria_label,move)=>{
      scene.targets.push({id,board:'main',position:{x,y},aria_label,color:'#00000000',
        hit_area:{x:-width/2,y:-height/2,width,height}});
      if(move)commands.set(id,move);
    };
    const button=(id,label,move)=>{
      scene.controls.push({id,kind:'button',label});
      if(move)commands.set(id,move);
    };
    let status;
    if(isLaser){
      const victor=state.players.find(p=>p.player_id===v.winner)?.name;
      status=state.status==='over'?victor?t('wins',{name:victor}):t('draw'):
        v.own_confirmed&&v.phase==='build'?t('confirmed_waiting'):
        active?t('your_turn'):t('their_turn',{name:names[turn]});
    }else{
      status=v.over?v.draw?t('over_draw'):t('wins',{name:names[v.winner_seat]}):
        v.phase==='place'?active?t('status_place_you'):t('status_place_waiting'):
        v.phase==='final'?t(active?'turn_final_you':'turn_final_opponent'):
        t(active?'turn_you':'turn_opponent');
    }
    label('title',t('title'),24,15,35);
    label('status',status,24,62,20,'#f3d592');
    (isLaser?laser:orapa)({v,t,label,piece,target,button,scene,active,tap,local,event});
    const move=active?commands.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
