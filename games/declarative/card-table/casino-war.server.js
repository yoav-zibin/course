"use strict";
function cwShuffle(d,ctx){for(let i=d.length-1;i>0;i--){const j=Math.floor(ctx.random()*(i+1));[d[i],d[j]]=[d[j],d[i]];}return d;}
function cwHigh(c){return c%13===0?14:c%13+1;}
const game={
 newMatch(ctx){const state={round:0,playerWins:0,dealerWins:0,ties:0,phase:'deal',turn:0,deck:[],playerCard:null,dealerCard:null,last_move:null};return {state,turn:[ctx.players[0].id]};},
 applyMove(s,pid,move,ctx){
  if(s.phase==='over')throw new InvalidMove('game over');
  if(pid!==ctx.players[0].id)throw new InvalidMove('not your turn');
  if(!move||move.kind!==(s.phase==='deal'?'deal':'next'))throw new InvalidMove('deal next hand');
  s={...s,round:s.round+1,deck:cwShuffle(Array.from({length:52},(_,i)=>i),ctx)};
  s.playerCard=s.deck.pop();s.dealerCard=s.deck.pop();
  const a=cwHigh(s.playerCard),b=cwHigh(s.dealerCard);
  if(a>b)s.playerWins++;else if(b>a)s.dealerWins++;else s.ties++;
  s.last_move={round:s.round,playerCard:s.playerCard,dealerCard:s.dealerCard};s.phase=s.round===10?'over':'result';
  if (s.phase !== 'over') return {state:s, turn:[pid]};
  const outcome = s.playerWins === s.dealerWins ? {kind:'draw'} :
    s.playerWins > s.dealerWins ? {kind:'win', winner_ids:[pid]} : {kind:'loss'};
  return {state:s, turn:null, payouts:{[pid]:ctx.pot||0}, outcome};
 },
 computerMove(s){return {kind:s.phase==='deal'?'deal':'next'};},randomMove(s){return {kind:s.phase==='deal'?'deal':'next'};},
 viewFor(s){return {phase:s.phase,round:s.round,playerWins:s.playerWins,dealerWins:s.dealerWins,ties:s.ties,playerCard:s.playerCard===null?null:{rank:s.playerCard%13+1,suit:Math.floor(s.playerCard/13)},dealerCard:s.dealerCard===null?null:{rank:s.dealerCard%13+1,suit:Math.floor(s.dealerCard/13)},deckCount:s.deck.length,turn:0,winner:s.phase==='over'&&s.playerWins>s.dealerWins?0:null,last_move:s.last_move};}
};
