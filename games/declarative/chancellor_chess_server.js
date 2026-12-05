const N=9, H=9;
const home=[4,2,3,5,6,7,2,3,4];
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
function changed(board,move,ep){
  const next=[...board],p=next[move.from];
  next[move.to]=move.promote?Math.sign(p)*move.promote:p;
  next[move.from]=0;
  if(Math.abs(p)===1&&move.to===ep&&!board[move.to])next[move.to+Math.sign(p)*N]=0;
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
        [5,4,3,2,7]:[0];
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
const game={
  newMatch(ctx){
    const state={board:[...home.map(p=>-p),...Array(N).fill(-1),...Array(N*(H-4)).fill(0),...Array(N).fill(1),...home],
      seat:0,rights:15,ep:-1,quiet:0,history:[],winners:[],over:false};
    state.history.push([state.board.join(","),0,15,-1].join("/"));
    return {state,turn:[ctx.players[0].id]};
  },
  applyMove(s,id,m,ctx){
    if(!m||Object.keys(m).length!==3||s.over||ctx.players[s.seat].id!==id||
      !legal(s.board,s.seat,s.rights,s.ep).some(move=>move.from===m.from&&move.to===m.to&&move.promote===m.promote))
      throw new InvalidMove("Choose a legal move on your turn.");
    const board=changed(s.board,m,s.ep),seat=1-s.seat,piece=Math.abs(s.board[m.from]);
    let rights=s.rights;
    if(piece===6)rights&=~(3<<(s.seat*2));
    for(const [i,square] of [(H-1)*N,H*N-1,0,N-1].entries()){
      if(m.from===square||m.to===square)rights&=~(1<<i);
    }
    const ep=piece===1&&Math.abs(m.from-m.to)===2*N?(m.from+m.to)/2:-1;
    const quiet=s.board[m.to]||Math.abs(s.board[m.from])===1?0:s.quiet+1;
    const replies=legal(board,seat,rights,ep);
    // An en passant square only distinguishes positions when the capture is legal.
    const repetitionEp=ep!==-1&&replies.some(move=>move.to===ep&&Math.abs(board[move.from])===1&&
      move.from%N!==ep%N)?ep:-1;
    const position=[board.join(","),seat,rights,repetitionEp].join("/");
    const history=[...(quiet?s.history:[]),position];
    const state={board,seat,rights,ep,quiet,history,winners:[],over:false,last:{from:m.from,to:m.to}};
    if(!replies.length){
      state.over=true;
      if(checked(board,seat))state.winners=[s.seat];
    }else if(quiet>=100||ctx.move_count>=159||history.filter(key=>key===position).length>=3||
      board.filter(p=>p&&Math.abs(p)!==6).length===0){
      state.over=true;
    }
    return state.over?finish(state,ctx):{state,turn:[ctx.players[seat].id]};
  },
  viewFor(s,id,ctx){
    return {board:s.board,seat:s.seat,winners:s.winners,check:checked(s.board,s.seat),over:s.over,
      ...(s.last?{last:s.last}:{}),
      legal:!s.over&&ctx.players[s.seat].id===id?legal(s.board,s.seat,s.rights,s.ep):[]};
  },
  computerMove(s){
    const values=[0,10,31,33,50,90,0,83,68];
    const points=m=>{
      const next=changed(s.board,m,s.ep);
      return values[Math.abs(s.board[m.to])]+values[m.promote]-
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

