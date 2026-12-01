function eightRank(c){return ['A','2','3','4','5','6','7','8','9','10','J','Q','K'][c%13];}
function eightAsset(c){return 'face-'+eightRank(c)+'-'+[0,1,3,2][Math.floor(c/13)];}
function eightHand(index,count){const columns=Math.min(6,count),row=Math.floor(index/6),items=Math.min(6,count-row*6);return {x:300+(index%6-(items-1)/2)*88,y:505+row*125};}
function eightOpponent(seat){return {x:155+(seat%2)*290,y:175+Math.floor(seat/2)*25};}
var gameUI={reduce(message,localState){
 const m=message.type==='ui_event'?message.state_changed:message,v=m.view||m.state||{},e=message.event||{},active=m.status==='ongoing'&&!m.replay&&Number.isInteger(m.acting_for_player_index),seat=Number.isInteger(m.acting_for_player_index)?m.acting_for_player_index:(m.my_player_index||0),cards=v.hand||[],legal=v.playable||[],pieces=[],targets=[],controls=[];
 const label=(id,text,y,size=18,color='#dbe8df',x=300)=>pieces.push({id,type:'txt-'+size+'-'+color.slice(1)+'-570',board:'table',position:{x,y},text,actions:[]});
 let pending=localState&&localState.moveCount===m.move_count?localState.pendingEight:null,make_move;
 if(!legal.includes(pending))pending=null;
 if(active&&!v.reviewing&&e.type==='tap'){
  const match=/^card-(\d+)$/.exec(e.id||'');if(match&&legal.includes(Number(match[1]))){const c=Number(match[1]);if(c%13===7)pending=c;else make_move={card:c};}
  if(e.id==='cancel-suit')pending=null;
  if(/^suit-[0-3]$/.test(e.id||'')&&pending!==null){make_move={card:pending,chosenSuit:Number(e.id.slice(-1))};pending=null;}
  if(e.id==='stock'&&!legal.length)make_move='draw';
 }
 label('title','Crazy Eights',30,28,'#fff0d0');label('turn',m.status==='over'?'Round complete':active?'Your turn':'Waiting for the next player',72,20);
 (m.players||[]).forEach((p,i)=>{const x=155+(i%2)*290;pieces.push({id:'player-count-'+i,type:'text-narrow',board:'table',position:{x,y:112+Math.floor(i/2)*28},text:(p.name||'Player '+(i+1))+' · '+(v.counts?.[i]||0),actions:[]});});
 pieces.push({id:'stock',type:'stock',count:v.deckCount||0,board:'table',position:{x:205,y:270},actions:active&&!v.reviewing&&!legal.length?['tap']:[],aria_label:'Draw one card'});
 if(Number.isInteger(v.top))pieces.push({id:'card-'+v.top,type:'card',asset:eightAsset(v.top),board:'table',position:{x:395,y:270},actions:[],aria_label:'Discard '+eightRank(v.top)+' '+['Clubs','Diamonds','Spades','Hearts'][Math.floor(v.top/13)]});
 label('stock-label','Draw · '+(v.deckCount||0),350,16,'#dbe8df',205);label('discard-label','Discard',350,16,'#dbe8df',395);
 label('suit','Match '+['♣','♦','♠','♥'][v.suit??0]+' or rank · 8 is wild',390,18,'#ffdc84');label('hand-label','Your hand · '+cards.length+' cards',430,18);
 cards.forEach((c,i)=>pieces.push({id:'card-'+c,type:'card',asset:eightAsset(c),board:'table',position:eightHand(i,cards.length),actions:active&&!v.reviewing&&legal.includes(c)?['tap']:[],aria_label:'Play '+eightRank(c)+' '+['Clubs','Diamonds','Spades','Hearts'][Math.floor(c/13)]}));
 const hintY=505+Math.max(1,Math.ceil(cards.length/6))*125;
 label('hint',v.reviewing?'Move complete · review the table, then pass the device.':pending!==null?'Choose a suit using the buttons above.':active?(legal.length?'Tap a highlighted card to play.':'Tap the deck to draw one card.'):'Cards stay private between players.',hintY,16,'#ffdc84');
 if(pending!==null){for(let s=0;s<4;s++)controls.push({id:'suit-'+s,kind:'button',label:['♣ Clubs','♦ Diamonds','♠ Spades','♥ Hearts'][s]});controls.push({id:'cancel-suit',kind:'button',label:'Cancel suit choice'});}
 const last=v.last_move;
 if(last?.kind==='draw'&&last.seat!==seat)pieces.push({id:'draw-back',type:'back',asset:'card_back',board:'table',position:eightOpponent(last.seat),actions:[],aria_label:'Opponent drew one hidden card'});
 if(v.reviewing){controls.push({id:'pass-device',kind:'button',label:'Pass device'});if(active&&e.type==='tap'&&e.id==='pass-device')make_move={continue:true};}
 if(make_move!==undefined&&m.local_play_mode==='pass'&&!v.reviewing){make_move=make_move==='draw'?{draw:true,review:true}:{...make_move,review:true};}
 const out={scene:{pieces,targets,controls,labels:[]},local_state:{pendingEight:pending,moveCount:m.move_count}};if(make_move!==undefined)out.make_move=make_move;
 if(message.type==='state_changed'&&last){const key='eights-'+m.move_count;
  if(last.kind==='draw'){
   const id=last.seat===seat?'card-'+last.card:'draw-back';if(pieces.some(p=>p.id===id))out.timeline={key,steps:[[{piece_id:id,from:{position:{x:205,y:270},scale:.92},duration_ms:650}]]};
  }else if(last.kind==='play')out.timeline={key,steps:[[{piece_id:'card-'+last.card,from:{position:last.seat===seat?eightHand(last.index,last.count):eightOpponent(last.seat)},duration_ms:600}]]};
 }
 return out;
},getLastMoveAnimations(view,scene){const last=view.last_move;if(!Object.prototype.hasOwnProperty.call(view,'last_move'))return null;if(!last)return [];const id=last.kind==='draw'?(last.card===null?'draw-back':'card-'+last.card):'card-'+last.card,piece=scene.pieces.find(p=>p.id===id);if(!piece)return [];return [{piece_id:id,path:[{board:'table',position:last.kind==='draw'?{x:205,y:270}:eightOpponent(last.seat)},{board:'table',position:piece.position}],duration_ms:650}];}};
