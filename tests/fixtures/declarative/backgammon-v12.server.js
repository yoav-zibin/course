function bgOwner(){var o=new Array(24).fill(-1);o[23]=0;o[12]=0;o[7]=0;o[5]=0;o[0]=1;o[11]=1;o[16]=1;o[18]=1;return o;}
function bgCnt(){var c=new Array(24).fill(0);c[23]=2;c[12]=5;c[7]=3;c[5]=5;c[0]=2;c[11]=5;c[16]=3;c[18]=5;return c;}
function bgAllHome(s,p){if(s.bar[p]>0)return false;for(var i=0;i<24;i++){if(s.owner[i]===p&&s.cnt[i]>0){if(p===0){if(i>5)return false;}else{if(i<18)return false;}}}return true;}
function bgCanBear(s,p,from,die){var d=p===0?from+1:24-from;if(die===d)return true;if(die>d){if(p===0){for(var j=from+1;j<=5;j++)if(s.owner[j]===p&&s.cnt[j]>0)return false;return true;}else{for(var k=18;k<from;k++)if(s.owner[k]===p&&s.cnt[k]>0)return false;return true;}}return false;}
function bgLegalForDie(s,p,die){var res=[];var opp=1-p;var i,to,dir;
if(s.bar[p]>0){to=p===0?24-die:die-1;if(!(s.owner[to]===opp&&s.cnt[to]>=2))res.push({from:'bar',to:to});return res;}
dir=p===0?-1:1;
for(i=0;i<24;i++){if(s.owner[i]!==p||s.cnt[i]<=0)continue;to=i+dir*die;
if(to<0||to>=24){if(bgAllHome(s,p)&&bgCanBear(s,p,i,die))res.push({from:i,to:'off'});}
else{if(s.owner[to]===opp&&s.cnt[to]>=2)continue;res.push({from:i,to:to});}}
return res;}
// Search the remaining dice, keeping only first moves that use the maximum count.
// Stop a branch as soon as every remaining die can be used; doubles are deduplicated.
function bgChoices(s,p,memo){
var key=s.owner.join(',')+'|'+s.cnt.join(',')+'|'+s.bar.join(',')+'|'+s.off.join(',')+'|'+s.moves.join(',');
if(memo[key])return memo[key];
var out=[],best=0,seen={};
for(var k=0;k<s.moves.length;k++){
var die=s.moves[k];if(seen[die])continue;seen[die]=true;
var lm=bgLegalForDie(s,p,die);
for(var j=0;j<lm.length;j++){
var next=bgCopy(s);bgDoBoard(next,p,lm[j].from,lm[j].to);next.moves.splice(k,1);
var count=1+bgMaxCount(next,p,memo);
if(count>best){best=count;out=[];}
if(count===best)out.push({from:lm[j].from,to:lm[j].to,die:die,idx:k});
}}
if(best===1&&s.moves.length===2&&s.moves[0]!==s.moves[1]){
var high=Math.max(s.moves[0],s.moves[1]);var higher=out.filter(function(m){return m.die===high;});if(higher.length)out=higher;
}
return memo[key]={count:best,moves:out};
}
function bgMaxCount(s,p,memo){
if(!s.moves.length)return 0;
// A short-circuit depth search avoids enumerating all full double sequences.
var seen={};for(var k=0;k<s.moves.length;k++){
var die=s.moves[k];if(seen[die])continue;seen[die]=true;
var lm=bgLegalForDie(s,p,die);for(var j=0;j<lm.length;j++){
var next=bgCopy(s);bgDoBoard(next,p,lm[j].from,lm[j].to);next.moves.splice(k,1);
if(1+bgMaxCount(next,p,memo)===s.moves.length)return s.moves.length;
}}
return bgChoices(s,p,memo).count;
}
function bgAllMoves(s,p){return bgChoices(s,p,{}).moves;}
function bgHasAny(s,p){return bgAllMoves(s,p).length>0;}
function bgDoBoard(s,p,from,to){var opp=1-p;
if(from==='bar')s.bar[p]--;
else{s.cnt[from]--;if(s.cnt[from]===0)s.owner[from]=-1;}
if(to==='off')s.off[p]++;
else{if(s.owner[to]===opp&&s.cnt[to]===1){s.owner[to]=p;s.cnt[to]=1;s.bar[opp]++;}
else if(s.owner[to]===-1||s.cnt[to]===0){s.owner[to]=p;s.cnt[to]=1;}
else s.cnt[to]++;}}
function bgPayouts(ctx,w){var humans=[];for(var i=0;i<ctx.players.length;i++)if(ctx.players[i].kind==='human')humans.push(ctx.players[i]);
var out={};var pot=ctx.pot||0;var h;
if(humans.length===0)return out;
if(pot<=0){for(h=0;h<humans.length;h++)out[humans[h].id]=0;return out;}
var wId=(ctx.players[w]&&ctx.players[w].id)||null;var wHuman=false;
for(h=0;h<humans.length;h++)if(humans[h].id===wId)wHuman=true;
if(wHuman){for(h=0;h<humans.length;h++)out[humans[h].id]=humans[h].id===wId?pot:0;}
else{var share=Math.floor(pot/humans.length);var rem=pot-share*humans.length;
for(h=0;h<humans.length;h++){out[humans[h].id]=share+(rem>0?1:0);if(rem>0)rem--;}}
return out;}
function bgCopy(s){return{owner:s.owner.slice(),cnt:s.cnt.slice(),bar:s.bar.slice(),off:s.off.slice(),cur:s.cur,dice:s.dice.slice(),moves:s.moves.slice(),needRoll:s.needRoll,winner:s.winner,n:s.n||0};}
function bgTurnFor(ctx,seat){if(!ctx.players||ctx.players.length===0)return null;var i=seat%ctx.players.length;if(i<0)i+=ctx.players.length;return[ctx.players[i].id];}
const game={
newMatch(ctx){var cur=0;try{if(ctx.random()<0.5)cur=1;}catch(e){cur=0;}
if(ctx.players&&ctx.players.length>0)cur=cur%ctx.players.length;
else cur=0;
var state={owner:bgOwner(),cnt:bgCnt(),bar:[0,0],off:[0,0],cur:cur,dice:[],moves:[],needRoll:true,winner:null,n:0};
var t=bgTurnFor(ctx,cur);if(!t)return{state:state,turn:[]};return{state:state,turn:t};},
applyMove(state,playerId,move,ctx){
var idx=-1;for(var i=0;i<ctx.players.length;i++)if(ctx.players[i].id===playerId)idx=i;
if(idx<0)throw new InvalidMove('unknown player');
if(state.winner!==null)throw new InvalidMove('game over');
var mc=ctx.move_count||0;
if(mc>300||(state.n||0)>300){var wend=state.off[0]>=state.off[1]?0:1;state=bgCopy(state);state.winner=wend;return{state:state,turn:null,payouts:bgPayouts(ctx,wend)};}
if(idx!==state.cur)throw new InvalidMove('not your turn');
var p=state.cur;var s=bgCopy(state);var m=move||{};
if(m.action==='roll'){
if(!s.needRoll)throw new InvalidMove('already rolled');
var d1=1+Math.floor(ctx.random()*6),d2=1+Math.floor(ctx.random()*6);
s.dice=d1===d2?[d1,d1,d1,d1]:[d1,d2];s.moves=s.dice.slice();s.needRoll=false;
if(!bgHasAny(s,p)){s.n=(s.n||0)+1;if(s.n>120||mc>300){var w0=s.off[0]>=s.off[1]?0:1;s.winner=w0;return{state:s,turn:null,payouts:bgPayouts(ctx,w0)};}
s.cur=1-p;if(ctx.players.length>0)s.cur=s.cur%ctx.players.length;
s.needRoll=true;s.dice=[];s.moves=[];return{state:s,turn:bgTurnFor(ctx,s.cur)};}
return{state:s,turn:bgTurnFor(ctx,p)};}
if(m.action==='pass'){
if(s.needRoll)throw new InvalidMove('roll first');
if(bgHasAny(s,p))throw new InvalidMove('moves available');
s.n=(s.n||0)+1;
if(s.n>120||mc>300){var w1=s.off[0]>=s.off[1]?0:1;s.winner=w1;return{state:s,turn:null,payouts:bgPayouts(ctx,w1)};}
s.cur=1-p;if(ctx.players.length>0)s.cur=s.cur%ctx.players.length;
s.needRoll=true;s.dice=[];s.moves=[];return{state:s,turn:bgTurnFor(ctx,s.cur)};}
if(m.action==='move'){
if(s.needRoll)throw new InvalidMove('roll first');
if(s.moves.length===0)throw new InvalidMove('no moves');
var from=m.from,to=m.to;
if(from!=='bar'){if(typeof from!=='number'||!Number.isInteger(from))throw new InvalidMove('bad from');if(!(from>=0&&from<24))throw new InvalidMove('bad from');}
if(to!=='off'){if(typeof to!=='number'||!Number.isInteger(to))throw new InvalidMove('bad to');if(!(to>=0&&to<24))throw new InvalidMove('bad to');}
var use=-1;var allowed=bgAllMoves(s,p);
for(var k=0;k<allowed.length;k++){if(allowed[k].from===from&&allowed[k].to===to){use=allowed[k].idx;break;}}
if(use<0)throw new InvalidMove('illegal move');
bgDoBoard(s,p,from,to);s.moves.splice(use,1);s.dice=s.moves.slice();
if(s.off[p]===15){s.winner=p;return{state:s,turn:null,payouts:bgPayouts(ctx,p)};}
if(s.moves.length===0||!bgHasAny(s,p)){s.n=(s.n||0)+1;
if(s.n>120||mc>300){var w2=s.off[0]>=s.off[1]?0:1;s.winner=w2;return{state:s,turn:null,payouts:bgPayouts(ctx,w2)};}
s.cur=1-p;if(ctx.players.length>0)s.cur=s.cur%ctx.players.length;
s.needRoll=true;s.dice=[];s.moves=[];return{state:s,turn:bgTurnFor(ctx,s.cur)};}
return{state:s,turn:bgTurnFor(ctx,p)};}
throw new InvalidMove('unknown move');},
randomMove(state,playerId,ctx){
var idx=-1;for(var i=0;i<ctx.players.length;i++)if(ctx.players[i].id===playerId)idx=i;
var p=idx>=0?idx:state.cur;
if(state.needRoll)return{action:'roll'};
var ms=bgAllMoves(state,p);
if(ms.length===0)return{action:'pass'};
var k=Math.floor(ctx.random()*ms.length);
return{action:'move',from:ms[k].from,to:ms[k].to};},
computerMove(state,playerId,ctx){
var idx=-1;for(var i=0;i<ctx.players.length;i++)if(ctx.players[i].id===playerId)idx=i;
var p=idx>=0?idx:state.cur;
if(state.needRoll)return{action:'roll'};
var ms=bgAllMoves(state,p);
if(ms.length===0)return{action:'pass'};
var opp=1-p;var best=ms[0];var bs=-1e9;
for(var i2=0;i2<ms.length;i2++){var m=ms[i2];var sc=0;
if(m.to==='off')sc+=100;
else{if(state.owner[m.to]===opp&&state.cnt[m.to]===1)sc+=60;
else if(state.owner[m.to]===p&&state.cnt[m.to]===1)sc+=22;
else if(state.owner[m.to]===-1)sc+=6;
if(p===0&&m.to<=5)sc+=10;if(p===1&&m.to>=18)sc+=10;}
if(m.from==='bar')sc+=25;
sc+=ctx.random()*3;
if(sc>bs){bs=sc;best=m;}}
return{action:'move',from:best.from,to:best.to};},
viewFor(state,playerId,ctx){
return{owner:state.owner.slice(),cnt:state.cnt.slice(),bar:state.bar.slice(),off:state.off.slice(),cur:state.cur,dice:state.dice.slice(),moves:state.moves.slice(),needRoll:state.needRoll,winner:state.winner,n:state.n||0,legalMoves:state.needRoll||state.winner!==null?[]:bgAllMoves(state,state.cur)};}
};
// Version 3 presentation metadata. The canonical authority above stays intact:
// record its two accepted roll draws without consuming any extra randomness.
(() => {
  const newMatch = game.newMatch;
  const applyMove = game.applyMove;
  const viewFor = game.viewFor;
  const copyRoll = roll => roll ? {
    seat: roll.seat, turn: roll.turn, values: roll.values.slice(), move_count: roll.move_count,
  } : null;

  game.newMatch = function (ctx) {
    const result = newMatch.call(game, ctx);
    result.state.last_roll = null;
    return result;
  };

  game.applyMove = function (state, playerId, move, ctx) {
    const draws = [];
    const tracked = move && move.action === 'roll' ? Object.assign({}, ctx, {
      random() {
        const value = ctx.random();
        draws.push(value);
        return value;
      },
    }) : ctx;
    const result = applyMove.call(game, state, playerId, move, tracked);
    result.state.last_roll = draws.length === 2 ? {
      seat: state.cur, turn: state.n || 0,
      values: draws.map(value => 1 + Math.floor(value * 6)),
      move_count: (ctx.move_count || 0) + 1,
    } : copyRoll(state.last_roll);
    return result;
  };

  game.viewFor = function (state, playerId, ctx) {
    const result = viewFor.call(game, state, playerId, ctx);
    result.last_roll = copyRoll(state.last_roll);
    return result;
  };
})();

// A compound gesture follows one checker through canonical legal single moves.
// Only destinations whose legal orders all produce the same complete outcome
// are offered. Ordinary single moves always retain their original behavior.
// Presentation provenance is recorded only for an accepted public command;
// exploratory branches never change it or participate in outcome signatures.
let bgAcceptedMoveSteps = null;
(() => {
  const singleApplyMove = game.applyMove;
  const ordinaryViewFor = game.viewFor;
  const endpoint = (from, to) => JSON.stringify([from, to]);
  const signature = result => JSON.stringify({
    state: Object.assign({}, result.state, {
      dice: result.state.dice.slice().sort((a, b) => a - b),
      moves: result.state.moves.slice().sort((a, b) => a - b),
    }),
    turn: result.turn,
    payouts: result.payouts || null,
  });

  function combinations(state, ctx) {
    const remaining = state.moves;
    if (state.needRoll || state.winner !== null || !Array.isArray(remaining) ||
        remaining.length < 2 || remaining.length > 4 || (ctx.move_count || 0) > 300 || (state.n || 0) > 300 ||
        !remaining.every(value => Number.isInteger(value) && value >= 1 && value <= 6) ||
        remaining.length > 2 && !remaining.every(value => value === remaining[0])) return [];
    const seat = state.cur, playerId = ctx.players[seat] && ctx.players[seat].id;
    if (!playerId) return [];
    const legality = new Map();
    const legal = current => {
      const key = JSON.stringify(current);
      if (!legality.has(key)) legality.set(key, bgAllMoves(current, seat));
      return legality.get(key);
    };
    const firstMoves = legal(state);
    const singles = new Set(firstMoves.map(move => endpoint(move.from, move.to)));
    const outcomes = new Map();

    function visit(from, to, result, steps) {
      if (steps.length >= 2 && !singles.has(endpoint(from, to))) {
        const key = endpoint(from, to);
        if (!outcomes.has(key)) outcomes.set(key, new Map());
        const variants = outcomes.get(key), outcome = signature(result);
        if (!variants.has(outcome)) variants.set(outcome, {from, to, steps});
      }
      if (steps.length >= 4 || to === 'off' || result.state.winner !== null || result.state.needRoll ||
          result.state.cur !== seat || result.turn === null || !result.turn.includes(playerId)) return;
      for (const move of legal(result.state)) {
        if (move.from !== to) continue;
        const leg = {action: 'move', from: move.from, to: move.to};
        const next = singleApplyMove.call(game, result.state, playerId, leg, ctx);
        visit(from, move.to, next, steps.concat([leg]));
      }
    }

    for (const move of firstMoves) {
      const leg = {action: 'move', from: move.from, to: move.to};
      const result = singleApplyMove.call(game, state, playerId, leg, ctx);
      visit(move.from, move.to, result, [leg]);
    }
    const safe = [];
    for (const variants of outcomes.values()) if (variants.size === 1) safe.push(variants.values().next().value);
    return safe;
  }

  game.applyMove = function (state, playerId, move, ctx) {
    try {
      const result = singleApplyMove.call(game, state, playerId, move, ctx);
      bgAcceptedMoveSteps = move && move.action === 'move' ? [{from: move.from, to: move.to}] : [];
      return result;
    } catch (error) {
      // Preserve canonical turn, input and endcap validation. Only an otherwise
      // illegal single destination can be interpreted as a compound gesture.
      if (!(error instanceof InvalidMove) || error.message !== 'illegal move' || !move || move.action !== 'move') throw error;
      const combined = combinations(state, ctx).find(candidate => candidate.from === move.from && candidate.to === move.to);
      if (!combined) throw error;
      let result = {state};
      for (const leg of combined.steps) result = singleApplyMove.call(game, result.state, playerId, leg, ctx);
      bgAcceptedMoveSteps = combined.steps.map(leg => ({from: leg.from, to: leg.to}));
      return result;
    }
  };

  game.viewFor = function (state, playerId, ctx) {
    const view = ordinaryViewFor.call(game, state, playerId, ctx);
    view.combinedMoves = combinations(state, ctx).map(move => ({from: move.from, to: move.to}));
    return view;
  };
})();

// Reviewed modern match flow layered over the unchanged checker authority.
// Pinned states without `opening` retain the original rules and serialized shape.
(() => {
  const ordinaryNewMatch = game.newMatch;
  const ordinaryApplyMove = game.applyMove;
  const ordinaryViewFor = game.viewFor;
  const ordinaryComputerMove = game.computerMove;
  const ordinaryRandomMove = game.randomMove;
  const clone = value => JSON.parse(JSON.stringify(value));
  const modern = state => typeof state.opening === 'boolean';
  const history = state => Array.isArray(state.undo_stack) ? state.undo_stack.slice(-4) : [];
  const metadata = state => ({
    opening: state.opening,
    opening_roll: state.opening_roll ? state.opening_roll.slice() : null,
    cube: clone(state.cube), configured: state.configured,
    difficulty: state.difficulty, cube_enabled: state.cube_enabled, goal: state.goal,
    scores: state.scores.slice(), round_winner: state.round_winner,
  });
  const snapshot = state => Object.assign(bgCopy(state), metadata(state), {
    last_roll: state.last_roll ? clone(state.last_roll) : null,
  });
  // Storage may reorder object keys. Undo snapshots are opaque strings, so
  // order every nested object before encoding while preserving array order.
  const snapshotValue = value => Array.isArray(value) ? value.map(snapshotValue) :
    value !== null && typeof value === 'object' ? Object.fromEntries(
      Object.keys(value).sort().map(key => [key, snapshotValue(value[key])])) : value;
  const encodeSnapshot = state => JSON.stringify(snapshotValue(snapshot(state)));
  const canUndo = state => modern(state) && state.configured && !state.opening && !state.needRoll &&
    state.winner === null && state.round_winner === null && history(state).length > 0;
  const canDouble = state => modern(state) && state.configured && state.cube_enabled &&
    !state.opening && state.needRoll && state.winner === null && state.round_winner === null &&
    state.cube.offer === null && state.cube.value < 64 &&
    (state.cube.owner === null || state.cube.owner === state.cur);
  const defaults = () => ({action: 'configure', difficulty: 1, goal: 1, cube_enabled: true});
  function standardApply(state, playerId, move, ctx) {
    // The original casual game has arbitrary action/turn winners. Modern match
    // play finishes by bearing off or dropping a cube. Reset only its internal
    // cap counters during this call, restoring real public history afterwards.
    const result = ordinaryApplyMove.call(game, Object.assign({}, state, {n: 0}),
      playerId, move, Object.assign({}, ctx, {move_count: 0}));
    result.state.n += state.n || 0;
    if (move && move.action === 'roll' && result.state.last_roll) {
      result.state.last_roll.turn = state.n || 0;
      result.state.last_roll.move_count = (ctx.move_count || 0) + 1;
    } else result.state.last_roll = state.last_roll ? clone(state.last_roll) : null;
    return result;
  }

  game.newMatch = function (ctx) {
    const result = ordinaryNewMatch.call(game, ctx);
    Object.assign(result.state, {
      cur: 0, opening: true, opening_roll: [null, null], undo_stack: [],
      cube: {value: 1, owner: null, offer: null}, configured: false,
      difficulty: 1, cube_enabled: true, goal: 5, scores: [0, 0], round_winner: null,
      last_move: null,
    });
    result.turn = bgTurnFor(ctx, 0);
    return result;
  };

  function finishRound(result, previous, ctx, dropped = false) {
    if (result.turn !== null) return result;
    const state = result.state, winner = state.winner, loser = 1 - winner;
    let multiplier = 1;
    if (!dropped && state.off[loser] === 0) {
      const inWinnerHome = state.owner.some((owner, point) => owner === loser &&
        state.cnt[point] > 0 && (winner === 0 ? point <= 5 : point >= 18));
      multiplier = state.bar[loser] > 0 || inWinnerHome ? 3 : 2;
    }
    state.scores[winner] += previous.cube.value * multiplier;
    state.undo_stack = [];
    if (state.scores[winner] >= state.goal) return result;
    state.round_winner = winner;
    state.winner = null;
    state.cur = winner;
    state.needRoll = true;
    state.dice = []; state.moves = [];
    result.turn = bgTurnFor(ctx, winner);
    delete result.payouts;
    return result;
  }

  game.applyMove = function (state, playerId, move, ctx) {
    if (!modern(state)) return ordinaryApplyMove.call(game, state, playerId, move, ctx);
    const seat = ctx.players.findIndex(player => player.id === playerId);
    if (seat < 0) throw new InvalidMove('unknown player');
    if (state.winner !== null) throw new InvalidMove('game over');
    if (seat !== state.cur) throw new InvalidMove('not your turn');
    if (!state.configured) {
      if (!move || move.action !== 'configure' || !Number.isInteger(move.difficulty) ||
          move.difficulty < 0 || move.difficulty > 3 || ![1, 3, 5, 7, 11, 15].includes(move.goal) ||
          typeof move.cube_enabled !== 'boolean') throw new InvalidMove('unknown move');
      const next = snapshot(state);
      Object.assign(next, {configured: true, difficulty: move.difficulty, goal: move.goal,
        cube_enabled: move.cube_enabled, undo_stack: []});
      return {state: next, turn: bgTurnFor(ctx, seat)};
    }
    if (state.round_winner !== null) {
      if (!move || move.action !== 'next') throw new InvalidMove('unknown move');
      const next = snapshot(state);
      Object.assign(next, {owner: bgOwner(), cnt: bgCnt(), bar: [0, 0], off: [0, 0],
        dice: [], moves: [], needRoll: true, winner: null, n: 0,
        opening: true, opening_roll: [null, null], last_roll: null,
        cube: {value: 1, owner: null, offer: null}, round_winner: null, undo_stack: []});
      return {state: next, turn: bgTurnFor(ctx, seat)};
    }
    if (state.cube.offer !== null) {
      if (!move || !['take', 'drop'].includes(move.action)) throw new InvalidMove('unknown move');
      const next = snapshot(state), proposer = state.cube.offer;
      next.undo_stack = [];
      next.cube.offer = null;
      next.cur = proposer;
      if (move.action === 'drop') {
        next.winner = proposer;
        return finishRound({state: next, turn: null, payouts: bgPayouts(ctx, proposer)}, state, ctx, true);
      }
      next.cube.value *= 2;
      next.cube.owner = seat;
      return {state: next, turn: bgTurnFor(ctx, proposer)};
    }
    if (move && move.action === 'double') {
      if (!canDouble(state)) throw new InvalidMove('unknown move');
      const next = snapshot(state);
      next.cube.offer = seat;
      next.cur = 1 - seat;
      next.undo_stack = [];
      return {state: next, turn: bgTurnFor(ctx, next.cur)};
    }
    if (move && move.action === 'undo') {
      if (!canUndo(state)) throw new InvalidMove('no moves');
      const previous = history(state);
      let restored;
      try { restored = JSON.parse(previous.pop()); } catch (_) { throw new InvalidMove('no moves'); }
      if (restored.cur !== seat || restored.n !== state.n || restored.needRoll ||
          restored.opening || restored.winner !== null || restored.round_winner !== null)
        throw new InvalidMove('no moves');
      restored.undo_stack = previous;
      return {state: restored, turn: bgTurnFor(ctx, seat)};
    }
    if (state.opening && state.needRoll && move && move.action === 'roll') {
      const faces = state.opening_roll && state.opening_roll.some(value => value === null)
        ? state.opening_roll.slice() : [null, null];
      faces[seat] = 1 + Math.floor(ctx.random() * 6);
      const next = snapshot(state);
      next.opening_roll = faces;
      next.undo_stack = [];
      if (faces.some(value => value === null)) {
        // Each player rolls only their own opening die, including the computer.
        next.cur = 1 - seat;
        return {state: next, turn: bgTurnFor(ctx, next.cur)};
      }
      if (faces[0] !== faces[1]) {
        next.opening = false;
        next.cur = faces[0] > faces[1] ? 0 : 1;
        next.dice = faces.slice(); next.moves = faces.slice(); next.needRoll = false;
      } else next.cur = 1 - seat;
      next.last_roll = {seat: next.cur, turn: next.n || 0, values: faces.slice(),
        move_count: (ctx.move_count || 0) + 1};
      return {state: next, turn: bgTurnFor(ctx, next.cur)};
    }
    const result = standardApply(state, playerId, move, ctx);
    Object.assign(result.state, metadata(state));
    // One compound drag is one choice. Snapshots never contain another stack.
    result.state.undo_stack = move && move.action === 'move' &&
      result.state.cur === seat && !result.state.needRoll && result.state.winner === null
      ? history(state).concat([encodeSnapshot(state)]).slice(-4) : [];
    return finishRound(result, state, ctx);
  };

  const acceptedApplyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {
    const result = acceptedApplyMove.call(game, state, playerId, move, ctx);
    if (modern(state)) {
      const steps = move && move.action === 'move' && Array.isArray(bgAcceptedMoveSteps)
        ? clone(bgAcceptedMoveSteps) : [];
      // This is public board provenance, not an undo snapshot. Keep exactly the
      // accepted command so reloads never need to guess a multi-die route.
      result.state.last_move = {seat: state.cur, move_count: (ctx.move_count || 0) + 1, steps,
        ...(steps.length ? {before: {owner: state.owner.slice(), cnt: state.cnt.slice(),
          bar: state.bar.slice(), off: state.off.slice()}} : {})};
    }
    return result;
  };

  game.viewFor = function (state, playerId, ctx) {
    if (!modern(state)) return ordinaryViewFor.call(game, state, playerId, ctx);
    const actingPlayer = ctx.players[state.cur] && ctx.players[state.cur].id;
    // The public board is identical for all viewers. Only the player about to
    // move needs the expensive, source-specific compound destination search.
    const passive = playerId !== actingPlayer || !state.configured ||
      state.round_winner !== null || state.cube.offer !== null;
    const view = passive ? Object.assign(bgCopy(state), {
      last_roll: state.last_roll ? clone(state.last_roll) : null,
      legalMoves: [], combinedMoves: [],
    }) : ordinaryViewFor.call(game, Object.assign({}, state, {n: 0}),
      playerId, Object.assign({}, ctx, {move_count: 0}));
    if (modern(state)) {
      view.n = state.n || 0;
      view.last_move = state.last_move ? clone(state.last_move) : null;
      Object.assign(view, metadata(state), {can_undo: canUndo(state), can_double: canDouble(state)});
      if (!state.configured || state.round_winner !== null || state.cube.offer !== null) {
        view.legalMoves = []; view.combinedMoves = [];
      }
    }
    return view;
  };

  // Evaluation sees only the current board and already rolled dice. Hard scores
  // one legal step; Expert also scores one further step, bounded to 40x40 nodes.
  function evaluate(state, seat) {
    let score = state.off[seat] * 1200 - state.bar[seat] * 90 + state.bar[1-seat] * 65;
    for (let point = 0; point < 24; point++) {
      if (state.owner[point] !== seat || !state.cnt[point]) continue;
      const count = state.cnt[point], home = seat === 0 ? point <= 5 : point >= 18;
      const distance = seat === 0 ? point + 1 : 24 - point;
      score -= count * (distance * .6 + distance * distance * .025);
      if (count >= 2) score += home ? 24 : 14;
      if (count === 1) score -= home ? 9 : 16;
      if (count > 5) score -= (count - 5) * 3;
    }
    return score;
  }
  function mediumMove(state, seat, ctx) {
    const moves = bgAllMoves(state, seat);
    if (!moves.length) return {action: 'pass'};
    let best = moves[0], bestScore = -Infinity;
    for (const move of moves) {
      const next = bgCopy(state); bgDoBoard(next, seat, move.from, move.to);
      // Seeded variation makes the middle level less exact than Hard while
      // still bringing back checkers home instead of endlessly chasing blots.
      const score = evaluate(next, seat) + ctx.random() * 14;
      if (score > bestScore) { best = move; bestScore = score; }
    }
    return {action: 'move', from: best.from, to: best.to};
  }
  function plannedMove(state, seat, depth) {
    const moves = bgAllMoves(state, seat).slice(0, 40);
    if (!moves.length) return {action: 'pass'};
    let best = moves[0], bestScore = -Infinity;
    for (const move of moves) {
      const next = bgCopy(state);
      bgDoBoard(next, seat, move.from, move.to); next.moves.splice(move.idx, 1);
      const firstScore = evaluate(next, seat);
      let score = firstScore;
      if (depth === 2 && next.moves.length && next.off[seat] < 15) {
        const replies = bgAllMoves(next, seat).slice(0, 40);
        if (replies.length) {
          score = -Infinity;
          for (const reply of replies) {
            const after = bgCopy(next); bgDoBoard(after, seat, reply.from, reply.to);
            score = Math.max(score, evaluate(after, seat) + firstScore * .001);
          }
        }
      }
      if (score > bestScore) { best = move; bestScore = score; }
    }
    return {action: 'move', from: best.from, to: best.to};
  }
  function phaseMove(state) {
    if (!state.configured) return defaults();
    if (state.round_winner !== null) return {action: 'next'};
    if (state.cube.offer !== null) return {action: 'take'};
    return null;
  }
  game.computerMove = function (state, playerId, ctx) {
    if (!modern(state)) return ordinaryComputerMove.call(game, state, playerId, ctx);
    const phase = phaseMove(state); if (phase) return phase;
    if (state.needRoll) return {action: 'roll'};
    if (state.difficulty === 0) return ordinaryRandomMove.call(game, state, playerId, ctx);
    if (state.difficulty === 1) return mediumMove(state, state.cur, ctx);
    return plannedMove(state, state.cur, state.difficulty === 3 ? 2 : 1);
  };
  game.randomMove = function (state, playerId, ctx) {
    if (!modern(state)) return ordinaryRandomMove.call(game, state, playerId, ctx);
    return phaseMove(state) || (state.needRoll ? {action: 'roll'} : mediumMove(state, state.cur, ctx));
  };
})();
