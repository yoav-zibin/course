"use strict";

const ROUNDS = 8;
const FACES = [0, 1, 2, 3, 4, 5];
const STAKES = [1, 2, 3];

function legalBets(state) {
  if (state.done) return [];
  return FACES.flatMap(n => STAKES.map(w => ({a: "bet", n, w})));
}

function payouts(state, ctx) {
  const humans = ctx.players.filter(player => player.kind === "human" && player.active !== false);
  if (!humans.length) return {};
  const winner = ctx.players[state.winner];
  if (humans.includes(winner)) {
    return Object.fromEntries(humans.map(player => [player.id, player === winner ? ctx.pot : 0]));
  }
  const share = Math.floor(ctx.pot / humans.length);
  const remainder = ctx.pot % humans.length;
  return Object.fromEntries(humans.map((player, i) => [player.id, share + Number(i < remainder)]));
}

const game = {
  newMatch(ctx) {
    return {
      state: {seat: 0, round: 1, scores: [20, 20], roll: [], choice: [], net: 0, done: false, winner: null},
      turn: [ctx.players[0].id],
    };
  },

  applyMove(state, id, move, ctx) {
    if (state.done || ctx.players[state.seat].id !== id ||
        !move || Object.keys(move).sort().join(",") !== "a,n,w" ||
        move.a !== "bet" || !FACES.includes(move.n) || !STAKES.includes(move.w)) {
      throw new InvalidMove("Choose a legal move.");
    }
    // The platform seeds each accepted move independently and reproduces it on replay.
    const face = 1 + Math.floor(ctx.random() * 6);
    const net = (face === move.n + 1 ? 4 : -1) * move.w;
    const scores = [...state.scores];
    scores[state.seat] += net;
    const seat = 1 - state.seat;
    const done = state.seat === 1 && state.round === ROUNDS;
    const round = state.round + Number(seat === 0 && !done);
    const winner = done && scores[0] !== scores[1] ? Number(scores[1] > scores[0]) : null;
    const next = {seat, round, scores, roll: [face], choice: [move.n, move.w], net, done, winner};
    if (!done) return {state: next, turn: [ctx.players[seat].id]};
    const outcome = winner === null ? {kind: "draw"} : {kind: "win", winner_ids: [ctx.players[winner].id]};
    return {state: next, turn: null, payouts: payouts(next, ctx), outcome};
  },

  viewFor(state, id, ctx) {
    return {...state, actions: ctx.players[state.seat].id === id ? legalBets(state) : []};
  },

  randomMove(state, id, ctx) {
    const bets = legalBets(state);
    return bets[Math.floor(ctx.random() * bets.length)];
  },

  computerMove(state, id, ctx) {
    return game.randomMove(state, id, ctx);
  },
};
