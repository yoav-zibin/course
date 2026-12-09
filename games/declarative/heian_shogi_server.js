const sho="heian"==="sho";
const W=9,H=sho?9:8,S=W*H;
const back=[6,9,2,3,1,3,2,9,6];
const promotions={2:8,5:8,6:8,9:8,4:11,7:12,10:13};
const owner=p=>p>0?0:1;
const royal=p=>[1,13].includes(Math.abs(p));
function reaches(board,from,to){
  const p=board[from],k=Math.abs(p),forward=-Math.sign(p);
  const dx=to%W-from%W,dy=Math.floor(to/W)-Math.floor(from/W);
  const x=Math.abs(dx),y=Math.abs(dy);
  if(!x&&!y)return false;
  if(k===1||k===13)return x<=1&&y<=1;
  if(k===10)return x<=1&&y<=1&&(x!==0||dy!==-forward);
  if(k===2)return x<=1&&y===1&&(dy===forward||x===1);
  if(k===3||k===8)return x<=1&&y<=1&&(dy===forward||!x||!y);
  if(k===5)return !x&&dy===forward;
  if(k===9)return x===1&&dy===2*forward;
  if(k===11&&x+y===1||k===12&&x===1&&y===1)return true;
  if(k===6&&(x||dy*forward<=0)||[4,11].includes(k)&&x!==y||[7,12].includes(k)&&x&&y)return false;
  const step=Math.sign(dx)+W*Math.sign(dy);
  for(let i=from+step;i!==to;i+=step)if(board[i])return false;
  return true;
}
function changed(board,m){
  const next=[...board],p=next[m.from];
  next[m.from]=0;
  next[m.to]=m.promote?Math.sign(p)*promotions[Math.abs(p)]:p;
  return next;
}
function moves(board,seat){
  const options=[], enemy=1-seat;
  const last=seat===0?0:H-1;
  const zone=row=>Math.abs(row-last)<3;
  for(let from=0;from<S;from++){
    const p=board[from],k=Math.abs(p);
    if(!p||owner(p)!==seat)continue;
    const row=Math.floor(from/W);
    for(let to=0;to<S;to++){
      const dst=board[to];
      if(dst&&owner(dst)!==enemy||!reaches(board,from,to))continue;
      const dest=Math.floor(to/W);
      const possible=promotions[k]&&(zone(row)||zone(dest));
      const forced=possible&&([5,6].includes(k)&&dest===last||k===9&&Math.abs(dest-last)<2);
      for(const promote of forced?[true]:possible?[false,true]:[false])options.push({from,to,promote});
    }
  }
  return options;
}
function finish(state,ctx){
  const humans=ctx.players.filter(p=>p.kind==="human"&&p.active!==false);
  const winners=humans.filter(p=>state.winners.includes(ctx.players.indexOf(p)));
  const paid=winners.length?winners:humans;
  return {state,turn:null,payouts:Object.fromEntries(paid.map((p,i)=>[p.id,
    Math.floor(ctx.pot/paid.length)+Number(i<ctx.pot%paid.length)]))};
}
const game={
  newMatch(ctx){
    const second=sho?[0,4,0,0,10,0,0,7,0]:Array(9).fill(0);
    const board=[...back.map(n=>-n),...second.map(n=>-n).reverse(),...Array(9).fill(-5),
      ...Array(W*(H-6)).fill(0),...Array(9).fill(5),...second,...back];
    const state={board,seat:0,ply:0,history:[board.join(",")],winners:[],over:false};
    return {state,turn:[ctx.players[0].id]};
  },
  applyMove(s,id,m,ctx){
    if(!m||Object.keys(m).length!==3||s.over||ctx.players[s.seat].id!==id||
      !moves(s.board,s.seat).some(o=>o.from===m.from&&o.to===m.to&&o.promote===m.promote))
      throw new InvalidMove("Choose a legal move on your turn.");
    const board=changed(s.board,m),seat=1-s.seat;
    const key=board.join(",")+(seat?"b":"");
    const history=[...(s.board[m.to]?[]:s.history),key];
    const last_move={from:m.from,to:m.to,promote:m.promote,captured:s.board[m.to]!==0};
    const state={board,seat,ply:s.ply+1,history,winners:[],over:false,last_move};
    const opponent=board.filter(p=>p&&owner(p)===seat);
    if(!opponent.some(royal)||!opponent.some(p=>!royal(p))||!moves(board,seat).length){
      state.winners=[s.seat];state.over=true;
    }else if(state.ply===150||history.filter(p=>p===key).length>=4)state.over=true;
    return state.over?finish(state,ctx):{state,turn:[ctx.players[seat].id]};
  },
  viewFor(s,id,ctx){
    return {board:s.board,seat:s.seat,winners:s.winners,over:s.over,
      ...(s.last_move ? {last_move:s.last_move} : {}),
      legal:!s.over&&ctx.players[s.seat].id===id?moves(s.board,s.seat):[]};
  },
  computerMove(s){
    const values=[0,1000,5,6,8,2,4,9,6,4,5,11,12,1000];
    const sign=s.seat===0?1:-1;
    const value=m=>{
      const board=changed(s.board,m);
      const kind=Math.abs(board[m.to]);
      return values[Math.abs(s.board[m.to])]+(m.promote?values[kind]-values[Math.abs(s.board[m.from])]:0)+
        .3*Math.sign(Math.floor(m.from/W)-Math.floor(m.to/W))*sign-
        .9*values[kind]*Number(board.some((p,i)=>p&&owner(p)!==s.seat&&reaches(board,i,m.to)));
    };
    return moves(s.board,s.seat).map(m=>[m,value(m)]).sort((a,b)=>b[1]-a[1])[0][0];
  },
  randomMove(s,id,ctx){
    const options=moves(s.board,s.seat);
    return options[Math.floor(ctx.random()*options.length)];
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
