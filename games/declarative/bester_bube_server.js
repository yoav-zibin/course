const suit=c=>Math.floor(c/13), rank=c=>c%13;
function color(c,trump){
  return rank(c)===9&&suit(c)===[3,2,1,0][trump]?trump:suit(c);
}
function strength(c,trump,lead){
  const effective=color(c,trump);
  const value=effective===trump&&rank(c)===9?(suit(c)===trump?15:14):rank(c);
  return value+(effective===trump?40:effective===lead?20:0);
}
function legal(s){
  const hand=s.hands[s.seat];
  if(!s.trick.length)return hand;
  const lead=color(s.trick[0].card,s.trump);
  const follow=hand.filter(c=>color(c,s.trump)===lead);
  const trumps=hand.filter(c=>color(c,s.trump)===s.trump);
  return follow.length?follow:trumps.length?trumps:hand;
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
    const j=Math.floor(ctx.random()*(i+1));
    [deck[i],deck[j]]=[deck[j],deck[i]];
  }
  const state={hands:Array.from({length:n},(_,i)=>deck.slice(i*5,i*5+5)),stock:deck.slice(n*5),
    up:deck[n*5],trump:suit(deck[n*5]),seat:0,phase:1,active:ctx.players.map((_,i)=>i),scores:Array(n).fill(0),trick:[],winners:[]};
  return {state,turn:[ctx.players[0].id]};
 },
 applyMove(s,id,m,ctx){
  const fail=()=>{throw new InvalidMove("Choose a legal move on your turn.");};
  const i=s.seat,n=s.hands.length;
  if(!m||Object.keys(m).length!==1||s.winners.length||ctx.players[i].id!==id)fail();
  const state={...s,hands:s.hands.map(h=>[...h]),stock:[...s.stock],active:[...s.active],
    scores:[...s.scores],trick:[...s.trick]};
   if(!legal(s).includes(m.card))fail();
   state.hands[i]=state.hands[i].filter(c=>c!==m.card);
   state.trick.push({seat:i,card:m.card});
   if(state.trick.length===s.active.length){
     const lead=color(state.trick[0].card,s.trump);
     const power=c=>strength(c,s.trump,lead);
     state.seat=state.trick.reduce((a,b)=>power(b.card)>power(a.card)?b:a).seat;
     state.last_trick={cards:state.trick,winner:state.seat};
     state.scores[state.seat]++;
     state.trick=[];
     if(state.scores.reduce((a,b)=>a+b,0)===5)return finish(state,ctx);
   }else state.seat=s.active[(s.active.indexOf(i)+1)%s.active.length];
  return {state,turn:[ctx.players[state.seat].id]};
 },
 viewFor(s,id,ctx){
   const {hands,stock,...visible}=s;
   const i=ctx.players.findIndex(p=>p.id===id);
   return {...visible,hand:hands[i]??[],canFold:false,
     legal:!s.winners.length&&i===s.seat?legal(s):[]};
 },
 computerMove(s){
   return {card:legal(s)[0]};
 },
 randomMove(s,id,ctx){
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
