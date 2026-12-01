const SOURCE_STRINGS={
 title:"Six-Card Golf", phase_flip:"Choose two cards to turn face up.", phase_draw:"Draw from the stock or discard pile.", phase_replace:"Tap one of your six cards to replace it.", phase_discard:"Choose one of your face-down cards to reveal.", waiting:"Waiting for {name}…", your_turn:"Your turn", draw_stock:"Draw from stock", draw_discard:"Take discard", discard_flip:"Discard & reveal", cancel:"Use drawn card", flip_selected:"Turn over selected cards", selected:"{count} selected — tap one more card", score:"VISIBLE SCORE  {score}", final_score:"FINAL SCORE  {score}", stock:"Stock · {count} cards", discard:"Discard", scoring_guide:"A=1 · 2=−2 · 3–10=face value · J/Q=10 · K=0 · column pairs=0", column_total:"{calculation}", drawn:"Drawn card", card_hidden:"Face-down card", card_named:"{rank} of {suit} · {points} points", win:"Winner: {name} · {score}", tie:"Tie · {score}",
 suit_clubs:"Clubs",suit_diamonds:"Diamonds",suit_hearts:"Hearts",suit_spades:"Spades", server_not_seated:"not seated", server_game_over:"game over", server_not_your_flip:"not your flip", server_flip_2_cards:"flip 2 cards", server_pick_2_different_cards:"pick 2 different cards", server_already_face_up:"already face up", server_not_in_play:"not in play", server_not_your_turn:"not your turn", server_bad_move:"bad move", server_already_drew:"already drew", server_draw_stock_or_discard:"draw stock or discard", server_discard_empty:"discard empty", server_stock_empty:"stock empty", server_draw_first:"draw first", server_pick_a_card:"pick a card", server_only_stock_draw_can_flip:"only stock draw can flip", server_unknown_move:"unknown move"
};
function golfText(m,key,args={}){let s=(m.strings||{})[key]||SOURCE_STRINGS[key]||key;return s.replace(/\{(\w+)\}/g,(_,k)=>args[k]===undefined?"":String(args[k]));}
function golfRank(r){return r===1?"A":r===11?"J":r===12?"Q":r===13?"K":String(r);}
function golfValue(r){return r===1?1:r===2?-2:r>=3&&r<=10?r:r===11||r===12?10:0;}
function golfKnownScore(hand){let score=0;for(let i=0;i<3;i++){const a=hand[i],b=hand[i+3];if(a&&b&&a.up&&b.up&&a.r===b.r)continue;if(a&&a.up)score+=golfValue(a.r);if(b&&b.up)score+=golfValue(b.r);}return score;}
function golfCenterX(text,font,center=380){return center;}
var gameUI={reduce(message,localState){
 const m=message.type==="ui_event"?(message.state_changed||{}):message,v=m.view||m.state||{},e=message.type==="ui_event"?(message.event||{}):{};
 const active=m.status==="ongoing"&&!m.replay&&Number.isInteger(m.acting_for_player_index),seat=m.acting_for_player_index;
 const n=(m.players||[]).length,me=Number.isInteger(m.my_player_index)?m.my_player_index:0;
 const old=localState&&localState.moveCount===m.move_count?localState:{};
 let selected=Array.isArray(old.selected)?old.selected.slice(0,1):[],make_move;
 const hands=v.hands||[],phase=v.phase,hand=hands[seat]||[];
 let discardDraw=old.discardDraw===true&&phase==="play"&&v.drew&&v.drew.from==="stock";
 if(e.type==="tap"&&active&&phase==="play"&&v.drew&&v.drew.from==="stock"){
   if(e.id==="discard-draw"&&hand.some(c=>!c.up))discardDraw=!discardDraw;
   if(e.id==="cancel-discard")discardDraw=false;
 }
 const cardId=uid=>`card-${uid}`;
 const rankName=r=>golfRank(r);
 const cardArt=(c)=>`face-${golfRank(c.r)}-${c.s}`;
 if(e.type==="tap"&&e.id==="stock-reshuffle"&&active&&phase==="play"&&!v.drew)make_move={kind:"draw",from:"stock"};
 if(e.type==="tap"&&e.id&&e.id.startsWith("card-")&&active){
   const uid=e.id.slice(5);
   const index=hand.findIndex(c=>String(c.uid)===uid);
   if(phase==="flip"&&index>=0&&!hand[index].up){
     if(selected.length===0)selected=[index];else if(selected[0]!==index){make_move={kind:"flip",idxs:[selected[0],index]};selected=[];}
   }else if(phase==="play"&&v.drew&&!v.drew.hidden&&index>=0){
     if(!discardDraw)make_move={kind:"replace",idx:index};
     else if(!hand[index].up)make_move={kind:"discardFlip",idx:index};
   }else if(phase==="play"&&!v.drew){
     if(v.stockTopUid!=null&&String(v.stockTopUid)===uid)make_move={kind:"draw",from:"stock"};
     else if(v.discard&&v.discard.length&&String(v.discard[v.discard.length-1].uid)===uid)make_move={kind:"draw",from:"discard"};
   }
 }
 const pieces=[],labels=[],controls=[];
 const cardScale=n===2?1:n===3?0.70:n===4?0.62:n===5?0.56:0.50,colGap=Math.round(140*cardScale),rowGap=Math.round(70*cardScale);
 const opponents=n===2?[[380,100]]:n===3?[[220,100],[540,100]]:n===4?[[220,100],[540,100],[220,660]]:n===5?[[220,100],[540,100],[220,540],[540,540]]:[[220,100],[540,100],[220,540],[540,540],[540,790]];
 const positions=new Array(n);positions[me]=n===4?[540,660]:n===5?[380,790]:n===6?[220,790]:[380,660];let opponent=0;for(let pi=0;pi<n;pi++)if(pi!==me)positions[pi]=opponents[opponent++];
 const faceAsset=(c)=>`face-${golfRank(c.r)}-${c.s}`;
 const faceName=(c)=>`${rankName(c.r)} ${["♣","♦","♥","♠"][c.s]}`;
 const faceSuit=(c)=>golfText(m,["suit_clubs","suit_diamonds","suit_hearts","suit_spades"][c.s]);
 const title=golfText(m,"title");labels.push({id:"title",text:title,x:golfCenterX(title,30),y:28,font_size:30,color:"#fff1d6"});
 const statusText=m.status==="over"?((v.winner==null||(v.scores||[]).filter(score=>score===Math.min(...v.scores)).length>1)?golfText(m,"tie",{score:Math.min(...(v.scores||[]))}):golfText(m,"win",{name:(m.players[v.winner]||{}).name,score:(v.scores||[])[v.winner]})):active?golfText(m,"your_turn"):golfText(m,"waiting",{name:(m.players[(m.turn_of_player_indices||[])[0]]||{}).name||"…"});labels.push({id:"round-status",text:statusText,x:golfCenterX(statusText,18),y:60,font_size:18,color:"#b8dcbd"});
 for(let pi=0;pi<n;pi++){
   const [cx,startY]=positions[pi],cy=startY+82+53.5*cardScale+rowGap,canTouch=active&&seat===pi;
   const person=(m.players[pi]||{}).name||`Player `+(pi+1);
   const textScale=n===2?1:0.80;
   labels.push({id:`player-${pi}`,text:person,x:cx,y:startY+12,font_size:20,role:"name",scale:textScale});
   const scoreText=v.phase==="over"&&Array.isArray(v.scores)?golfText(m,"final_score",{score:v.scores[pi]}):golfText(m,"score",{score:golfKnownScore(hands[pi]||[])});
   labels.push({id:`score-${pi}`,text:scoreText,x:cx,y:startY+44,font_size:20,role:"score",scale:textScale});
   for(let col=0;col<3;col++){
     const a=(hands[pi]||[])[col],b=(hands[pi]||[])[col+3];
     const total=a&&b&&a.up&&b.up?(a.r===b.r?0:golfValue(a.r)+golfValue(b.r)):"?";
     const calculation=`${a&&a.up?golfValue(a.r):"?"} + ${b&&b.up?golfValue(b.r):"?"}${total!=="?"?" = "+total:""}`;
     const text=golfText(m,"column_total",{calculation});
     labels.push({id:`column-${pi}-${col}`,text,x:golfCenterX(text,n===2?12:10,cx+(col-1)*colGap),y:cy+rowGap+53.5*cardScale+20,font_size:14,role:total===0?"column-zero":"column",scale:n===2?1:cardScale*1.2});
   }
   for(let j=0;j<6;j++){
     const c=(hands[pi]||[])[j];if(!c||c.uid==null)continue;
     const row=j<3?0:1,col=j%3,x=cx+(col-1)*colGap,y=cy+(row?rowGap:-rowGap)-(c.up?4*cardScale:0),id=cardId(c.uid);
     const isSelected=canTouch&&selected[0]===j;
     let enabled=false;
     if(canTouch&&phase==="flip")enabled=!c.up;
     if(canTouch&&phase==="play"&&v.drew&&!v.drew.hidden)enabled=!discardDraw||!c.up;
     pieces.push({id,type:"card",board:"table",position:{x,y},scale:cardScale,face:c.up?"front":"back",asset:c.up?faceAsset(c):"card_back",text:"",selected:isSelected,actions:enabled?["tap"]:[],aria_label:c.up?golfText(m,"card_named",{rank:rankName(c.r),suit:faceSuit(c),points:golfValue(c.r)}):golfText(m,"card_hidden"),animation:{kind:"move",key:`golf:${id}:${c.up?"up":"down"}`,duration_ms:1100}});
   }
 }
 const stackX=250,discardX=380,drawnX=510,pileY=n===2?545:n<=4?440:410,stockDepth=Math.max(0,(v.stockCount||0)-1)*0.6,groundY=pileY+30;
 if(v.stockTopUid!=null&&v.stockCount>0){const id=cardId(v.stockTopUid);pieces.push({id,type:"stock",count:v.stockCount,board:"table",position:{x:stackX,y:groundY-stockDepth},face:"back",asset:"card_back",actions:active&&phase==="play"&&!v.drew?["tap"]:[],aria_label:golfText(m,"stock",{count:v.stockCount}),animation:{kind:"move",key:`golf:${m.move_count}:${id}`,duration_ms:1100}});}else if(v.stockCount===0){pieces.push({id:"stock-reshuffle",type:"stock",count:0,board:"table",position:{x:stackX,y:groundY-stockDepth},face:"back",asset:"card_back",actions:active&&phase==="play"&&!v.drew?["tap"]:[],aria_label:golfText(m,"stock",{count:0})});}
 if(v.discard&&v.discard.length){const c=v.discard[v.discard.length-1],id=cardId(c.uid);pieces.push({id,type:"card",board:"table",position:{x:discardX,y:groundY},face:"front",asset:faceAsset(c),actions:active&&phase==="play"&&!v.drew?["tap"]:[],aria_label:golfText(m,"card_named",{rank:rankName(c.r),suit:faceSuit(c),points:golfValue(c.r)}),animation:{kind:"move",key:`golf:${m.move_count}:${id}`,duration_ms:1100}});}
 if(v.drew){const c=v.drew, id=cardId(c.uid);pieces.push({id,type:"card",board:"table",position:{x:drawnX,y:pileY},face:c.hidden?"back":"front",asset:c.hidden?"card_back":faceAsset(c),aria_label:c.hidden?golfText(m,"card_hidden"):golfText(m,"card_named",{rank:rankName(c.r),suit:faceSuit(c),points:golfValue(c.r)}),actions:[],animation:{kind:"move",key:`golf:${m.move_count}:${id}`,duration_ms:1100}});}
 const stockLabel=golfText(m,"stock",{count:v.stockCount||0}),discardLabel=golfText(m,"discard"),drawnLabel=golfText(m,"drawn");labels.push({id:"stock-label",text:stockLabel,x:golfCenterX(stockLabel,13,stackX),y:groundY+70.5,font_size:13,color:"#fff1d6"});labels.push({id:"discard-label",text:discardLabel,x:golfCenterX(discardLabel,13,discardX),y:groundY+70.5,font_size:13,color:"#fff1d6"});if(v.drew)labels.push({id:"drawn-label",text:drawnLabel,x:golfCenterX(drawnLabel,13,drawnX),y:groundY+70.5,font_size:13,color:"#fff1d6"});
 let hint=m.status==="over"?"All cards revealed · lowest score wins.":golfText(m,"waiting",{name:(m.players[(m.turn_of_player_indices||[])[0]]||{}).name||"…"});
 if(active){if(phase==="flip")hint=selected.length?golfText(m,"selected",{count:1}):golfText(m,"phase_flip");else if(v.drew)hint=golfText(m,discardDraw?"phase_discard":"phase_replace");else hint=golfText(m,"phase_draw");}
 // Keep this slot and key mounted through every phase. Inserting/removing it
 // above the canvas shifts the table and can trigger native scroll anchoring.
 const canDiscard=active&&phase==="play"&&v.drew&&v.drew.from==="stock"&&hand.some(c=>!c.up);
 controls.push({id:"discard-draw",kind:"button",label:golfText(m,discardDraw?"cancel":"discard_flip"),disabled:!canDiscard});
 labels.push({id:"hint",text:hint,x:golfCenterX(hint,15),y:86,font_size:14,color:"#d7cfb7"});
 labels.push({id:"score-guide",text:golfText(m,"scoring_guide"),x:380,y:1070,font_size:12,color:"#d7cfb7"});
 // Text pieces use the renderer's native middle anchor. No guessed text widths.
 for(const label of labels){
   const role=label.role||(label.id==="title"?"title":label.id==="round-status"?"status":label.id==="hint"?"instruction":label.id==="score-guide"?"guide":"pile");
   pieces.push({id:`label-${label.id}`,type:`text-${role}`,board:"table",position:{x:label.x,y:label.y},text:label.text,scale:label.scale||1,actions:[],z:10});
 }
 for(const piece of pieces)piece.position.x*=600/760;
 const result={scene:{pieces,targets:[],labels:[],controls},local_state:{moveCount:m.move_count,selected,discardDraw:make_move?false:!!discardDraw}};
 if(make_move)result.make_move=make_move;return result;
},
getLastMoveAnimations(view,scene){
 if(!Object.prototype.hasOwnProperty.call(view,"last_move"))return null;
 const m=view.last_move;if(!m)return [];
 const pieces=scene.pieces||[],n=(view.hands||[]).length,pileY=n===2?545:n<=4?440:410;
 const pile=x=>({board:"table",position:{x:x*600/760,y:x===380?pileY+30:x===250?pileY+30-Math.max(0,(view.stockCount||0)-1)*0.6:pileY}});
 const find=uid=>pieces.find(p=>p.id===`card-${uid}`);
 const at=p=>({board:p.board,position:{...p.position}});
 const plan=[];
 const travel=(uid,from,duration)=>{const p=find(uid);if(p)plan.push({piece_id:p.id,path:[from,at(p)],duration_ms:duration});};
 const reveal=uid=>{const p=find(uid);if(p)travel(uid,{board:p.board,position:{x:p.position.x,y:p.position.y+18}},650);};
 if(m.kind==="draw"){const from=pile(m.from==="stock"?250:380);if(m.from==="stock")from.position.y-=0.6;travel(m.uid,from,1200);}
 else if(m.kind==="replace"){
   const incoming=find(m.uid);if(incoming)travel(m.outgoing_uid,at(incoming),750);
   travel(m.uid,pile(510),1100);
 }else if(m.kind==="discardFlip"){
   travel(m.uid,pile(510),850);reveal(m.reveal_uid);
 }else if(m.kind==="flip")for(const uid of m.uids||[])reveal(uid);
 return plan;
}};
