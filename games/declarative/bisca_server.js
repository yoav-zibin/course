'use strict';
const BC_POINTS=[0,0,0,0,0,2,3,4,10,11];
function bcClone(x){return JSON.parse(JSON.stringify(x));}
function bcTeam(i,n){return n===2?i:i%2;}
function bcNext(i,n){return (i+n-1)%n;}
function bcShuffle(random){const cards=Array.from({length:40},(_,i)=>i);for(let i=39;i>0;i--){const j=Math.floor(random()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]];}return cards;}
function bcDeal(ctx,dealer,games,round,moves){
 const n=ctx.players.length,q=bcShuffle(ctx.random),hands=Array.from({length:n},()=>[]),d=q;
 for(let k=1;k<=n;k++){const i=(dealer-k+n)%n;hands[i]=d.splice(0,3);}
 const trumpCard=d.shift();d.push(trumpCard);const leader=bcNext(dealer,n);
 return {hands,stock:d,taken:[[],[]],points:[0,0],tricks:[0,0],games:games.slice(),award:[0,0],trick:[],lastTrick:[],lastWinner:-1,dealer,leader,active:leader,trump:Math.floor(trumpCard/10),trumpCard,round,moves,phase:'play',winner:null,winner_team:-1,team_result:null,winning_player_indices:[]};
}
function bcWinner(trick,trump){
 let win=trick[0];for(let i=1;i<trick.length;i++){const q=trick[i],a=Math.floor(q.card/10),b=Math.floor(win.card/10);if(a===b?q.card%10>win.card%10:a===trump)win=q;}return win.seat;
}
function bcPay(winner,ctx){
 const humans=ctx.players.map((p,i)=>({p,i})).filter(x=>x.p.kind==='human'&&x.p.active!==false);if(!ctx.pot||!humans.length)return {};
 const winners=humans.filter(x=>bcTeam(x.i,ctx.players.length)===winner),paid=winners.length?winners:humans,out={};humans.forEach(x=>out[x.p.id]=0);paid.forEach((x,i)=>out[x.p.id]=Math.floor(ctx.pot/paid.length)+(i<ctx.pot%paid.length?1:0));return out;
}
function bcResult(state,ctx){return state.phase==='over'?{state,turn:null,payouts:bcPay(state.winner_team,ctx)}:{state,turn:[ctx.players[state.active].id]};}
function bcChoose(s,seat,ctx){
 if(s.phase==='over'||seat!==s.active)return null;
 if(s.phase==='setup')return {type:'ready'};if(s.phase==='deal'||s.phase==='between')return {type:'next'};const hand=s.hands[seat],n=s.hands.length,team=bcTeam(seat,n),last=s.trick.length===n-1,pot=s.trick.reduce((a,q)=>a+BC_POINTS[q.card%10],0);let best=-1e9,choices=[];
 for(const card of hand){const tr=Math.floor(card/10)===s.trump,value=BC_POINTS[card%10];let score=-value*4-(tr?8:0)-(card%10)*0.1;
  if(s.trick.length){const winner=bcWinner(s.trick.concat({seat,card}),s.trump),own=bcTeam(winner,n)===team,previous=bcTeam(bcWinner(s.trick,s.trump),n)===team;if(own&&last&&previous)score=200+value*4-(tr?12:0);else if(own)score=100+pot*4-value*2-(tr?8:0);}
  if(score>best){best=score;choices=[card];}else if(score===best)choices.push(card);
 }
 return {type:'play',card:choices[Math.floor(ctx.random()*choices.length)]};
}
const game={
 newMatch(ctx){const n=ctx.players.length;return bcResult({hands:Array.from({length:n},()=>[]),stock:[],taken:[[],[]],points:[0,0],tricks:[0,0],games:[0,0],award:[0,0],trick:[],lastTrick:[],lastWinner:-1,dealer:0,leader:n-1,active:0,trump:0,trumpCard:0,round:1,moves:0,phase:'setup',winner:null,winner_team:-1,team_result:null,winning_player_indices:[]},ctx);},
 applyMove(state,id,move,ctx){
  if(state.phase==='over')throw new InvalidMove('The match is over.');const seat=ctx.players.findIndex(p=>p.id===id);if(seat!==state.active)throw new InvalidMove('Wait for your turn.');
  if(!move||typeof move!=='object'||Array.isArray(move))throw new InvalidMove('Choose a legal move.');
  if(state.phase==='setup'){if(move.type!=='ready'||Object.keys(move).length!==1)throw new InvalidMove('Choose a legal move.');const s=bcClone(state);s.phase='deal';s.moves++;return bcResult(s,ctx);}
  if(state.phase==='deal'||state.phase==='between'){
   if(move.type!=='next'||Object.keys(move).length!==1)throw new InvalidMove('Start the next deal.');
   return bcResult(bcDeal(ctx,state.dealer,state.games,state.phase==='deal'?1:state.round+1,state.moves+1),ctx);
  }
  if(move.type!=='play'||Object.keys(move).length!==2||!Number.isInteger(move.card)||!state.hands[seat].includes(move.card))throw new InvalidMove('Choose a card in your hand.');
  const s=bcClone(state),n=s.hands.length;s.hands[seat].splice(s.hands[seat].indexOf(move.card),1);s.trick.push({seat,card:move.card});s.moves++;
  if(s.trick.length<n){s.active=bcNext(seat,n);return bcResult(s,ctx);}
  const winner=bcWinner(s.trick,s.trump),team=bcTeam(winner,n);s.lastTrick=s.trick;s.lastWinner=winner;s.taken[team].push(...s.trick.map(q=>q.card));s.points[team]+=s.trick.reduce((p,q)=>p+BC_POINTS[q.card%10],0);s.tricks[team]++;s.trick=[];s.leader=winner;
  if(s.stock.length)for(let k=0;k<n;k++){const i=(winner-k+n)%n;s.hands[i].push(s.stock.shift());}
  if(s.hands.some(h=>h.length)){s.active=winner;return bcResult(s,ctx);}
  s.award=[0,0];const winning=s.points[0]>60?0:s.points[1]>60?1:-1;
  if(winning>=0){const award=n===2?1:s.tricks[winning]===10?4:s.points[winning]>=91?2:1;s.award[winning]=award;s.games[winning]+=award;if(s.games[winning]>=4){s.winner_team=winning;s.winner=n===2?winning:null;s.team_result=n===4?'won':null;s.winning_player_indices=n===4?[winning,winning+2]:[];s.phase='over';return bcResult(s,ctx);}}
  s.dealer=bcNext(s.dealer,n);s.active=s.dealer;s.phase='between';return bcResult(s,ctx);
 },
 viewFor(s,id,ctx){const i=ctx.players.findIndex(p=>p.id===id),n=s.hands.length;return {hand:i>=0?s.hands[i].slice():[],counts:s.hands.map(h=>h.length),stock:s.stock.length,points:s.phase==='play'?[-1,-1]:s.points.slice(),tricks:s.tricks.slice(),games:s.games.slice(),award:s.award.slice(),trick:bcClone(s.trick),lastTrick:bcClone(s.lastTrick),lastWinner:s.lastWinner,dealer:s.dealer,leader:s.leader,active:s.active,seat:i,team:i>=0?bcTeam(i,n):-1,trump:s.trump,trumpCard:s.trumpCard,trumpAvailable:s.stock.length>0,round:s.round,phase:s.phase,winner:s.winner,winner_team:s.winner_team,team_result:s.team_result,winning_player_indices:s.winning_player_indices.slice()};},
 randomMove(s,id,ctx){return bcChoose(s,ctx.players.findIndex(p=>p.id===id),ctx);},
 computerMove(s,id,ctx){return bcChoose(s,ctx.players.findIndex(p=>p.id===id),ctx);}
};

{
  function choicesForTurn(state,seat) {
  if (state.phase==="setup") return [{type:"ready"}];
  if (state.phase!=="play") return [{type:"next"}];
  return state.hands[seat].map(card=>({type:"play",card}));
  }
  const viewFor=game.viewFor;
  game.viewFor=function(state,id,ctx) {
    const view=viewFor.call(this,state,id,ctx);
    const seat=ctx.players.findIndex(p=>p.id===id);
    return {...view,choices:seat>=0 && (state.phase!=="over" && state.active===seat) ? choicesForTurn(state,seat) : []};
  };
}

// Report the game's outcome independently of its token settlement.
{
  function matchOutcomeFromRules(state, ctx) {
    const winner_ids = ctx.players
      .filter((_, seat) => bcTeam(seat, ctx.players.length) === state.winner_team)
      .map(player => player.id);
    return {kind: 'win', winner_ids};
  }
  const applyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {
    const result = applyMove.call(this, state, playerId, move, ctx);
    if (result.turn !== null || result.outcome !== undefined) return result;
    return { ...result, outcome: matchOutcomeFromRules(result.state, ctx) };
  };
}
