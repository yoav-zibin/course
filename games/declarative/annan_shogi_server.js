const W=9,H=9,S=W*H;
const back=[6,9,2,3,1,3,2,9,6];
const promotions={2:14,5:8,6:15,9:16,4:11,7:12};
const demotions=Object.fromEntries(Object.entries(promotions).map(([base,promoted])=>[promoted,Number(base)]));
const owner=p=>p>0?0:1;
// One character per signed piece is an exact encoding of all 81 squares.
const positionKey=(board,hands,seat)=>
  seat+String.fromCharCode(...board.map(p=>65+p))+"/"+hands.map(h=>[...h].sort().join("")).join("/");
function reaches(board,from,to){
  const p=board[from],forward=-Math.sign(p),behind=board[from-forward*W];
  const k=Math.abs(behind*p>0?behind:p);
  const dx=to%W-from%W,dy=Math.floor(to/W)-Math.floor(from/W);
  const x=Math.abs(dx),y=Math.abs(dy);
  if(!x&&!y)return false;
  if(k===1)return x<=1&&y<=1;
  if(k===2)return x<=1&&y===1&&(dy===forward||x===1);
  if(k===3||k===8||k>=14)return x<=1&&y<=1&&(dy===forward||!x||!y);
  if(k===5)return !x&&dy===forward;
  if(k===9)return x===1&&dy===2*forward;
  if(k===11&&x+y===1||k===12&&x===1&&y===1)return true;
  if(k===6&&(x||dy*forward<=0)||(k===4||k===11)&&x!==y||(k===7||k===12)&&x&&y)return false;
  const step=Math.sign(dx)+W*Math.sign(dy);
  for(let i=from+step;i!==to;i+=step)if(board[i])return false;
  return true;
}
function changed(board,m){
  const next=[...board],p=next[m.from];
  if(m.from<0){next[m.to]=m.drop;return next;}
  next[m.from]=0;
  next[m.to]=m.promote?Math.sign(p)*promotions[Math.abs(p)]:p;
  return next;
}
function checked(board,seat){
  const king=board.indexOf(seat===0?1:-1);
  return board.some((p,i)=>p&&owner(p)!==seat&&reaches(board,i,king));
}
function* legalMoves(board,seat,hand,otherHand,requested){
  const enemy=1-seat;
  const last=seat===0?0:H-1;
  const zone=row=>Math.abs(row-last)<3;
  const firstFrom=requested?.from??0, endFrom=requested?requested.from+1:S;
  const firstTo=requested?.to??0, endTo=requested?requested.to+1:S;
  for(let from=Math.max(0,firstFrom);from<endFrom;from++){
    const p=board[from],k=Math.abs(p);
    if(!p||owner(p)!==seat)continue;
    const row=Math.floor(from/W);
    for(let to=firstTo;to<endTo;to++){
      const dst=board[to];
      if(dst&&(owner(dst)!==enemy||Math.abs(dst)===1)||!reaches(board,from,to))continue;
      const dest=Math.floor(to/W);
      const possible=promotions[k]&&(zone(row)||zone(dest));
      const m={from,to,promote:false,drop:0};
      // Promotion changes the mover's type, but neither occupancy nor any
      // enemy piece's movement, so both forms have the same king safety.
      if(checked(changed(board,m),seat))continue;
      if(!requested?.promote)yield m;
      if(possible&&requested?.promote!==false)yield {...m,promote:true};
    }
  }
  if(requested&&requested.from!==-1)return;
  const sign=seat===0?1:-1;
  const kinds=requested?hand.filter(k=>requested.drop===k*sign):hand;
  for(const k of new Set(kinds))for(let to=firstTo;to<endTo;to++){
    if(board[to])continue;
    const file=to%W;
    if(k===5&&board.some((p,i)=>p===5*sign&&i%W===file))continue;
    const m={from:-1,to,promote:false,drop:k*sign}, next=changed(board,m);
    if(checked(next,seat))continue;
    // A checking pawn drop may be answered by a legal drop. Each nested
    // pawn-mate check consumes one reserve pawn, so this search terminates.
    if(k===5&&checked(next,enemy)){
      const remaining=[...hand];
      remaining.splice(remaining.indexOf(k),1);
      if(legalMoves(next,enemy,otherHand,remaining).next().done)continue;
    }
    yield m;
  }
}
const moves=(...args)=>[...legalMoves(...args)];
function finish(state,ctx){
  const humans=ctx.players.filter(p=>p.kind==="human"&&p.active!==false);
  const winners=humans.filter(p=>state.winners.includes(ctx.players.indexOf(p)));
  const paid=winners.length?winners:humans;
  return {state,turn:null,payouts:Object.fromEntries(paid.map((p,i)=>[p.id,
    Math.floor(ctx.pot/paid.length)+Number(i<ctx.pot%paid.length)]))};
}
const game={
  newMatch(ctx){
    const second=[0,4,0,0,0,0,0,7,0];
    const pawns=[5,0,5,5,5,5,5,0,5];
    const advanced=[0,5,0,0,0,0,0,5,0];
    const bottom=[...advanced,...pawns,...second,...back];
    const board=[...bottom.slice().reverse().map(n=>n===0?0:-n),...Array(W).fill(0),...bottom];
    const hands=[[],[]];
    const state={board,hands,seat:0,ply:0,history:[positionKey(board,hands,0)],winners:[],over:false};
    return {state,turn:[ctx.players[0].id]};
  },
  applyMove(s,id,m,ctx){
    if(!m||Object.keys(m).length!==4||s.over||ctx.players[s.seat].id!==id||
      !Number.isInteger(m.from)||m.from<-1||m.from>=S||
      !Number.isInteger(m.to)||m.to<0||m.to>=S||
      typeof m.promote!=="boolean"||(m.from===-1?m.promote:m.drop!==0)||
      legalMoves(s.board,s.seat,s.hands[s.seat],s.hands[1-s.seat],m).next().done)
      throw new InvalidMove("Choose a legal move on your turn.");
    const board=changed(s.board,m),seat=1-s.seat;
    const hands=s.hands.map(h=>[...h]);
    if(m.from<0)hands[s.seat].splice(hands[s.seat].indexOf(Math.abs(m.drop)),1);
    else if(s.board[m.to]){
      const k=Math.abs(s.board[m.to]);
      hands[s.seat].push(demotions[k]??k);
    }
    const key=positionKey(board,hands,seat);
    const history=[...s.history,key];
    const last_move={...m,captured:s.board[m.to]};
    const state={board,hands,seat,ply:s.ply+1,history,winners:[],over:false,last_move};
    if(legalMoves(board,seat,hands[seat],hands[1-seat]).next().done){
      state.winners=[s.seat];
      state.end_reason=checked(board,seat)?"checkmate":"no_moves";
    }else if(history.filter(p=>p===key).length>=4)state.end_reason="repetition";
    else if(state.ply===150)state.end_reason="move_limit";
    state.over=Boolean(state.end_reason);
    return state.over?finish(state,ctx):{state,turn:[ctx.players[seat].id]};
  },
  viewFor(s,id,ctx){
    return {board:s.board,seat:s.seat,hands:s.hands,winners:s.winners,over:s.over,
      in_check:checked(s.board,s.seat),last_move:s.last_move,end_reason:s.end_reason,
      legal:!s.over&&ctx.players[s.seat].id===id?moves(s.board,s.seat,s.hands[s.seat],s.hands[1-s.seat]):[]};
  },
  computerMove(s){
    const values=[0,1000,5,6,8,2,4,9,6,4,5,11,12,1000,6,6,6];
    const sign=s.seat===0?1:-1;
    const value=m=>{
      const board=changed(s.board,m);
      const kind=Math.abs(board[m.to]);
      return values[Math.abs(s.board[m.to])]+(m.promote?values[kind]-values[Math.abs(s.board[m.from])]:0)+
        .3*Math.sign(Math.floor((m.from<0?m.to:m.from)/W)-Math.floor(m.to/W))*sign-
        .9*values[kind]*Number(board.some((p,i)=>p&&owner(p)!==s.seat&&reaches(board,i,m.to)));
    };
    return moves(s.board,s.seat,s.hands[s.seat],s.hands[1-s.seat]).map(m=>[m,value(m)]).sort((a,b)=>b[1]-a[1])[0][0];
  },
  randomMove(s,id,ctx){
    const options=moves(s.board,s.seat,s.hands[s.seat],s.hands[1-s.seat]);
    const checks=options.filter(m=>checked(changed(s.board,m),1-s.seat));
    const captures=options.filter(m=>s.board[m.to]);
    const choices=checks.length?checks:captures.length?captures:options;
    return choices[Math.floor(ctx.random()*choices.length)];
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
