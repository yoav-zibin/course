const N=8,H=8;
const home=[4,2,3,5,6,3,2,4];
const white=[...Array(31).fill(0),9];
const kingFile=home.indexOf(6);
const castleDist=2;
const side=p=>p>0?0:1;
function attacks(board,from,to){
  const p=board[from], kind=Math.abs(p);
  const dx=to%N-from%N,dy=Math.floor(to/N)-Math.floor(from/N);
  const x=Math.abs(dx),y=Math.abs(dy);
  if(!x&&!y)return false;
  if(kind===1)return x===1&&dy===(p>0?-1:1);
  if(kind===2)return x*y===2;
  if(kind===9&&x*y===2)return true;
  if(kind===6)return x<=1&&y<=1;
  if((kind===3||kind===8)&&x!==y||(kind===4||kind===7)&&x&&y||(kind===5||kind===9)&&x&&y&&x!==y)return false;
  const step=Math.sign(dx)+N*Math.sign(dy);
  for(let i=from+step;i!==to;i+=step)if(board[i])return false;
  return true;
}
function checked(board,seat){
  const king=board.indexOf(seat===0?9:-6);
  if(king<0)return false;
  return board.some((p,i)=>p&&side(p)!==seat&&attacks(board,i,king));
}
function changed(board,move){
  const next=[...board],p=next[move.from];
  next[move.to]=p;
  next[move.from]=0;
  if(Math.abs(p)===6&&Math.abs(move.to-move.from)===castleDist){
    const direction=Math.sign(move.to-move.from);
    const rook=Math.floor(move.from/N)*N+(direction>0?N-1:0);
    next[move.to-direction]=next[rook];
    next[rook]=0;
  }
  return next;
}
function legal(board,seat,rights){
  const moves=[],direction=seat===0?-N:N;
  for(let from=0;from<N*H;from++){
    const p=board[from];
    if(!p||side(p)!==seat)continue;
    for(let to=0;to<N*H;to++){
      const dest=board[to];
      if(dest&&(side(dest)===seat||[6,9].includes(Math.abs(dest))))continue;
      const pawn=Math.abs(p)===1, file=from%N, row=Math.floor(from/N);
      let ok=pawn&&!dest?to===from+direction||
        seat===1&&row===1&&to===from+2*direction&&!board[from+direction]:attacks(board,from,to);
      if(!ok&&Math.abs(p)===6&&row===(seat===0?H-1:0)&&file===kingFile&&
        Math.abs(to-from)===castleDist&&!dest){
        const dx=Math.sign(to-from),rookFile=dx>0?N-1:0,rook=row*N+rookFile;
        const flag=1<<(seat*2+Number(dx>0));
        ok=Boolean(rights&flag)&&board[rook]===Math.sign(p)*4&&!checked(board,seat);
        for(let i=from+dx;ok&&i!==rook;i+=dx){
          if(board[i])ok=false;
          if(Math.abs(i-from)<castleDist){
            const step=[...board];step[from]=0;step[i]=p;
            if(checked(step,seat))ok=false;
          }
        }
      }
      if(!ok)continue;
      const move={from,to,promote:0};
      if(!checked(changed(board,move),seat))moves.push(move);
    }
  }
  return moves;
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
    const state={board:[...home.map(p=>-p),...Array(N).fill(-1),...Array(16).fill(0),...white],
      seat:0,rights:12,ep:-1,quiet:0,history:[],winners:[],over:false};
    state.history.push([state.board.join(","),0,12,-1].join("/"));
    return {state,turn:[ctx.players[0].id]};
  },
  applyMove(s,id,m,ctx){
    if(!m||Object.keys(m).length!==3||s.over||ctx.players[s.seat].id!==id||
      !legal(s.board,s.seat,s.rights).some(move=>move.from===m.from&&move.to===m.to&&move.promote===m.promote))
      throw new InvalidMove("Choose a legal move on your turn.");
    const board=changed(s.board,m),seat=1-s.seat,piece=Math.abs(s.board[m.from]);
    let rights=s.rights;
    if(piece===6)rights&=~(3<<(s.seat*2));
    for(const [i,square] of [(H-1)*N,H*N-1,0,N-1].entries()){
      if(m.from===square||m.to===square)rights&=~(1<<i);
    }
    // Only Black has pawns, so an en passant capture is never available.
    const ep=-1;
    const capture=Boolean(s.board[m.to]);
    const quiet=capture||piece===1?0:s.quiet+1;
    const position=[board.join(","),seat,rights,ep].join("/");
    const history=[...(quiet?s.history:[]),position];
    const state={board,seat,rights,ep,quiet,history,winners:[],over:false,
      last_move:{from:m.from,to:m.to,capture}};
    if(!legal(board,seat,rights).length){
      state.reason=checked(board,seat)?"checkmate":"stalemate";
      if(state.reason==="checkmate")state.winners=[s.seat];
    }else if(history.filter(key=>key===position).length>=3){
      state.reason="repetition";
    }else if(quiet>=100){
      state.reason="quiet_limit";
    }else if(ctx.move_count>=159){
      state.reason="move_limit";
    }
    state.over=Boolean(state.reason);
    return state.over?finish(state,ctx):{state,turn:[ctx.players[seat].id]};
  },
  viewFor(s,id,ctx){
    return {board:s.board,seat:s.seat,winners:s.winners,check:checked(s.board,s.seat),
      ...(s.last_move?{last_move:s.last_move}:{}),...(s.reason?{reason:s.reason}:{}),
      legal:!s.over&&ctx.players[s.seat].id===id?legal(s.board,s.seat,s.rights):[]};
  },
  computerMove(s){
    const values=[0,10,31,33,50,90,1000,83,68,1000];
    const points=m=>{
      const next=changed(s.board,m);
      return values[Math.abs(s.board[m.to])]+values[m.promote]-
        (next.some((piece,index)=>piece&&side(piece)!==s.seat&&attacks(next,index,m.to))?values[Math.abs(next[m.to])]:0)+
        Number(checked(next,1-s.seat))*2;
    };
    return legal(s.board,s.seat,s.rights).map(m=>[m,points(m)]).sort((a,b)=>b[1]-a[1])[0][0];
  },
  randomMove(s,id,ctx){
    const moves=legal(s.board,s.seat,s.rights);
    return moves[Math.floor(ctx.random()*moves.length)];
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

