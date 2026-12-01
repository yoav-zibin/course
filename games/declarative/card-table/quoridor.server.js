const game={
newMatch(ctx){const state={last_move:null,pawns:[{r:8,c:4},{r:0,c:4}],walls:[],wallsLeft:[10,10],winner:null,turnIdx:0};return{state,turn:[ctx.players[0].id]};},
idxOf(state,playerId,ctx){for(let i=0;i<ctx.players.length;i++)if(ctx.players[i].id===playerId)return i;return -1;},
blocked(walls,r1,c1,r2,c2){for(const w of walls){if(r2===r1-1&&c2===c1){if(w.o==='H'&&w.r===r2&&(w.c===c1||w.c===c1-1))return true;}else if(r2===r1+1&&c2===c1){if(w.o==='H'&&w.r===r1&&(w.c===c1||w.c===c1-1))return true;}else if(c2===c1-1&&r2===r1){if(w.o==='V'&&w.c===c2&&(w.r===r1||w.r===r1-1))return true;}else if(c2===c1+1&&r2===r1){if(w.o==='V'&&w.c===c1&&(w.r===r1||w.r===r1-1))return true;}}return false;},
legalMoves(state,pi){const p=state.pawns[pi],o=state.pawns[1-pi],res=[];const dirs=[[-1,0],[1,0],[0,-1],[0,1]];for(const dd of dirs){const dr=dd[0],dc=dd[1];let nr=p.r+dr,nc=p.c+dc;if(nr<0||nr>8||nc<0||nc>8)continue;if(this.blocked(state.walls,p.r,p.c,nr,nc))continue;if(nr===o.r&&nc===o.c){let jr=o.r+dr,jc=o.c+dc;if(jr>=0&&jr<=8&&jc>=0&&jc<=8&&!this.blocked(state.walls,o.r,o.c,jr,jc)){res.push([jr,jc]);}else{const perps=dr!==0?[[0,-1],[0,1]]:[[-1,0],[1,0]];for(const pp of perps){let sr=o.r+pp[0],sc=o.c+pp[1];if(sr<0||sr>8||sc<0||sc>8)continue;if(this.blocked(state.walls,o.r,o.c,sr,sc))continue;res.push([sr,sc]);}}}else res.push([nr,nc]);}return res;},
bfsDist(walls,sr,sc,goal){const vis=[];for(let i=0;i<9;i++)vis.push([false,false,false,false,false,false,false,false,false]);const q=[[sr,sc,0]];vis[sr][sc]=true;let h=0;while(h<q.length){const cur=q[h++];const r=cur[0],c=cur[1],d=cur[2];if(r===goal)return d;const dirs=[[-1,0],[1,0],[0,-1],[0,1]];for(const dd of dirs){let nr=r+dd[0],nc=c+dd[1];if(nr<0||nr>8||nc<0||nc>8)continue;if(vis[nr][nc])continue;if(this.blocked(walls,r,c,nr,nc))continue;vis[nr][nc]=true;q.push([nr,nc,d+1]);}}return Infinity;},
// Index a square as r * 9 + c and each edge by its right or lower square.
wallEdges(walls) {
  const horizontal = new Uint8Array(81);
  const vertical = new Uint8Array(81);
  for (const wall of walls) {
    const edge = wall.r * 9 + wall.c;
    if (wall.o === 'H') horizontal[edge + 9] = horizontal[edge + 10] = 1;
    else vertical[edge + 1] = vertical[edge + 10] = 1;
  }
  return {horizontal, vertical};
},
hasRoute(edges, pawn, goalRow) {
  const {horizontal, vertical} = edges;
  const visited = new Uint8Array(81);
  const queue = new Uint8Array(81);
  const start = pawn.r * 9 + pawn.c;
  let tail = 1;
  queue[0] = start;
  visited[start] = 1;
  const goalStart = goalRow * 9;
  for (let head = 0; head < tail; head++) {
    const square = queue[head];
    if (square >= goalStart && square < goalStart + 9) return true;
    if (square >= 9 && !horizontal[square] && !visited[square - 9]) {
      visited[square - 9] = 1;
      queue[tail++] = square - 9;
    }
    if (square < 72 && !horizontal[square + 9] && !visited[square + 9]) {
      visited[square + 9] = 1;
      queue[tail++] = square + 9;
    }
    if (square % 9 !== 0 && !vertical[square] && !visited[square - 1]) {
      visited[square - 1] = 1;
      queue[tail++] = square - 1;
    }
    if (square % 9 !== 8 && !vertical[square + 1] && !visited[square + 1]) {
      visited[square + 1] = 1;
      queue[tail++] = square + 1;
    }
  }
  return false;
},
wallFits(state, wr, wc, o, edges) {
  if (wr < 0 || wr > 7 || wc < 0 || wc > 7) return false;
  if (state.walls.some(wall => wall.r === wr && wall.c === wc)) return false;

  // Test the candidate in place, then restore the board for the next candidate.
  const board = edges || this.wallEdges(state.walls);
  const horizontal = o === 'H';
  const blocked = horizontal ? board.horizontal : board.vertical;
  const first = wr * 9 + wc + (horizontal ? 9 : 1);
  const second = first + (horizontal ? 1 : 9);
  if (blocked[first] || blocked[second]) return false;
  blocked[first] = blocked[second] = 1;
  try {
    return this.hasRoute(board, state.pawns[0], 0) &&
      this.hasRoute(board, state.pawns[1], 8);
  } finally {
    blocked[first] = blocked[second] = 0;
  }
},
payoutsFor(winnerIdx,ctx){const pot=ctx.pot||0;const humans=ctx.players.filter(p=>p.kind==='human');const out={};if(humans.length===0)return out;if(pot<=0){for(const h of humans)out[h.id]=0;return out;}const wPlayer=ctx.players[winnerIdx];if(wPlayer&&wPlayer.kind==='human'){for(const h of humans)out[h.id]=0;out[wPlayer.id]=pot;}else{const each=Math.floor(pot/humans.length);let rem=pot-each*humans.length;for(const h of humans)out[h.id]=each;for(const h of humans){if(rem<=0)break;out[h.id]++;rem--;}}return out;},
turnFor(state,ctx){if(state.winner!=null)return null;const p=ctx.players[state.turnIdx];return p?[p.id]:null;},
applyMove(state,playerId,move,ctx){if(state.winner!=null)throw new InvalidMove('game over');const pi=this.idxOf(state,playerId,ctx);if(pi<0)throw new InvalidMove('not seated');if(pi!==state.turnIdx)throw new InvalidMove('not your turn');if(!move||typeof move!=='object')throw new InvalidMove('bad move');
if(move.type==='pawn'){const nr=move.r,nc=move.c;if(!Number.isInteger(nr)||!Number.isInteger(nc))throw new InvalidMove('bad square');const lm=this.legalMoves(state,pi);let ok=false;for(const m of lm)if(m[0]===nr&&m[1]===nc){ok=true;break;}if(!ok)throw new InvalidMove('illegal pawn move');state.last_move={type:'pawn',player:pi,from:{...state.pawns[pi]},to:{r:nr,c:nc}};state.pawns[pi]={r:nr,c:nc};const win=(pi===0&&nr===0)||(pi===1&&nr===8);if(win){state.winner=pi;return{state,turn:null,payouts:this.payoutsFor(pi,ctx)};}state.turnIdx=1-pi;return{state,turn:this.turnFor(state,ctx)};}
if(move.type==='wall'){const wr=move.r,wc=move.c,o=move.o;if((o!=='H'&&o!=='V')||!Number.isInteger(wr)||!Number.isInteger(wc))throw new InvalidMove('bad wall');if((state.wallsLeft[pi]||0)<=0)throw new InvalidMove('no walls left');if(!this.wallFits(state,wr,wc,o))throw new InvalidMove('illegal wall');state.last_move={type:'wall',player:pi,r:wr,c:wc,o,slot:state.wallsLeft[pi]-1};state.walls.push({r:wr,c:wc,o:o});state.wallsLeft[pi]--;state.turnIdx=1-pi;return{state,turn:this.turnFor(state,ctx)};}
throw new InvalidMove('unknown move');},
computerMove(state,playerId,ctx){const pi=this.idxOf(state,playerId,ctx);const seat=pi<0?state.turnIdx:pi;const goal=seat===0?0:8,opp=1-seat,oppGoal=opp===0?0:8;const lm=this.legalMoves(state,seat);for(const m of lm)if(m[0]===goal)return{type:'pawn',r:m[0],c:m[1]};
let bestD=Infinity,best=[];for(const m of lm){const d=this.bfsDist(state.walls,m[0],m[1],goal);if(d<bestD){bestD=d;best=[m];}else if(d===bestD)best.push(m);}
const wl=state.wallsLeft[seat];const sp=state.pawns[seat],op=state.pawns[opp];const sd0=this.bfsDist(state.walls,sp.r,sp.c,goal),od0=this.bfsDist(state.walls,op.r,op.c,oppGoal);
if(wl>0&&(od0<sd0||ctx.random()<0.3)){let bw=null,bs=0;for(let t=0;t<30;t++){const wr=Math.floor(ctx.random()*8),wc=Math.floor(ctx.random()*8),o=ctx.random()<0.5?'H':'V';if(!this.wallFits(state,wr,wc,o))continue;const sw=state.walls.concat([{r:wr,c:wc,o:o}]);const sd=this.bfsDist(sw,sp.r,sp.c,goal),od=this.bfsDist(sw,op.r,op.c,oppGoal);if(sd===Infinity||od===Infinity)continue;const s=(od-od0)-(sd-sd0)*0.8;if(s>bs){bs=s;bw={r:wr,c:wc,o:o};}}
if(bw&&bs>=2&&ctx.random()<0.85)return{type:'wall',r:bw.r,c:bw.c,o:bw.o};}
const pick=best[Math.floor(ctx.random()*best.length)];return{type:'pawn',r:pick[0],c:pick[1]};},
randomMove(state,playerId,ctx){const pi=this.idxOf(state,playerId,ctx);const seat=pi<0?state.turnIdx:pi;const lm=this.legalMoves(state,seat);const pick=lm[Math.floor(ctx.random()*lm.length)];return{type:'pawn',r:pick[0],c:pick[1]};},
viewFor(state,playerId,ctx){let pi=-1;if(playerId!=null)pi=this.idxOf(state,playerId,ctx);const tIdx=state.turnIdx;return{last_move:state.last_move||null,pawns:state.pawns.map(p=>({r:p.r,c:p.c})),walls:state.walls.map(w=>({r:w.r,c:w.c,o:w.o})),wallsLeft:state.wallsLeft.slice(),winner:state.winner,turnIdx:state.turnIdx,legalMoves:(state.winner==null)?this.legalMoves(state,(pi>=0&&pi===tIdx)?pi:tIdx):[]};},
playerLeft(state,playerId,ctx){const pi=this.idxOf(state,playerId,ctx);if(pi<0)return{state,turn:this.turnFor(state,ctx)};if(state.winner!=null){let payout=0;try{payout=Math.floor((ctx.pot||0)*ctx.estimateWinChance(state,playerId));}catch(e){payout=0;}return{state,turn:null,payout:payout};}
let payout=0;try{payout=Math.floor((ctx.pot||0)*ctx.estimateWinChance(state,playerId));}catch(e){payout=0;}return{state,turn:this.turnFor(state,ctx),payout:payout};}
};
;(() => {
  const original = game.viewFor;
  game.viewFor = function(state, playerId, ctx) {
    const view = original.call(this,state,playerId,ctx);
    const seat = playerId == null ? -1 : this.idxOf(state,playerId,ctx);
    view.legalWalls = [];
    if (seat >= 0 && seat === state.turnIdx && state.winner == null && (state.wallsLeft[seat] || 0) > 0) {
      const edges = this.wallEdges(state.walls);
      for (let r=0;r<8;r++) for (let c=0;c<8;c++) for (const o of ['H','V'])
        if (this.wallFits(state,r,c,o,edges)) view.legalWalls.push({r,c,o});
    }
    return view;
  };
})();
// declarative-quoridor-settlement
;(() => {
  const legacy = game.playerLeft;
  game.playerLeft = function(state, playerId, ctx) {
    let recorded = state._declarative_leave_payouts;
    if (!recorded && state.winner != null) recorded = this.payoutsFor(state.winner,ctx);
    if (!recorded) {
      const result = legacy.call(this,state,playerId,ctx);
      const humans = ctx.players.filter(p=>p.kind==='human' && p.active!==false);
      const others = humans.filter(p=>p.id!==playerId);
      const amount = others.length ? Math.max(0,Math.min(ctx.pot,result.payout||0)) : ctx.pot;
      recorded = {[playerId]:amount};
      const share = others.length ? Math.floor((ctx.pot-amount)/others.length) : 0;
      const extra = ctx.pot-amount-share*others.length;
      others.forEach((p,i)=>{recorded[p.id]=share+(i<extra?1:0);});
      state = {...result.state,winner:this.idxOf(state,playerId,ctx)===0?1:0,_declarative_leave_payouts:recorded};
    }
    // A later leave preserves the terminal snapshot and never reprices it.
    const active = ctx.players.filter(p=>p.kind==='human' && p.active!==false);
    const payouts = Object.fromEntries(active.map(p=>[p.id,recorded[p.id]||0]));
    const remaining = ctx.pot-Object.values(payouts).reduce((sum,value)=>sum+value,0);
    if (active.length) {
      const share = Math.floor(remaining/active.length),extra = remaining-share*active.length;
      active.forEach((p,i)=>{payouts[p.id]+=share+(i<extra?1:0);});
    }
    return {state:{...state,last_move:null},turn:null,payouts};
  };
})();
