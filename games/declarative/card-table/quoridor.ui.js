const SOURCE_STRINGS = {
  title: "Quoridor",
  your_turn: "Your turn",
  remaining: "{count} walls remaining",
  reserve_wall: "Wall {n} \u00b7 {count} remaining",
  move_destination: "Move to row {r}, column {c}",
  wall_destination: "Place wall at row {r}, column {c}",
  goal_player_0: "\u2191 {name} wins on this row",
  goal_player_1: "\u2193 {name} wins on this row",

  rules: "Race your pawn to the far row. Each turn, move one square or place one of your 10 walls to slow your rival. A wall can never block the last path to either goal. Jump over the other pawn when possible; if a wall blocks the jump, move to either open side. Player 1 starts at the bottom and heads up; Player 2 starts at the top and heads down.",
  waiting_platform: "Waiting for the platform…",
  waiting: "Waiting for the match…",
  player_n: "Player {n}",
  move_pawn: "Move pawn",
  place_wall: "Place wall",
  wall_horizontal: "Rotate wall · horizontal",
  wall_vertical: "Rotate wall · vertical",
  walls_left: "Walls — P1: {walls0} · P2: {walls1}",
  wins: "{name} wins!",
  saving: "Saving move…",
  your_turn_move: "Tap a highlighted square to move",
  your_turn_wall: "Tap a highlighted gap to place a wall",
  waiting_for: "Waiting for {name}…",
  server_game_over: "game over",
  server_not_seated: "not seated",
  server_not_your_turn: "not your turn",
  server_bad_move: "bad move",
  server_bad_square: "bad square",
  server_illegal_pawn_move: "illegal pawn move",
  server_bad_wall: "bad wall",
  server_no_walls_left: "no walls left",
  server_illegal_wall: "illegal wall",
  server_unknown_move: "unknown move"
};

function gameUIText(message, key, values) {
  const source = SOURCE_STRINGS[key] || key;
  const text = (message.strings || {})[key] || source;
  return text.replace(/\{(\w+)\}/g, (match, name) => values && name in values ? String(values[name]) : match);
}

function quoridorBlocked(walls, r1, c1, r2, c2) {
  for (const wall of walls) {
    if (c1 === c2 && wall.o === "H" && wall.r === Math.min(r1, r2) && (wall.c === c1 || wall.c === c1 - 1)) return true;
    if (r1 === r2 && wall.o === "V" && wall.c === Math.min(c1, c2) && (wall.r === r1 || wall.r === r1 - 1)) return true;
  }
  return false;
}

function quoridorHasPath(walls, pawn, goal) {
  const queue = [[pawn.r, pawn.c]], seen = new Set([pawn.r + "," + pawn.c]);
  for (let head = 0; head < queue.length; head++) {
    const [r, c] = queue[head];
    if (r === goal) return true;
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const nr = r + dr, nc = c + dc, key = nr + "," + nc;
      if (nr < 0 || nr > 8 || nc < 0 || nc > 8 || seen.has(key) || quoridorBlocked(walls, r, c, nr, nc)) continue;
      seen.add(key); queue.push([nr, nc]);
    }
  }
  return false;
}

function quoridorWallFits(view, r, c, orientation) {
  if(Array.isArray(view.legalWalls))return view.legalWalls.some(w=>w.r===r&&w.c===c&&w.o===orientation);
  if (!view || !Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r > 7 || c < 0 || c > 7 ||
      (orientation !== "H" && orientation !== "V") || view.wallsLeft[view.turnIdx] <= 0) return false;
  for (const wall of view.walls) {
    if (wall.r === r && wall.c === c) return false;
    if (orientation === "H" && wall.o === "H" && wall.r === r && Math.abs(wall.c - c) === 1) return false;
    if (orientation === "V" && wall.o === "V" && wall.c === c && Math.abs(wall.r - r) === 1) return false;
  }
  const walls = view.walls.concat([{r, c, o: orientation}]);
  return quoridorHasPath(walls, view.pawns[0], 0) && quoridorHasPath(walls, view.pawns[1], 8);
}

function quoridorCell(r,c){return {x:48+c*48,y:201+r*48};}
function quoridorWall(r,c){return {x:72+c*48,y:225+r*48};}
function quoridorRack(seat,slot){return {x:42+44*slot,y:seat===1?116:688};}
function gameUIBoardAsset(){
 const cells=[];
 for(let r=0;r<9;r++)for(let c=0;c<9;c++){
  const x=27+c*48,y=180+r*48;
  const fill=r===0?'#285f57':r===8?'#73483f':'#25344e';
  const stroke=r===0?'#83d7bb':r===8?'#efae91':'#46536c';
  cells.push(`<rect x="${x}" y="${y}" width="42" height="42" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${r===0||r===8?2:1}"/>`);
  if(r===0||r===8)cells.push(`<path d="${r===0?`M${x+16} ${y+26}l5-6 5 6`:`M${x+16} ${y+17}l5 6 5-6`}" fill="none" stroke="${stroke}" stroke-width="2" opacity="0.7"/>`);
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 760"><rect width="480" height="760" rx="14" fill="#111d30"/><rect x="20" y="173" width="440" height="440" rx="14" fill="#9a744e"/>${cells.join('')}</svg>`;
}
var gameUI={
 reduce(message,localState){
  const m=message.type==='ui_event'?(message.state_changed||{}):message,v=m.view||m.state||{},e=message.type==='ui_event'?(message.event||{}):{};
  const prior=localState&&localState.moveCount===m.move_count?localState:{};
  const active=m.status==='ongoing'&&!m.replay&&Number.isInteger(m.acting_for_player_index)&&v.winner==null;
  const seat=v.turnIdx||0,counts=v.wallsLeft||[10,10];
  let mode=prior.mode==='wall'?'wall':'move',orientation=prior.orientation==='V'?'V':'H',selectedSlot=Number.isInteger(prior.selectedSlot)?prior.selectedSlot:Math.max(0,counts[seat]-1),make_move;
  if(active&&e.type==='tap'){
   if(e.id==='mode-move')mode='move';
   if(e.id==='mode-wall'&&counts[seat]>0)mode='wall';
   if(e.id==='wall-orientation')orientation=orientation==='H'?'V':'H';
   const reserve=/^reserve-(\d)-(\d)$/.exec(e.id||'');
   if(reserve&&Number(reserve[1])===seat&&Number(reserve[2])<counts[seat]){mode='wall';selectedSlot=Number(reserve[2]);}
  }
  if(active&&(e.type==='tap'||e.type==='drop')){
   const id=e.type==='drop'?e.target_id:e.id;
   const pawn=/^pawn-(\d+)-(\d+)$/.exec(id||''),wall=/^wall-([HV])-(\d+)-(\d+)$/.exec(id||'');
   if(pawn){
    const r=Number(pawn[1]),c=Number(pawn[2]);
    if((v.legalMoves||[]).some(p=>p[0]===r&&p[1]===c))make_move={type:'pawn',r,c};
   }
   if(wall&&mode==='wall'){
    const o=wall[1],r=Number(wall[2]),c=Number(wall[3]);
    if(o===orientation&&quoridorWallFits(v,r,c,o))make_move={type:'wall',r,c,o};
   }
  }
  const text=(key,args)=>gameUIText(m,key,args);
  const name=i=>{const full=(m.players&&m.players[i]&&m.players[i].name)||text('player_n',{n:i+1});const chars=Array.from(full);return chars.length>22?chars.slice(0,21).join('')+'…':full;};
  const pieces=[],targets=[],labels=[],controls=[];
  const centered=(id,value,y,size,color)=>pieces.push({id:'label-'+id,type:'label-'+size+'-'+color.slice(1),board:'table',position:{x:240,y},text:value,actions:[],z:10});
  centered('title',text('title'),24,26,'#fff2dc');
  let status=v.winner!=null?text('wins',{name:name(v.winner)}):active?text(mode==='wall'?'your_turn_wall':'your_turn_move'):text('waiting_for',{name:name(seat)});
  centered('status',status,54,14,active?'#a0e8c8':'#d3dbea');
  for(let i=0;i<2;i++){
   const top=i===1,color=i===0?'#92e0ca':'#efb098';
   centered('name-'+i,name(i)+(active&&i===seat?' · '+text('your_turn') :''),top?83:650,18,color);
   for(let slot=0;slot<10;slot++){
    const available=slot<counts[i],selected=available&&active&&seat===i&&mode==='wall'&&slot===selectedSlot;
    pieces.push({id:`rack-${i}-${slot}`,type:i===0?'reserve0':'reserve1',board:'table',position:quoridorRack(i,slot),asset:'reserve-wall',opacity:available?(selected?.32:1):.12,actions:[],aria_label:text('reserve_wall',{n:slot+1,count:counts[i]}),z:2});
    if(available&&active&&i===seat)targets.push({id:`reserve-${i}-${slot}`,board:'table',position:quoridorRack(i,slot),asset:'rack-tap',hit_area:{x:-22,y:-22,width:44,height:44},aria_label:text('reserve_wall',{n:slot+1,count:counts[i]})});
   }
   centered('remaining-'+i,text('remaining',{count:counts[i]}),top?141:718,12,'#bdc9d8');
  }
  centered('goal-top',text('goal_player_0',{name:name(0)}),160,13,'#92e0ca');
  centered('goal-bottom',text('goal_player_1',{name:name(1)}),622,13,'#efb098');
  const pawns=v.pawns||[{r:8,c:4},{r:0,c:4}],legal=active?(v.legalMoves||[]):[],ids=legal.map(p=>`pawn-${p[0]}-${p[1]}`);
  for(let i=0;i<2;i++){
   const p={id:'pawn-'+i,type:'pawn'+i,board:'table',position:quoridorCell(pawns[i].r,pawns[i].c),text:String(i+1),z:6,actions:[],aria_label:name(i)};
   // Pawn destinations are direct tap targets; selecting decorative artwork never intercepts them.
   pieces.push(p);
  }
  for(const wall of v.walls||[])pieces.push({id:`wall-${wall.o}-${wall.r}-${wall.c}`,type:wall.o==='H'?'wallH':'wallV',board:'table',position:quoridorWall(wall.r,wall.c),asset:wall.o==='H'?'placed-wall-h':'placed-wall-v',opacity:active&&mode==='wall'?.55:1,z:4,actions:[],aria_label:text(wall.o==='H'?'wall_horizontal':'wall_vertical')});
  if(active)for(const [r,c] of legal)targets.push({id:`pawn-${r}-${c}`,board:'table',position:quoridorCell(r,c),color:'#53c9a7',hit_area:{x:-22,y:-22,width:44,height:44},aria_label:text('move_destination',{r:r+1,c:c+1})});
  if(active&&mode==='wall'&&counts[seat]>0)for(let r=0;r<8;r++)for(let c=0;c<8;c++){
   if(!quoridorWallFits(v,r,c,orientation))continue;
   targets.push({id:`wall-${orientation}-${r}-${c}`,board:'table',position:quoridorWall(r,c),asset:orientation==='H'?'wall-target-h':'wall-target-v',hit_area:{x:-22,y:-22,width:44,height:44},aria_label:text('wall_destination',{r:r+1,c:c+1})});
  }
  if(active){
   if(mode==='wall')controls.push({id:'mode-move',kind:'button',label:text('move_pawn')});
   if(mode==='wall'&&counts[seat]>0)controls.push({id:'wall-orientation',kind:'button',label:text(orientation==='H'?'wall_horizontal':'wall_vertical')});
  }
  return {scene:{pieces,targets,labels,controls},local_state:{moveCount:m.move_count,mode:make_move?'move':mode,orientation,selectedSlot},...(make_move?{make_move}:{})};
 },
 getLastMoveAnimations(view,scene){
  if(!Object.prototype.hasOwnProperty.call(view,'last_move'))return null;
  const m=view.last_move;if(!m)return [];
  const id=m.type==='pawn'?'pawn-'+m.player:`wall-${m.o}-${m.r}-${m.c}`;
  const piece=(scene.pieces||[]).find(p=>p.id===id);if(!piece)return [];
  const source=m.type==='pawn'?quoridorCell(m.from.r,m.from.c):quoridorRack(m.player,m.slot);
  return [{piece_id:id,path:[{board:'table',position:source},{board:piece.board,position:piece.position}],duration_ms:m.type==='pawn'?900:1200}];
 }
};
