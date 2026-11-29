function ccResult(state, ctx) {
  if (state.winners === null) {
    return {state, turn: [ctx.players[state.ply % ctx.players.length].id]};
  }
  const share = Math.floor(ctx.pot / state.winners.length);
  const remainder = ctx.pot % state.winners.length;
  const payouts = {};
  state.winners.forEach((seat, index) => {
    payouts[ctx.players[seat].id] = share + (index < remainder ? 1 : 0);
  });
  return {state, turn: null, payouts};
}

function ccAdvance(state, move) {
  const next = JSON.parse(JSON.stringify(state));
  const seat = state.ply % state.positions.length;
  const cargo = next.cargo[seat];
  const at = state.positions[seat];
  next.last = null;
  switch (move.action) {
    case 'sail':
      next.positions[seat] = move.target;
      if (move.target !== CC_HARBOR) cargo[CC_SUPPLY[move.target]]++;
      next.last = {seat, from: at};
      break;
    case 'build':
      cargo[0]--;
      cargo[1]--;
      next.hideouts[at] = seat;
      break;
    case 'deliver':
      cargo[0]--;
      cargo[2]--;
      next.deliveries[seat]++;
      break;
    case 'rig':
      cargo[1] -= 2;
      next.rigged[seat] = true;
      break;
    case 'trade':
      cargo[move.give] -= 2;
      cargo[move.take]++;
      break;
  }
  next.ply++;
  if (next.ply === CC_ROUNDS * state.positions.length) {
    const scores = state.positions.map((_, i) => ccScore(next, i));
    const best = Math.max(...scores);
    next.winners = scores.flatMap((score, i) => score === best ? [i] : []);
  }
  return next;
}

function ccValue(state, seat) {
  const [timber, canvas, spice] = state.cargo[seat];
  return ccScore(state, seat) * 10 + Number(state.rigged[seat]) +
    Math.min(timber, 2) * 1.4 + Math.min(canvas, 2) * 0.8 + Math.min(spice, 2);
}

const game = {
  newMatch(ctx) {
    if (ctx.players.length < 2 || ctx.players.length > 4) throw new Error('server_player_count');
    const start = Math.floor(ctx.random() * CC_HARBOR);
    return ccResult({
      positions: ctx.players.map((_, i) => (start + Math.floor(i * CC_HARBOR / ctx.players.length)) % CC_HARBOR),
      cargo: ctx.players.map(() => [1, 1, 0]),
      rigged: ctx.players.map(() => false),
      deliveries: ctx.players.map(() => 0),
      hideouts: CC_SUPPLY.map(() => -1),
      ply: 0,
      winners: null,
      last: null,
    }, ctx);
  },

  applyMove(state, playerId, move, ctx) {
    const seat = state.ply % ctx.players.length;
    if (ctx.players[seat].id !== playerId || !move || !ccLegal(state).some(option =>
      Object.keys(move).length === Object.keys(option).length &&
      Object.keys(option).every(key => option[key] === move[key]))) {
      throw new InvalidMove('server_illegal_move');
    }
    return ccResult(ccAdvance(state, move), ctx);
  },

  viewFor(state) {
    return state;
  },

  randomMove(state, playerId, ctx) {
    const moves = ccLegal(state);
    return moves.length ? moves[Math.floor(ctx.random() * moves.length)] : null;
  },

  computerMove(state, playerId, ctx) {
    const seat = state.ply % state.positions.length;
    const moves = ccLegal(state);
    let best = null;
    let value = -Infinity;
    for (const move of moves) {
      const next = ccAdvance(state, move);
      let estimate = ccValue(next, seat);
      if (state.ply + state.positions.length < CC_ROUNDS * state.positions.length) {
        next.ply = state.ply;
        estimate = Math.max(estimate, ...ccLegal(next).map(followup =>
          estimate * 0.35 + ccValue(ccAdvance(next, followup), seat) * 0.65));
      }
      estimate += ctx.random() * 0.05;
      if (estimate > value) {
        best = move;
        value = estimate;
      }
    }
    return best;
  },
};
