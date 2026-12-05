function result(s,ctx,scores){
 const top=Math.max(...scores);
 s.winners=scores.flatMap((v,i)=>v===top?[i]:[]);
 const humans=ctx.players.filter(p=>p.kind==="human"&&p.active!==false);
 const paid=humans.filter(p=>s.winners.includes(ctx.players.indexOf(p)));
 const payees=paid.length?paid:humans;
 return {state:s,turn:null,payouts:Object.fromEntries(payees.map((p,i)=>[p.id,Math.floor(ctx.pot/payees.length)+Number(i<ctx.pot%payees.length)]))};
}
const turn=(s,ctx)=>({state:s,turn:[ctx.players[s.seat].id]});
function assertMove(s,id,m,ctx,options){
 if(!m||s.winners.length||ctx.players[s.seat].id!==id||Object.keys(m).length!==1||!options.some(x=>Object.keys(x).every(k=>x[k]===m[k])))throw new InvalidMove("Choose a legal move on your turn.");
}

const W=6;
const neighbors=i=>[...(i%W?[i-1]:[]),...(i%W<W-1?[i+1]:[]),...(i>=W?[i-W]:[]),...(i<W*(W-1)?[i+W]:[])];
function group(board,start){
 const cells=[start],color=board[start];
 for(const i of cells)for(const j of neighbors(i))if(board[j]===color&&!cells.includes(j))cells.push(j);
 return cells;
}
function palaces(s) {
 const seen = new Set();
 const groups = [];
 for (let cell = 0; cell < s.board.length; cell++) {
  const color = s.board[cell];
  if (!color || color === 5 || seen.has(cell)) continue;
  const cells = group(s.board, cell);
  cells.forEach(i => seen.add(i));
  const roof = cells.find(i => s.roof[i] >= 0);
  groups.push({cells, color, owner: roof === undefined ? -1 : s.roof[roof], roof});
 }
 return groups;
}

function choices(s, groups = palaces(s)) {
 const out = [];
 const open = Array(5).fill(null);
 const closed = new Set();
 const claimable = new Set();
 for (const palace of groups) {
  if (palace.owner >= 0) {
   palace.cells.forEach(i => closed.add(i));
   continue;
  }
  open[palace.color] ??= new Set(palace.cells);
  if (!s.claimed[s.seat][palace.color - 1]) palace.cells.forEach(i => claimable.add(i));
 }
 for (let i = 0; i < s.board.length; i++) {
  if (claimable.has(i)) out.push({place: i * 6});
  if (s.board[i]) continue;
  const near = neighbors(i);
  if (near.some(j => s.board[j] === 5)) out.push({place: i * 6 + 5});
  for (let color = 1; color <= 4; color++) {
   if (near.some(j => s.board[j] === color && closed.has(j))) continue;
   if (!open[color] || near.some(j => open[color].has(j))) out.push({place: i * 6 + color});
  }
 }
 return out;
}

function scoreboard(s, groups) {
 const owners = Array(s.board.length).fill(-1);
 const scores = s.claimed.map(() => 0);
 const largest = Array(5).fill(null);
 for (const palace of groups) {
  const {owner, cells, color, roof} = palace;
  if (owner < 0) continue;
  cells.forEach(cell => { owners[cell] = owner; });
  const stalls = new Set(cells.flatMap(neighbors).filter(cell => s.board[cell] === 5));
  scores[owner] += cells.length + stalls.size;
  const best = largest[color];
  if (!best || cells.length > best.cells.length ||
      (cells.length === best.cells.length && s.claimOrder.indexOf(roof) < s.claimOrder.indexOf(best.roof))) {
   largest[color] = palace;
  }
 }
 for (const best of largest) if (best) scores[best.owner] += 2;
 return {owners, scores};
}

const game={
 newMatch(ctx){
 const board=Array(36).fill(0);board[14]=5;
 return turn({seat:0,board,roof:Array(36).fill(-1),claimed:ctx.players.map(()=>[0,0,0,0]),placements:0,winners:[],claimOrder:[],lastMove:null},ctx);
 },
 applyMove(s,id,m,ctx){
 assertMove(s,id,m,ctx,choices(s));
 const state = {...s, board: [...s.board], roof: [...s.roof], claimed: s.claimed.map(a => [...a]),
  placements: s.placements + 1, lastMove: {place: m.place, seat: s.seat}};
 const square = Math.floor(m.place / 6), kind = m.place % 6;
 if (kind) {
  state.board[square] = kind;
 } else {
  state.roof[square] = s.seat;
  state.claimed[s.seat][s.board[square] - 1] = 1;
  state.claimOrder = [...s.claimOrder, square];
 }
 if (state.placements % 2 === 0) state.seat = (s.seat + 1) % s.claimed.length;
 const groups = palaces(state);
 if (state.placements >= 34 || !choices(state, groups).length) {
  return result(state, ctx, scoreboard(state, groups).scores);
 }
 return turn(state, ctx);
 },
 viewFor(s,id,ctx) {
 const groups = palaces(s);
 return {...s, ...scoreboard(s, groups),
  choices: ctx.players[s.seat].id === id && !s.winners.length ? choices(s, groups) : []};
 },
 computerMove(s){const o=choices(s);return o.find(m=>m.place%6===0&&group(s.board,m.place/6).length>=3)??o.find(m=>m.place%6>0&&m.place%6<5)??o[0];},
 randomMove(s,id,ctx){const o=choices(s);return o[Math.floor(ctx.random()*o.length)];}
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
