function shuffled(items, ctx) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(ctx.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function randomOption(options, ctx) {
  return options[Math.floor(ctx.random() * options.length)];
}

function bestScore(scores) {
  const high = Math.max(...scores);
  return scores.filter(score => score === high).length === 1 ? scores.indexOf(high) : -1;
}

function result(state, ctx) {
  if (state.winner === null) return {state, turn: [ctx.players[state.turn].id]};
  const humans = ctx.players.filter(player => player.kind === 'human' && player.active !== false);
  const winner = ctx.players[state.winner];
  const recipients = winner && humans.includes(winner) ? [winner] : humans;
  const payouts = {};
  if (ctx.pot && recipients.length) {
    const share = Math.floor(ctx.pot / recipients.length);
    const remainder = ctx.pot % recipients.length;
    recipients.forEach((player, index) => {
      payouts[player.id] = share + (index < remainder ? 1 : 0);
    });
  }
  return {
    state, turn: null, payouts,
    outcome: winner ? {kind: 'win', winner_ids: [winner.id]} : {kind: 'draw'},
  };
}

function canAct(state, id, ctx) {
  return state.winner === null && ctx.players[state.turn].id === id;
}
