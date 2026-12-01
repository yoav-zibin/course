const RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const SUITS=['Clubs','Diamonds','Hearts','Spades'];
function warPlaces(n,i){return n===2?{deck:{x:i?470:130,y:475},card:{x:i?380:220,y:300}}:{deck:{x:i%2?490:110,y:i<2?245:560},card:{x:i%2?365:235,y:i<2?245:560}};}
function warAsset(c){return 'face-'+(c.rank===14?'A':c.rank===11?'J':c.rank===12?'Q':c.rank===13?'K':c.rank)+'-'+c.suit;}
var gameUI={reduce(message){
 const m=message.type==='ui_event'?message.state_changed:message,v=m.view||m.state||{},e=message.event||{},active=m.status==='ongoing'&&!m.replay&&Number.isInteger(m.acting_for_player_index),n=(v.counts||[]).length,pieces=[],targets=[],controls=[];
 const text=(id,value,y,size=18,color='#dbe8df',x=300,width=570)=>pieces.push({id,type:'txt-'+size+'-'+color.slice(1)+'-'+width,board:'table',position:{x,y},text:value,actions:[]});
 text('title','War',32,28,'#fff0d0');text('round','Battle '+(v.round||1),70);text('pile-count','Battle pile · '+(v.pileCount||0),104,16,'#ffdc84');
 const names=(m.players||[]).map((p,i)=>p.name||'Player '+(i+1));
 let result=v.stage==='war'?'WAR · one card down, one face up':'High card wins the pile';
 if(v.stage==='showdown'){
  const ranks=(v.participants||[]).map(i=>({i,r:v.faceUp[i]?.rank||0})),high=Math.max(...ranks.map(x=>x.r)),w=ranks.filter(x=>x.r===high);
  result=w.length===1?(names[w[0].i]||'Player')+' wins the pile':'Tie · WAR begins next';
 }
 if(m.status==='over')result=v.winner===null?'The game is a draw':(names[v.winner]||'Player')+' wins the game';
 if(m.status!=='over'&&v.last_move?.kind==='resolve')result=v.last_move.winner==null?'Tie · WAR begins next':(names[v.last_move.winner]||'Player')+' wins the pile';
 text('result',result,n===2?620:390,18,'#ffdc84');
 for(let i=0;i<n;i++){
  const pos=warPlaces(n,i),resolved=v.last_move?.kind==='resolve',raw=resolved?(v.last_move.cards||[]).find(c=>c.seat===i)?.card:null,c=resolved?(raw==null?null:{rank:raw%13+2,suit:Math.floor(raw/13)}):(v.faceUp||[])[i],can=active&&i===m.acting_for_player_index&&v.stage!=='showdown';
  text('name-'+i,names[i]||'Player '+(i+1),pos.deck.y-95,18,i===v.turnIdx?'#a2e7ca':'#dbe8df',pos.deck.x,210);
  text('count-'+i,(v.counts[i]||0)+' cards',pos.deck.y+86,15,'#dbe8df',pos.deck.x,210);
  pieces.push({id:'deck-'+i,type:'stock',count:v.counts[i],board:'table',position:pos.deck,actions:can?['tap']:[],aria_label:can?'Flip your top card':'Face-down deck'});
  if(c)pieces.push({id:'battle-'+i,type:'card',asset:warAsset(c),board:'table',position:resolved?(v.last_move.winner==null?{x:300,y:390}:warPlaces(n,v.last_move.winner).deck):pos.card,opacity:resolved?0:1,actions:[],aria_label:(c.rank===14?'Ace':c.rank)+' of '+SUITS[c.suit]});
 }
 let make_move;
 if(active&&e.type==='tap'&&e.id==='deck-'+m.acting_for_player_index&&v.stage!=='showdown')make_move={flip:true};

 const out={scene:{pieces,targets,controls,labels:[]},local_state:{}};if(make_move)out.make_move=make_move;
 if(message.type==='state_changed'&&v.last_move){
  const last=v.last_move,key='war-'+m.move_count,steps=[];
  if(last.kind==='flip'){const pos=warPlaces(n,last.seat);steps.push([{piece_id:'battle-'+last.seat,from:{position:pos.deck,scale:.92},duration_ms:550}]);}
  if(last.kind==='collect')for(const c of last.cards||[]){const target=warPlaces(n,last.winner??c.seat).deck;if(!pieces.some(p=>p.id==='battle-'+c.seat))steps.push([{piece_id:'battle-'+c.seat,exit:true,to:{board:'table',position:target,opacity:0,scale:.8},duration_ms:350}]);}
  if(last.kind==='resolve'){
   const opening=[];
   for(const item of last.cards||[]){const pos=warPlaces(n,item.seat);opening.push({piece_id:'battle-'+item.seat,from:{position:item.seat===last.flipped?pos.deck:pos.card,opacity:1},to:{position:pos.card,opacity:1},duration_ms:550});}
   steps.push(opening);
   steps.push((last.cards||[]).map(item=>({piece_id:'battle-'+item.seat,to:{position:warPlaces(n,item.seat).card,opacity:1},duration_ms:1000})));
   steps.push((last.cards||[]).map(item=>({piece_id:'battle-'+item.seat,duration_ms:400})));
  }
  if(steps.length)out.timeline={key,steps};
 }
 return out;
},getLastMoveAnimations(view,scene){if(!Object.prototype.hasOwnProperty.call(view,'last_move'))return null;const last=view.last_move;if(!last||last.kind!=='flip')return [];const pos=warPlaces(view.counts.length,last.seat);return [{piece_id:'battle-'+last.seat,path:[{board:'table',position:pos.deck},{board:'table',position:pos.card}],duration_ms:550}];}};
