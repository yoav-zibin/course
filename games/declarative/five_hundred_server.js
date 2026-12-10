const mode="five-hundred";
const tarot=["dreierles","dreiertarock"].includes(mode), zwik=mode==="zwikken", quad=mode==="quadrille", coin=mode==="coinche";
const five=mode==="five-hundred", pref=mode==="preference", boston=mode==="boston";
const count=five||pref?10:tarot?16:zwik?3:quad?10:coin?8:13;
const rank=c=>tarot?(c<32?c%8:c-32):c%13;
const suit=c=>tarot?(c<32?Math.floor(c/8):4):Math.floor(c/13);
const partners=five||coin||mode==="vint";
const values=[0,0,0,0,0,0,0,0,10,2,3,4,11];
function color(s,c){
 if(five&&(c===52||rank(c)===9&&[3,2,1,0][s.trump]===suit(c)))return s.trump;
 if(quad&&[51,12].includes(c))return s.trump;
 return suit(c);
}
function power(s,c,led){
 const r=rank(c), t=color(s,c)===s.trump;
 let v=five&&c===52?30:five&&t&&r===9?(suit(c)===s.trump?20:19):r;
 if(coin)v=t?([5,6,10,11,8,12,7,9].indexOf(r)):([5,6,7,9,10,11,8,12].indexOf(r));
 if(quad&&[51,12].includes(c))v=c===51?20:18;
 return v+(t?60:color(s,c)===led?30:0);
}
function legal(s){
 const h=s.hands[s.seat];
 if(s.phase!==2)return [];
 if(!s.table.length)return h;
 const lead=color(s,s.table[0].card);
 const follow=h.filter(c=>color(s,c)===lead);
 const trumps=h.filter(c=>color(s,c)===s.trump);
 if(follow.length){
  if(coin&&lead===s.trump){
   const high=Math.max(...s.table.map(p=>power(s,p.card,lead)));
   const above=follow.filter(c=>power(s,c,lead)>high);
   if(above.length)return above;
  }
  return follow;
 }
 if((tarot||zwik||coin||pref)&&trumps.length){
  if(zwik||coin){
   const high=Math.max(...s.table.map(p=>power(s,p.card,lead)));
   const above=trumps.filter(c=>power(s,c,lead)>high);
   if(above.length)return above;
  }
  return trumps;
 }
 return h;
}
const tarotPoints=c=>c>=32?([32,52,53].includes(c)?13:1):[1,1,1,1,4,7,10,13][rank(c)];
function finish(s,ctx){
 const side=s.solo%2, target=s.bid;
 if(tarot)s.winners=s.points[s.solo]>105?[s.solo]:ctx.players.flatMap((_,i)=>i!==s.solo?[i]:[]);
 else if(partners){
  let winner;
  if(five)winner=s.tricks[side]>=target?side:1-side;
  else if(coin)winner=s.points[side]>=target?side:1-side;
  else{
   const base=[6,8,10,4,12][s.trump]+10*(target-7);
   const totals=s.tricks.map((v,i)=>i<2?v*base:0);
   totals[1-side]+=Math.max(0,target-s.tricks[side])*(target-6)*500;
   winner=totals[0]===totals[1]?-1:totals[0]>totals[1]?0:1;
  }
  s.winners=ctx.players.flatMap((_,i)=>winner<0||i%2===winner?[i]:[]);
 }else{
  const success=s.tricks[s.solo]>=target;
  s.winners=ctx.players.flatMap((_,i)=>(i===s.solo)===success?[i]:[]);
 }
 const humans=ctx.players.filter(p=>p.kind==="human"&&p.active!==false);
 const winners=humans.filter(p=>s.winners.includes(ctx.players.indexOf(p)));
 const paid=winners.length?winners:humans;
 return {state:s,turn:null,payouts:Object.fromEntries(paid.map((p,i)=>[p.id,Math.floor(ctx.pot/paid.length)+Number(i<ctx.pot%paid.length)]))};
}
const bidBounds=()=>[tarot?1:zwik?2:boston?5:quad||five||pref?6:coin?80:7, tarot?4:zwik?3:quad||five||pref?10:coin?160:13];
const game={
 newMatch(ctx){
  const n=ctx.players.length;
  const deck=Array.from({length:tarot?54:five?53:52},(_,i)=>i).filter(c=>tarot||zwik?tarot||rank(c)>=8:five?c===52||rank(c)>=(suit(c)===1||suit(c)===2?2:3):pref?rank(c)>=5:quad?![6,7,8].includes(rank(c)):coin?rank(c)>=5:true);
  for(let i=deck.length-1;i>0;i--){const j=Math.floor(ctx.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
  const hands=ctx.players.map((_,i)=>deck.slice(i*count,i*count+count)), stock=deck.slice(n*count);
  const state={hands,stock,seat:0,solo:0,trump:tarot?4:zwik?suit(stock[0]):4,up:zwik?stock[0]:-1,bid:0,phase:0,passes:0,steps:0,table:[],tricks:Array(n).fill(0),points:Array(n).fill(0),winners:[]};
  return {state,turn:[ctx.players[0].id]};
 },
 applyMove(s,id,m,ctx){
  const fail=()=>{throw new InvalidMove("Choose a legal move on your turn.");};
  const i=s.seat,n=s.hands.length;
  if(!m||Object.keys(m).length!==1||s.winners.length||ctx.players[i].id!==id)fail();
  const state={...s,hands:s.hands.map(h=>[...h]),stock:[...s.stock],table:[...s.table],tricks:[...s.tricks],points:[...s.points]};
  if(s.phase===0){
   const [min,max]=bidBounds();
   if(m.pass===true)state.passes++;
   else{
    if(!Number.isInteger(m.bid)||m.bid<min||m.bid>max||m.bid<=s.bid||(coin&&m.bid%10))fail();
    state.bid=m.bid;state.solo=i;state.passes=0;
   }
   state.last_bid={seat:i,bid:m.bid??0};
   state.steps++;
   state.seat=(i+1)%n;
   if((!partners||coin||five)?state.steps===n:state.passes===12||!state.bid&&state.steps===n){
    if(!state.bid)state.bid=min;
    state.seat=state.solo;
    if(tarot){
     const take=4-state.bid;
     state.hands[state.solo].push(...state.stock.splice(0,take));
     state.phase=take?3:2;
    }else state.phase=zwik?2:1;
   }
  }else if(s.phase===1){
   if(!Number.isInteger(m.trump)||m.trump<0||m.trump>(mode==="vint"?4:3))fail();
   state.trump=m.trump;state.phase=2;
   if(five||pref){state.hands[i].push(...state.stock);state.stock=[];state.phase=3;}
  }else if(s.phase===3){
   if(!s.hands[i].includes(m.discard)||tarot&&tarotPoints(m.discard)===13)fail();
   state.hands[i]=state.hands[i].filter(c=>c!==m.discard);
   if(tarot)state.points[i]+=tarotPoints(m.discard);
   if(state.hands[i].length===count)state.phase=2;
  }else{
   if(!legal(s).includes(m.card))fail();
   state.hands[i]=state.hands[i].filter(c=>c!==m.card);
   state.table.push({seat:i,card:m.card});state.seat=(i+1)%n;
   if(state.table.length===n){
    const led=color(s,state.table[0].card);
    const win=state.table.reduce((a,b)=>power(s,b.card,led)>power(s,a.card,led)?b:a).seat;
    const side=partners?win%2:win;
    state.seat=win;state.tricks[side]++;
    state.points[side]+=state.table.reduce((total,p)=>total+(tarot?tarotPoints(p.card):coin?(suit(p.card)===s.trump&&rank(p.card)===9?20:suit(p.card)===s.trump&&rank(p.card)===7?14:values[rank(p.card)]):0),0);
    state.last_trick={cards:state.table,winner:win};
    state.table=[];
    if(state.hands.every(h=>!h.length)){
     if(coin)state.points[side]+=10;
     return finish(state,ctx);
    }
   }
  }
  return {state,turn:[ctx.players[state.seat].id]};
 },
 viewFor(s,id,ctx){
  const {hands,stock,...visible}=s,i=ctx.players.findIndex(p=>p.id===id);
  const act=i===s.seat&&!s.winners.length;
  const cards=act?legal(s):[];
  const options=[];
  if(act){
   if(s.phase===0){
    options.push({pass:true});
    const [min,max]=bidBounds();
    for(let bid=min;bid<=max;bid+=coin?10:1)if(bid>s.bid)options.push({bid});
   }else if(s.phase===1){
    for(let trump=0;trump<(mode==="vint"?5:4);trump++)options.push({trump});
   }else if(s.phase===3){
    for(const discard of hands[i])if(!tarot||tarotPoints(discard)!==13)options.push({discard});
   }else{
    for(const card of cards)options.push({card});
   }
  }
  return {...visible,...(s.table.length?{lead_suit:color(s,s.table[0].card)}:{}),hand:hands[i]??[],legal:cards,options};
 },
 computerMove(s){
  if(s.phase===0)return s.bid?{pass:true}:{bid:tarot?1:zwik?2:boston?5:quad||five||pref?6:coin?80:7};
  if(s.phase===1)return {trump:suit(s.hands[s.seat].find(c=>c!==52))};
  if(s.phase===3)return {discard:s.hands[s.seat].find(c=>!tarot||tarotPoints(c)!==13)};
  return {card:legal(s)[0]};
 },
 randomMove(s,id,ctx){
  if(s.phase!==2)return this.computerMove(s);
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
    return state.winners.length === roster.length ? {kind: 'draw'} : win(state.winners);
  }
  const applyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {
    const result = applyMove.call(this, state, playerId, move, ctx);
    if (result.turn !== null || result.outcome !== undefined) return result;
    return { ...result, outcome: matchOutcomeFromRules(result.state, ctx) };
  };
}
