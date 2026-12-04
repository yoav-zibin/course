const finnish="brusquembille"==="ristikontra";
const rank=c=>c%13;
const suit=c=>Math.floor(c/13);
const points=c=>({8:10,9:2,10:3,11:4,12:11})[rank(c)]??0;
function legal(s){
  return s.hands[s.seat].filter(c=>!finnish||s.trick.length||s.repeat<3||rank(c)!==s.last);
}
function finish(s,ctx){
  const high=Math.max(...s.scores);
  s.winners=ctx.players.flatMap((_,i)=>s.scores[finnish?i%2:i]===high?[i]:[]);
  const humans=ctx.players.filter(p=>p.kind==="human"&&p.active!==false);
  const winners=humans.filter(p=>s.winners.includes(ctx.players.indexOf(p)));
  const paid=winners.length?winners:humans;
  return {state:s,turn:null,payouts:Object.fromEntries(paid.map((p,i)=>[p.id,
    Math.floor(ctx.pot/paid.length)+Number(i<ctx.pot%paid.length)]))};
}
const game={
  newMatch(ctx){
    const deck=Array.from({length:52},(_,i)=>i).filter(c=>finnish||rank(c)>=5);
    for(let i=deck.length-1;i>0;i--){
      const j=Math.floor(ctx.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];
    }
    const n=ctx.players.length, size=finnish?6:3;
    const hands=ctx.players.map((_,i)=>deck.slice(i*size,i*size+size));
    const stock=deck.slice(n*size);
    const up=finnish?-1:stock.shift();
    if(up>=0)stock.push(up);
    const state={hands,stock,up,seat:0,trick:[],scores:[0,0],last:-1,repeat:0,winners:[]};
    return {state,turn:[ctx.players[0].id]};
  },
  applyMove(s,id,m,ctx){
    const fail=()=>{throw new InvalidMove("Choose a legal move on your turn.");};
    if(!m||Object.keys(m).length!==1||s.winners.length||ctx.players[s.seat].id!==id)fail();
    const n=s.hands.length,i=s.seat;
    const state={...s,hands:s.hands.map(h=>[...h]),stock:[...s.stock],trick:[...s.trick],scores:[...s.scores],seat:(i+1)%n};
    const dark=m.dark===true&&finnish&&s.stock.length>0&&(s.trick.length||s.repeat<3);
    const c=dark?state.stock.shift():m.card;
    if(!dark){
      if(!legal(s).includes(c))fail();
      state.hands[i]=state.hands[i].filter(card=>card!==c);
      if(finnish&&state.stock.length)state.hands[i].push(state.stock.shift());
    }
    state.trick.push({seat:i,card:c});
    if(state.trick.length===n){
      const lead=state.trick[0].card;
      const value=k=>(rank(k)===8?11.5:rank(k))+(suit(k)===suit(s.up)?40:suit(k)===suit(lead)?20:0);
      const winning=state.trick.reduce((a,b)=>(finnish?rank(b.card)===rank(lead):value(b.card)>value(a.card))?b:a);
      state.seat=winning.seat;
      const trickPoints=state.trick.reduce((total,p)=>total+points(p.card),0);
      state.scores[finnish?winning.seat%2:winning.seat]+=trickPoints;
      state.lastTrick={cards:state.trick,winner:winning.seat,points:trickPoints};
      const nextRepeat=rank(lead)===s.last?s.repeat+1:1;
      state.repeat=nextRepeat;state.last=rank(lead);state.trick=[];
      if(!finnish&&state.stock.length)for(let k=0;k<n;k++)state.hands[(state.seat+k)%n].push(state.stock.shift());
      if(state.hands.every(h=>!h.length))return finish(state,ctx);
    }
    return {state,turn:[ctx.players[state.seat].id]};
  },
  viewFor(s,id,ctx){
    const {hands,stock,...publicState}=s;
    const i=ctx.players.findIndex(p=>p.id===id);
    return {...publicState,hand:hands[i]??[],remaining:stock.length,legal:i===s.seat?legal(s):[],
      dark:finnish&&stock.length>0&&(s.trick.length>0||s.repeat<3)};
  },
  computerMove(s){
    const options=legal(s);
    const target=s.trick.length?rank(s.trick[0].card):-1;
    const value=c=>finnish?Number(rank(c)===target)*25-points(c):points(c);
    return {card:[...options].sort((a,b)=>value(b)-value(a))[0]};
  },
  randomMove(s,id,ctx){
    const options=legal(s);
    return {card:options[Math.floor(ctx.random()*options.length)]};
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
