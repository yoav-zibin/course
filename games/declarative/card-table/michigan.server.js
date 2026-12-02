"use strict";
function mShuffle(deck,ctx){for(let i=deck.length-1;i>0;i--){const j=Math.floor(ctx.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}return deck;}
function mLegal(s,seat){return s.hands[seat].filter(c=>{const r=c%13+1, suit=Math.floor(c/13),row=s.rows[suit];return row.low===null?r===7:r===row.low-1||r===row.high+1;});}
function mWinner(s,ctx,seat){s.done=true;s.winner=seat;s.turn=0;const humans=ctx.players.filter(p=>p.kind==='human'&&p.active!==false),pot=ctx.pot||0,out={};const p=ctx.players[seat];const recipients=p&&p.kind==='human'&&p.active!==false?[p]:humans;if(recipients.length)recipients.forEach((x,i)=>out[x.id]=Math.floor(pot/recipients.length)+(i<pot%recipients.length?1:0));return {state:s,turn:null,payouts:out};}
const game={
 newMatch(ctx){const deck=mShuffle(Array.from({length:52},(_,i)=>i),ctx),n=ctx.players.length,hands=Array.from({length:n},()=>[]);deck.forEach((c,i)=>hands[i%n].push(c));let start=0;for(let p=0;p<n;p++)if(hands[p].includes(6)){start=p;break;}return {state:{hands,rows:Array.from({length:4},()=>({low:null,high:null})),turn:start,passes:0,done:false,winner:null},turn:[ctx.players[start].id]};},
 applyMove(s,pid,move,ctx){if(s.done)throw new InvalidMove('game over');const seat=ctx.players.findIndex(p=>p.id===pid);if(seat!==s.turn)throw new InvalidMove('not your turn');s={hands:s.hands.map(h=>h.slice()),rows:s.rows.map(r=>({...r})),turn:s.turn,passes:s.passes,done:s.done,winner:s.winner};if(!move||typeof move!=='object'||Array.isArray(move)||Object.keys(move).length!==1)throw new InvalidMove('bad move');const legal=mLegal(s,seat),n=ctx.players.length;if(move&&Number.isInteger(move.card)){const c=move.card,i=s.hands[seat].indexOf(c);if(i<0||!legal.includes(c))throw new InvalidMove('illegal card');s.hands[seat].splice(i,1);const r=c%13+1,row=s.rows[Math.floor(c/13)];if(row.low===null)row.low=row.high=7;else if(r<row.low)row.low=r;else row.high=r;s.passes=0;s.last_move={seat,card:c};if(s.hands[seat].length===0)return mWinner(s,ctx,seat);}else if(move&&move.pass===true){if(legal.length)throw new InvalidMove('you have a playable card');s.passes++;s.last_move={seat};if(s.passes>=n){let winner=0;for(let i=1;i<n;i++)if(s.hands[i].length<s.hands[winner].length)winner=i;return mWinner(s,ctx,winner);}}else throw new InvalidMove('bad move');s.turn=(seat+1)%n;return {state:s,turn:[ctx.players[s.turn].id]};},
 computerMove(s,pid,ctx){const seat=ctx.players.findIndex(p=>p.id===pid),legal=mLegal(s,seat);return legal.length?{card:legal[0]}:{pass:true};},randomMove(s,pid,ctx){const seat=ctx.players.findIndex(p=>p.id===pid),legal=mLegal(s,seat);return legal.length?{card:legal[Math.floor(ctx.random()*legal.length)]}:{pass:true};},
 viewFor(s,pid,ctx){const seat=ctx.players.findIndex(p=>p.id===pid);return {hand:seat>=0?s.hands[seat].slice():[],counts:s.hands.map(h=>h.length),rows:s.rows.map(r=>({...r})),turn:s.turn,passes:s.passes,done:s.done,winner:s.winner,...(s.last_move?{last_move:{...s.last_move}}:{}),legal:seat===s.turn&&!s.done?mLegal(s,seat):[]};}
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
    const single = winner => winner == null || winner === -1 || winner === 'draw'
      ? {kind: 'draw'} : win([winner]);
    return single(state.winner);
  }
  const applyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {
    const result = applyMove.call(this, state, playerId, move, ctx);
    if (result.turn !== null || result.outcome !== undefined) return result;
    return { ...result, outcome: matchOutcomeFromRules(result.state, ctx) };
  };
}
