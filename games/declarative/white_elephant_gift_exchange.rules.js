// One unopened gift starts each round. A steal hands the decision to the
// displaced player, and each individual gift can change hands at most twice.
const STEAL_LIMIT = 2;
const GIFT_VALUES = [-3, -1, 1, 2, 3, 4, 5, 6];

function legalGifts(state) {
  return state.owners.flatMap((owner, gift) => {
    const canTake = owner === -1 ||
      (owner !== state.seat && gift !== state.lastStolen && state.steals[gift] < STEAL_LIMIT);
    return canTake ? [{gift}] : [];
  });
}

function settle(state, ctx) {
  const scores = ctx.players.map(() => 0);
  state.owners.forEach((seat, gift) => { scores[seat] += state.values[gift]; });
  const best = Math.max(...scores);
  state.winners = scores.flatMap((score, seat) => score === best ? [seat] : []);
  const humans = ctx.players.filter(player => player.kind === "human" && player.active !== false);
  const humanWinners = humans.filter(player => state.winners.includes(ctx.players.indexOf(player)));
  const paid = humanWinners.length ? humanWinners : humans;
  const payouts = Object.fromEntries(paid.map((player, i) =>
    [player.id, Math.floor(ctx.pot / paid.length) + Number(i < ctx.pot % paid.length)]));
  const outcome = state.winners.length === 1
    ? {kind: "win", winner_ids: [ctx.players[state.winners[0]].id]}
    : {kind: "draw"};
  return {state, turn: null, payouts, outcome};
}

const game = {
  newMatch(ctx) {
    const values = [...GIFT_VALUES];
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.random() * (i + 1));
      [values[i], values[j]] = [values[j], values[i]];
    }
    const state = {
      values, owners: values.map(() => -1), steals: values.map(() => 0),
      seat: 0, opened: 0, lastStolen: -1, last: null, winners: [],
    };
    return {state, turn: [ctx.players[0].id]};
  },

  applyMove(state, playerId, move, ctx) {
    if (state.winners.length || ctx.players[state.seat].id !== playerId ||
        !legalGifts(state).some(candidate => candidate.gift === move.gift)) {
      throw new InvalidMove("that move is not allowed");
    }
    const gift = move.gift;
    const from = state.owners[gift];
    const next = {...state, owners: [...state.owners], steals: [...state.steals],
      last: {gift, from, to: state.seat}};
    next.owners[gift] = state.seat;
    if (from === -1) {
      next.opened++;
      next.lastStolen = -1;
      if (next.opened === next.values.length) return settle(next, ctx);
      next.seat = next.opened % ctx.players.length;
    } else {
      next.steals[gift]++;
      next.lastStolen = gift;
      next.seat = from;
    }
    return {state: next, turn: [ctx.players[next.seat].id]};
  },

  viewFor(state, playerId, ctx) {
    const seat = ctx.players.findIndex(player => player.id === playerId);
    return {
      gifts: state.owners.map((owner, gift) => ({
        owner, value: owner < 0 ? null : state.values[gift], steals: state.steals[gift],
      })),
      legal: seat === state.seat && !state.winners.length
        ? legalGifts(state).map(move => move.gift) : [],
      last: state.last,
      winners: state.winners,
    };
  },

  computerMove(state) {
    const legal = legalGifts(state);
    return legal.reduce((best, move) => {
      const value = ({gift}) => state.owners[gift] < 0 ? 0 : state.values[gift];
      return value(move) > value(best) ? move : best;
    });
  },

  randomMove(state, playerId, ctx) {
    const legal = legalGifts(state);
    return legal[Math.floor(ctx.random() * legal.length)];
  },
};
