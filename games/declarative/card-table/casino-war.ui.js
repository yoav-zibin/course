function casinoAsset(c){return 'face-'+['A','2','3','4','5','6','7','8','9','10','J','Q','K'][c.rank-1]+'-'+[0,1,3,2][c.suit];}
var gameUI={reduce(message){
 const m=message.type==='ui_event'?message.state_changed:message,v=m.view||m.state||{},e=message.event||{},active=m.status==='ongoing'&&!m.replay&&Number.isInteger(m.acting_for_player_index),pieces=[],targets=[],controls=[];
 const label=(id,text,y,size=18,color='#dbe8df',x=300)=>pieces.push({id,type:'txt-'+size+'-'+color.slice(1)+'-570',board:'table',position:{x,y},text,actions:[]});
 label('title','Casino War',34,28,'#fff0d0');label('round','Hand '+Math.max(1,v.round||0)+' of 10',77,18);label('score','You '+(v.playerWins||0)+' · Dealer '+(v.dealerWins||0)+' · Ties '+(v.ties||0),116,19,'#ffdc84');
 pieces.push({id:'stock',type:'deck-art',asset:'deck-stack',board:'table',position:{x:300,y:235},actions:active?['tap']:[],aria_label:active?'Flip your card and reveal dealer':'Deck'});
 label('stock-label',active?(v.round?'Tap deck · next hand':'Tap deck · flip your card'):'Ten hands complete',315,16);
 label('you','You',355,20,'#a4e6ce',170);label('dealer','Automatic dealer',355,20,'#dbe8df',430);
 for(const [who,c,x] of [['player',v.playerCard,170],['dealer',v.dealerCard,430]])if(c)pieces.push({id:who+'-'+v.round,type:'card',asset:casinoAsset(c),board:'table',position:{x,y:660},opacity:0,actions:[],aria_label:who+' '+['A','2','3','4','5','6','7','8','9','10','J','Q','K'][c.rank-1]+' '+['Clubs','Diamonds','Spades','Hearts'][c.suit]});
 else pieces.push({id:who+'-empty',type:'back',asset:'card_back',board:'table',position:{x,y:440},opacity:.25,actions:[]});
 const high=c=>c.rank===1?14:c.rank;
 let result='Higher card wins · aces high';
 if(v.playerCard&&v.dealerCard)result=high(v.playerCard)>high(v.dealerCard)?'You win this hand':high(v.playerCard)<high(v.dealerCard)?'Dealer wins this hand':'Tie · no hand win';
 if(m.status==='over')result=v.playerWins>v.dealerWins?'You win the match!':v.playerWins<v.dealerWins?'Dealer wins the match':'Match tied';
 label('result',result,560,23,'#ffdc84');label('hint','One tap per hand · dealer reveals automatically',615,15);
 const out={scene:{pieces,targets,controls,labels:[]},local_state:{}};
 if(active&&e.type==='tap'&&e.id==='stock')out.make_move={kind:v.phase==='deal'?'deal':'next'};
 if(message.type==='state_changed'&&v.last_move){
  const steps=[];
  steps.push([{piece_id:'player-'+v.round,from:{position:{x:300,y:235},opacity:0,scale:.92},to:{position:{x:170,y:440},opacity:1},duration_ms:550}]);
  steps.push([{piece_id:'dealer-'+v.round,from:{position:{x:300,y:235},opacity:0,scale:.92},to:{position:{x:430,y:440},opacity:1},duration_ms:550}]);
  steps.push([{piece_id:'result',from:{opacity:0},duration_ms:220},{piece_id:'score',from:{opacity:0},duration_ms:220}]);
  steps.push(['player','dealer'].map(w=>({piece_id:w+'-'+v.round,to:{position:{x:w==='player'?170:430,y:440},opacity:1},duration_ms:1000})));
  steps.push(['player','dealer'].map(w=>({piece_id:w+'-'+v.round,duration_ms:400})));
  out.timeline={key:'casino-hand-'+v.round,steps};
 }
 return out;
},getLastMoveAnimations(){return [];}};
