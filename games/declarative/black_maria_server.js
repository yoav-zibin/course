const suit = card => Math.floor(card / 13);
const rank = card => card % 13;
function penalty(card) {
  if (suit(card) === 2) return 1;
  if (suit(card) === 3) return ({10:13,11:10,12:7})[rank(card)] || 0;
  return 0;
}
function legal(state) {
  const hand = state.hands[state.seat];
  if (!state.trick.length) return hand;
  const following = hand.filter(card => suit(card) === suit(state.trick[0].card));
  return following.length ? following : hand;
}
function deal(ctx) {
  // Three hands of 17. Card 0 is the two of clubs.
  const deck = Array.from({length: 51}, (_, index) => index + 1);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(ctx.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return ctx.players.map((_, seat) => deck.filter((_, index) => index % ctx.players.length === seat));
}
const game = {
  newMatch(ctx) {
    return {state:{hands:deal(ctx),trick:[],seat:0,scores:ctx.players.map(()=>0),round:0,winners:[]},turn:[ctx.players[0].id]};
  },
  applyMove(state,id,move,ctx) {
    if (!move || Object.keys(move).length!==1 || state.winners.length ||
        id!==ctx.players[state.seat].id || !legal(state).includes(move.card)) {
      throw new InvalidMove("Choose a legal move on your turn.");
    }
    const n=ctx.players.length;
    let hands=state.hands.map((hand,i)=>i===state.seat?hand.filter(card=>card!==move.card):hand);
    let trick=[...state.trick,{seat:state.seat,card:move.card}];
    let seat=(state.seat+1)%n, scores=[...state.scores], round=state.round, winners=[];
    let lastTrick = state.last_trick;
    if (trick.length===n) {
      const lead=suit(trick[0].card);
      const winner=trick.filter(play=>suit(play.card)===lead).sort((a,b)=>rank(b.card)-rank(a.card))[0].seat;
      const points = trick.reduce((sum, play) => sum + penalty(play.card), 0);
      lastTrick = {cards: trick, winner, points, round, number: 17 - hands[winner].length};
      scores[winner] += points;
      seat=winner;
      trick=[];
      if (hands.every(hand=>!hand.length)) {
        if (Math.max(...scores)>=100) {
          winners=scores.flatMap((score,i)=>score===Math.min(...scores)?[i]:[]);
        } else {
          round++;
          hands=deal(ctx);
          seat=round%n;
        }
      }
    }
    const next={hands,trick,seat,scores,round,winners};
    if (lastTrick) next.last_trick = lastTrick;
    if (!winners.length) return {state:next,turn:[ctx.players[seat].id]};
    const humans=ctx.players.filter(player=>player.kind==="human"&&player.active!==false);
    const winning=humans.filter(player=>winners.includes(ctx.players.indexOf(player)));
    const paid=winning.length?winning:humans;
    return {state:next,turn:null,payouts:Object.fromEntries(paid.map((player,i)=>[player.id,
      Math.floor(ctx.pot/paid.length)+(i<ctx.pot%paid.length?1:0)]))};
  },
  viewFor(state,id,ctx) {
    const {hands,...publicState}=state;
    const viewer=ctx.players.findIndex(player=>player.id===id);
    return {...publicState,hand:hands[viewer]??[],legal:viewer===state.seat&&!state.winners.length?legal(state):[]};
  },
  computerMove(state) {
    const choices=[...legal(state)];
    const lead=state.trick[0]?.card;
    const discard=lead!==undefined && suit(choices[0])!==suit(lead);
    choices.sort((a,b)=>discard?penalty(b)-penalty(a)||rank(b)-rank(a):rank(a)-rank(b));
    return {card:choices[0]};
  },
  randomMove(state,id,ctx) {
    const choices=legal(state);
    return {card:choices[Math.floor(ctx.random()*choices.length)]};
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
