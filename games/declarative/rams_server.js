const suit=c=>Math.floor(c/13), rank=c=>c%13;
function strength(c,trump,lead){
  return rank(c)+(suit(c)===trump?40:suit(c)===lead?20:0);
}
function legal(s){
  const hand=s.hands[s.seat];
  if(!s.trick.length)return hand;
  const lead=suit(s.trick[0].card);
  const follow=hand.filter(c=>suit(c)===lead);
  const trumps=hand.filter(c=>suit(c)===s.trump);
  const allowed=follow.length?follow:trumps.length?trumps:hand;
  const high=Math.max(...s.trick.map(p=>strength(p.card,s.trump,lead)));
  const beating=allowed.filter(c=>strength(c,s.trump,lead)>high);
  return beating.length?beating:allowed;
}
function finish(s,ctx){
  const best=Math.max(...s.scores);
  s.winners=s.active.filter(i=>s.scores[i]===best);
  const humans=ctx.players.filter(p=>p.kind==="human"&&p.active!==false);
  const winners=humans.filter(p=>s.winners.includes(ctx.players.indexOf(p)));
  const paid=winners.length?winners:humans;
  return {state:s,turn:null,payouts:Object.fromEntries(paid.map((p,i)=>[p.id,
    Math.floor(ctx.pot/paid.length)+Number(i<ctx.pot%paid.length)]))};
}
const game={
 newMatch(ctx){
  const n=ctx.players.length;
  const deck=Array.from({length:52},(_,i)=>i).filter(c=>rank(c)>=5);
  for(let i=31;i>0;i--){
    const j=Math.floor(ctx.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];
  }
  const state={hands:Array.from({length:n},(_,i)=>deck.slice(i*5,i*5+5)),stock:deck.slice(n*5,n*5+5),
    up:deck[n*5+5],trump:suit(deck[n*5+5]),seat:0,phase:0,active:[],scores:Array(n).fill(0),trick:[],winners:[]};
  return {state,turn:[ctx.players[0].id]};
 },
 applyMove(s,id,m,ctx){
  const fail=()=>{throw new InvalidMove("Choose a legal move on your turn.");};
  const i=s.seat,n=s.hands.length;
  if(!m||Object.keys(m).length!==1||s.winners.length||ctx.players[i].id!==id)fail();
  const state={...s,hands:s.hands.map(h=>[...h]),stock:[...s.stock],active:[...s.active],
    scores:[...s.scores],trick:[...s.trick]};
  if(s.phase===0){
   if(!Array.isArray(m.discard)||![0,5].includes(m.discard.length)||
      m.discard.length>state.stock.length||new Set(m.discard).size!==m.discard.length||
      !m.discard.every(c=>s.hands[i].includes(c)))fail();
   const swapped=m.discard.length===5;
   state.active.push(i);
   if(swapped)state.hands[i]=state.stock.splice(0,5);
   state.lastChoice={seat:i,swapped};
   state.seat++;
   if(state.seat===n){
     state.phase=1;state.seat=state.active[0];
   }
  }else{
   if(!legal(s).includes(m.card))fail();
   delete state.lastChoice;
   state.hands[i]=state.hands[i].filter(c=>c!==m.card);
   state.trick.push({seat:i,card:m.card});
   if(state.trick.length===s.active.length){
     const lead=suit(state.trick[0].card);
     const power=c=>strength(c,s.trump,lead);
     state.seat=state.trick.reduce((a,b)=>power(b.card)>power(a.card)?b:a).seat;
     state.lastTrick={cards:state.trick,winner:state.seat};
     state.scores[state.seat]++;state.trick=[];
     if(state.scores.reduce((a,b)=>a+b,0)===5)return finish(state,ctx);
   }else state.seat=s.active[(s.active.indexOf(i)+1)%s.active.length];
  }
  return {state,turn:[ctx.players[state.seat].id]};
 },
 viewFor(s,id,ctx){
   const {hands,stock,...visible}=s;
   const i=ctx.players.findIndex(p=>p.id===id);
   return {...visible,hand:hands[i]??[],canFold:false,canSwap:s.phase===0&&stock.length===5,
     legal:s.phase===1&&!s.winners.length&&i===s.seat?legal(s):[]};
 },
 computerMove(s){
   if(s.phase===0)return {discard:s.stock.length&&s.hands[s.seat].every(c=>suit(c)!==s.trump)?s.hands[s.seat]:[]};
   return {card:legal(s)[0]};
 },
 randomMove(s,id,ctx){
   if(s.phase===0)return this.computerMove(s);
   const options=legal(s);return {card:options[Math.floor(ctx.random()*options.length)]};
 }
};

// Report the game's outcome independently of its token settlement.
{
  function matchOutcomeFromRules(state, ctx) {
    const roster = ctx.players;
    const win = winners => {
      const ids = winners.map(winner => {
        const player = Number.isInteger(winner) ? roster[winner] : roster.find(p => p.id === winner);
        if (!player) throw new Error('Match winner must be a roster player');
        return player.id;
      });
      return ids.length ? {kind: 'win', winner_ids: ids} : {kind: 'draw'};
    };
    const tied = winners => winners.length === 1 ? win(winners) : {kind: 'draw'};
    return tied(state.winners);
  }
  const applyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {
    const result = applyMove.call(this, state, playerId, move, ctx);
    if (result.turn !== null || result.outcome !== undefined) return result;
    return { ...result, outcome: matchOutcomeFromRules(result.state, ctx) };
  };
}
