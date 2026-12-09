const N=8,H=8;
const home=[4,2,3,5,6,3,2,4];
const kingFile=home.indexOf(6);
const castleDist=2;
const side=p=>p>0?0:1;
const corners=[56,63,0,7];
function attacks(board,from,to){
  const p=board[from], kind=Math.abs(p);
  const dx=to%N-from%N,dy=Math.floor(to/N)-Math.floor(from/N);
  const x=Math.abs(dx),y=Math.abs(dy);
  if(!x&&!y)return false;
  if(kind===1)return x===1&&dy===(p>0?-1:1);
  if(kind===2)return x*y===2;
  if(kind>=7&&x*y===2)return true;
  if(kind===6)return x<=1&&y<=1;
  if((kind===3||kind===8)&&x!==y||(kind===4||kind===7)&&x&&y||kind===5&&x&&y&&x!==y)return false;
  const step=Math.sign(dx)+N*Math.sign(dy);
  for(let i=from+step;i!==to;i+=step)if(board[i])return false;
  return true;
}
function checked(board,seat){
  const king=board.indexOf(seat===0?6:-6);
  return board.some((p,i)=>p&&side(p)!==seat&&attacks(board,i,king));
}
function rebirth(piece,square){
  const kind=Math.abs(piece), file=square%N;
  if(kind===1)return (piece>0?6:1)*N+file;
  const row=piece>0?7:0;
  const color=(file+Math.floor(square/N))%2;
  return home.findIndex((k,i)=>k===kind&&(kind===5||(i+row)%2===color))+row*N;
}
function captureSquare(board,move,ep){
  const p=board[move.from];
  return Math.abs(p)===1&&move.to===ep&&!board[move.to]?move.to+Math.sign(p)*N:move.to;
}
function rebirthDestination(board,move,capture){
  const victim=board[capture];
  if(!victim)return null;
  const homeSquare=rebirth(victim,capture);
  return homeSquare!==move.to&&(!board[homeSquare]||homeSquare===move.from)?homeSquare:null;
}
function changed(board,move,ep){
  const next=[...board],p=next[move.from];
  next[move.to]=move.promote?Math.sign(p)*move.promote:p;
  next[move.from]=0;
  const capture=captureSquare(board,move,ep);
  if(capture!==move.to)next[capture]=0;
  const reborn=rebirthDestination(board,move,capture);
  if(reborn!==null)next[reborn]=board[capture];
  if(Math.abs(p)===6&&Math.abs(move.to-move.from)===castleDist){
    const direction=Math.sign(move.to-move.from);
    const rook=Math.floor(move.from/N)*N+(direction>0?N-1:0);
    next[move.to-direction]=next[rook];
    next[rook]=0;
  }
  return next;
}
function legal(board,seat,rights,ep){
  const moves=[],direction=seat===0?-N:N;
  for(let from=0;from<N*H;from++){
    const p=board[from];
    if(!p||side(p)!==seat)continue;
    for(let to=0;to<N*H;to++){
      const dest=board[to];
      if(dest&&(side(dest)===seat||Math.abs(dest)===6))continue;
      const pawn=Math.abs(p)===1, file=from%N, row=Math.floor(from/N);
      let ok=pawn&&!dest&&to!==ep?to===from+direction||
        row===(seat===0?H-2:1)&&to===from+2*direction&&!board[from+direction]:attacks(board,from,to);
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
      const promotions=pawn&&Math.floor(to/N)===(seat===0?0:H-1)?
        [5,4,3,2]:[0];
      for(const promote of promotions){
        const move={from,to,promote};
        if(!checked(changed(board,move,ep),seat))moves.push(move);
      }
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
function positionKey(board,seat,rights,ep,kingMoved,moves){
  // The en passant target distinguishes positions only if the capture is legal.
  const legalEp=ep>=0&&moves.some(move=>move.to===ep&&Math.abs(board[move.from])===1&&
    move.from%N!==ep%N)?ep:-1;
  const pieces=board.map(piece=>".PNBRQK"[piece]||"pnbrqk"[-piece-1]).join("");
  return [pieces,seat,rights,legalEp,kingMoved].join("/");
}
const game={
  newMatch(ctx){
    const state={board:[...home.map(p=>-p),...Array(N).fill(-1),...Array(N*(H-4)).fill(0),...Array(N).fill(1),...home],
      seat:0,rights:15,ep:-1,king_moved:0,quiet:0,history:[],winners:[],over:false,
      last_move:null,end_reason:null};
    state.history.push(positionKey(state.board,0,15,-1,0,[]));
    return {state,turn:[ctx.players[0].id]};
  },
  applyMove(s,id,m,ctx){
    if(!m||Object.keys(m).length!==3||s.over||ctx.players[s.seat].id!==id||
      !legal(s.board,s.seat,s.rights,s.ep).some(move=>move.from===m.from&&move.to===m.to&&move.promote===m.promote))
      throw new InvalidMove("Choose a legal move on your turn.");
    const board=changed(s.board,m,s.ep),seat=1-s.seat,piece=Math.abs(s.board[m.from]);
    const capture=captureSquare(s.board,m,s.ep);
    const victim=s.board[capture];
    const reborn=rebirthDestination(s.board,m,capture);
    let rights=s.rights,kingMoved=s.king_moved;
    if(piece===6){
      rights&=~(3<<(s.seat*2));
      kingMoved|=1<<s.seat;
    }
    for(const [i,square] of corners.entries()){
      const owner=i<2?0:1;
      const rook=owner===0?4:-4;
      if(s.board[square]===rook&&(square===m.from||square===capture))rights&=~(1<<i);
      if(victim===rook&&reborn===square&&!(kingMoved&(1<<owner)))rights|=1<<i;
    }
    const ep=piece===1&&Math.abs(m.from-m.to)===2*N?(m.from+m.to)/2:-1;
    const quiet=victim||piece===1?0:s.quiet+1;
    const nextMoves=legal(board,seat,rights,ep);
    const position=positionKey(board,seat,rights,ep,kingMoved,nextMoves);
    // Rebirth can restore a position even after a pawn move or a capture.
    const history=[...s.history,position];
    const last_move={...m,capture:victim?capture:null,victim,reborn};
    const state={board,seat,rights,ep,king_moved:kingMoved,quiet,history,last_move,
      winners:[],over:false,end_reason:null};
    if(!nextMoves.length){
      const mate=checked(board,seat);
      state.end_reason=mate?"checkmate":"stalemate";
      if(mate)state.winners=[s.seat];
    }else if(history.filter(key=>key===position).length>=3){
      state.end_reason="repetition";
    }else if(quiet>=100){
      state.end_reason="quiet_limit";
    }else if(ctx.move_count>=159){
      state.end_reason="turn_limit";
    }else if(!board.some(p=>p&&Math.abs(p)!==6)){
      state.end_reason="bare_kings";
    }
    state.over=state.end_reason!==null;
    return state.over?finish(state,ctx):{state,turn:[ctx.players[seat].id]};
  },
  viewFor(s,id,ctx){
    return {board:s.board,seat:s.seat,winners:s.winners,check:checked(s.board,s.seat),
      last_move:s.last_move,end_reason:s.end_reason,
      legal:!s.over&&ctx.players[s.seat].id===id?legal(s.board,s.seat,s.rights,s.ep):[]};
  },
  computerMove(s){
    const values=[0,10,31,33,50,90,0,83,68];
    const points=m=>{
      const next=changed(s.board,m,s.ep);
      const capture=captureSquare(s.board,m,s.ep);
      const captureValue=rebirthDestination(s.board,m,capture)===null?values[Math.abs(s.board[capture])]:0;
      return captureValue+values[m.promote]-
        (next.some((piece,index)=>piece&&side(piece)!==s.seat&&attacks(next,index,m.to))?values[Math.abs(next[m.to])]:0)+
        Number(checked(next,1-s.seat))*2;
    };
    return legal(s.board,s.seat,s.rights,s.ep).map(m=>[m,points(m)]).sort((a,b)=>b[1]-a[1])[0][0];
  },
  randomMove(s,id,ctx){
    const moves=legal(s.board,s.seat,s.rights,s.ep);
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
