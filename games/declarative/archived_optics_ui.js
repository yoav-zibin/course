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

function orapaFits(draft, name, orientation, x, y) {
  const shape = ORIENTS[name][orientation].map(([dx, dy]) => [x + dx, y + dy]);
  if (shape.some(([col, row]) => col > 10 || row > 8)) return false;
  const edges = edgesOf(shape);
  for (const gem of draft) {
    if (gem.piece === name) continue;
    const other = polysOf([gem])[gem.piece];
    if (shape.some(pt => pointStrictlyInConvex(pt, other)) ||
        other.some(pt => pointStrictlyInConvex(pt, shape))) return false;
    if (edgesOf(other).some(([a, b]) => edges.some(([c, d]) =>
      segProperCross(a, b, c, d) || collinearOverlap(a, b, c, d) > 0))) return false;
  }
  return true;
}

function orapa({v,t,label,piece,target,button,scene,active,tap,local,event}) {
  const place = v.phase === 'place';
  const play = v.phase === 'play';
  const modes = {wave_mode:'wave', ask_mode:'ask', note_mode:'note', edit_guess:'guess', own_mine:'own'};
  const modeLabels = {wave:'fire_wave', ask:'ask_cell', note:'edit_notes', guess:'make_guess', own:'own_board'};
  if (play && modes[tap]) local.mode = modes[tap];
  if (v.phase === 'final') local.mode = 'guess';
  const own = place ? v.my_ready : local.mode === 'own';
  const editing = active && (place && !own || local.mode === 'guess');
  if (editing && tap.startsWith('gem_')) {
    const name = tap.slice(4);
    if (PIECES.includes(name)) {
      local.selected = name;
      local.orientation = local.draft.find(gem => gem.piece === name)?.o ?? 0;
    }
  }
  if (editing && local.selected && tap === 'rotation') {
    local.orientation = (local.orientation + 1) % ORIENTS[local.selected].length;
  }
  if (editing && (tap === 'remove_gem' || tap === 'clear_draft')) {
    local.draft = tap === 'clear_draft' ? [] : local.draft.filter(gem => gem.piece !== local.selected);
    local.selected = null;
  }
  if (event?.type === 'change' && event.id === 'mark' && typeof event.value === 'string') {
    let mark = '';
    for (const character of event.value) {
      if (mark.length + character.length > 16) break;
      mark += character;
    }
    local.mark = mark;
  }
  const vertex = /^vertex_(\d+)_(\d+)$/.exec(tap);
  const fits = (x, y) => orapaFits(local.draft, local.selected, local.orientation, x, y);
  if (editing && local.selected && vertex && fits(+vertex[1], +vertex[2])) {
    const position = {piece:local.selected, x:+vertex[1], y:+vertex[2], o:local.orientation};
    const index = local.draft.findIndex(gem => gem.piece === position.piece);
    local.draft = index === -1 ? [...local.draft, position] : local.draft.map((gem, i) => i === index ? position : gem);
    local.selected = null;
  }

  const px = x => 70 + 44*x, py = y => 190 + 44*y;
  const coord = (x, y) => String.fromCharCode(65+y) + (x+1);
  const showClues = !place && v.my_seat >= 0 && !own;
  const layout = own ? v.my_board ?? [] : place || local.mode === 'guess' ? local.draft : [];
  const probeCells = active && play && local.mode === 'ask';
  const writeNotes = active && play && local.mode === 'note';
  const launch = active && play && local.mode === 'wave';
  const clues = !own && !place && local.mode !== 'guess';
  if (local.asksCount !== v.my_asks.length) local.cellClue = null;
  if (local.shotsCount !== v.my_shots.length) local.waveClue = null;
  local.asksCount = v.my_asks.length;
  local.shotsCount = v.my_shots.length;
  const selectedAsk = /^read_cell_(\d+)_(\d+)$/.exec(tap);
  if (clues && selectedAsk) local.cellClue = selectedAsk[1]+','+selectedAsk[2];
  if (clues && tap.startsWith('read_wave_')) local.waveClue = tap.slice(10);
  const askRecord = v.my_asks.find(a => a.col+','+a.row === local.cellClue) ?? v.my_asks[v.my_asks.length-1];
  const waveRecord = v.my_shots.find(shot => shot.entry === local.waveClue) ?? v.my_shots[v.my_shots.length-1];
  const colorNameFor = color => t(color ? 'color_'+color : 'nothing');
  const describeCell = answer => t('ask_line', {cell:coord(answer.col,answer.row), color:colorNameFor(answer.color)});
  const describeWave = shot => t(shot.exit ? 'shot_line' : 'shot_no_exit',
    {entry:shot.entry, exit:shot.exit, color:colorNameFor(shot.color)});

  label('board_title', t(place || own ? 'own_board' : 'target_board'), 24, 98, 23);
  if (play && !own) label('mode', t(modeLabels[local.mode]), 24, 132, 20);
  for (let y=0; y<8; y++) for (let x=0; x<10; x++) {
    const center = [px(x+.5), py(y+.5)];
    const key = x+'_'+y;
    const answer = v.my_asks.find(a => a.col === x && a.row === y);
    const note = v.my_notes[x+','+y];
    piece('grid_'+key, (x+y)%2 ? 'mine_even' : 'mine_odd', ...center);
    if (clues && answer) {
      piece('answer_'+key, 'mineral_'+(answer.color ?? 'transparent'), ...center, answer.color ? undefined : '×');
    }
    if (clues && note) {
      const shortNote = Array.from(note);
      label('written_'+key, shortNote.length > 3 ? shortNote.slice(0,2).join('')+'…' : note,
        center[0]-18, center[1]+5, 13, '#fff8df');
    }
    if (probeCells && !answer) target('ask_'+key, ...center, 44, 44, t('ask_cell')+' '+coord(x,y), {type:'ask', col:x, row:y});
    else if (writeNotes) target('note_'+key, ...center, 44, 44, t('edit_notes')+' '+coord(x,y), {type:'note', col:x, row:y, mark:local.mark});
    else if (clues && answer) target('read_cell_'+key, ...center, 44, 44, describeCell(answer));
  }

  for (const {piece:name,x,y,o} of layout) {
    const shape = ORIENTS[name][o];
    const w = Math.max(...shape.map(pt => pt[0])), h = Math.max(...shape.map(pt => pt[1]));
    const id = name+'_'+o;
    piece('gem_on_board_'+name, id, px(x+w/2), py(y+h/2), undefined, id);
  }
  let anchors = 0;
  if (editing && local.selected) {
    for (let y=0; y<=8; y++) for (let x=0; x<=10; x++) if (fits(x,y)) {
      anchors++;
      piece('corner_'+x+'_'+y, 'corner', px(x), py(y));
      target('vertex_'+x+'_'+y, px(x), py(y), 42, 42, String(x)+', '+String(y)+' · '+t('piece_'+local.selected));
    }
  }
  for (const entry of ENTRIES) {
    const [x,y] = entryStart(entry), sx = px(x/2), sy = py(y/2);
    const shot = clues && v.my_shots.find(row => row.entry === entry);
    const available = launch && !shot;
    if (shot || available) {
      piece('wave_color_'+entry, 'mineral_'+(shot ? shot.color : 'transparent'), sx, sy, entry);
    } else {
      label('edge_'+entry, entry, sx-(entry.length === 2 ? 10 : 5), sy-9, 18);
    }
    if (available) {
      target('wave_'+entry, sx, sy, 44, 44, t('fire_wave')+' '+entry, {type:'wave',entry});
    } else if (shot) {
      target('read_wave_'+entry, sx, sy, 44, 44, describeWave(shot));
    }
  }

  if (showClues && waveRecord) label('wave_result', describeWave(waveRecord), 24, 577, 20);
  if (showClues && askRecord) label('cell_result', describeCell(askRecord), 24, 605, 20);
  if (launch) label('action_hint', t('choose_entry'), 24, 640, 20);
  if (probeCells) label('action_hint', t('choose_cell'), 24, 640, 20);
  if (play && active) {
    for (const [id,mode] of Object.entries(modes)) {
      button(id, t(modeLabels[mode])+(local.mode === mode ? ' ✓' : ''));
    }
  }
  if (writeNotes) scene.controls.push({id:'mark', kind:'text', label:t('note_mark_label'), value:local.mark});
  if (!editing) return;

  const ready = local.draft.length === PIECES.length && validatePlacement(local.draft);
  label('progress', t('gem_progress', {count:local.draft.length}), 24, 638, 21);
  if (local.selected) {
    label('chosen', t('piece_'+local.selected), 24, 669, 20);
    label('setup_hint', t(anchors ? 'choose_anchor' : 'no_anchors'), 24, 698, 18);
    const id = local.selected+'_'+local.orientation;
    piece('sample_gem', id, 505, 684, undefined, id, .49);
    if (ORIENTS[local.selected].length > 1) button('rotation', t('rotate'));
    if (local.draft.some(gem => gem.piece === local.selected)) button('remove_gem', t('remove_piece'));
  } else {
    const hint = ready ? (place ? 'lock_in' : 'guess_warning') : local.draft.length === PIECES.length ? 'blocked_layout' : 'choose_gem';
    label('setup_hint', t(hint), 24, 674, 19);
  }
  for (const name of PIECES) {
    const placed = local.draft.some(gem => gem.piece === name);
    button('gem_'+name, t('piece_'+name)+(placed ? ' ✓' : ''));
  }
  if (local.draft.length) button('clear_draft', t('clear_board'));
  if (ready) button('lock_layout', t(place ? 'lock_in' : 'submit_guess'), {type:place ? 'place' : 'guess', pieces:local.draft});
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
    const key=isLaser ? state.move_count+':'+(actor??state.my_player_index) :
      (v.phase==='place' ? 'setup' : 'search')+':'+v.my_seat;
    const local=previous?.key===key?{...previous}:isLaser?
      {key,type:null,rotation:0,cell:null,ray:null}:{key,mode:'wave',selected:null,orientation:0,draft:[],mark:''};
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
        v.my_seat<0?t('spectator'):
        v.phase==='place'?active?t('status_place_you'):v.my_ready?t('status_place_waiting'):t('place_wait_start',{name:names[turn]}):
        v.phase==='final'?t(active?'turn_final_you':'turn_final_opponent'):
        active?t('your_move'):t('place_wait_start',{name:names[turn]});
    }
    label('title',t('title'),24,15,35);
    label('status',status,24,62,20,'#f3d592');
    (isLaser?laser:orapa)({v,t,label,piece,target,button,scene,active,tap,local,event});
    const move=active?commands.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
