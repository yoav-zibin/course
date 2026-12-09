"use strict";

const CUBES = [0, 1, 2, 3, 4];
const FACES = [10, 2, 3, 4, 5, 6];
const ROLL = {a: "roll"};
const BANK = {a: "bank"};

function options(state) {
  if (state.done) return [];
  const score = state.scores[state.seat];
  const canBank = state.bank > 0 && !state.data.clearing &&
    state.data.remaining.length < CUBES.length &&
    (score > 0 || state.bank >= 35) &&
    score + state.bank !== state.scores[1 - state.seat];
  return canBank ? [ROLL, BANK] : [ROLL];
}

function resetTurn(state) {
  state.seat = 1 - state.seat;
  if (state.seat === 0) state.round++;
  state.bank = 0;
  state.data = {remaining: CUBES, flash: 0, clearing: false};
}

function rollCubes(state) {
  const data = state.data;
  const ids = data.remaining;
  const faces = ids.map(id => {
    state.seed = (state.seed * 1664525 + 1013904223) >>> 0;
    const face = FACES[Math.floor(state.seed / 4294967296 * FACES.length)];
    return id === 4 && face === 3 ? 0 : face;
  });
  state.roll = faces;
  const last = {kind: "score", seat: state.seat, points: 0, dice: ids, kept: []};
  state.last = last;

  if (data.clearing && data.flash && faces.includes(data.flash)) {
    last.kind = "repeat";
    last.face = data.flash;
    return;
  }

  if (faces.length === CUBES.length && faces.every(face => face === faces[0])) {
    const face = faces[0];
    last.kind = face === 6 ? "instant" : face === 10 ? "supernova" : "train";
    last.kept = ids;
    if (face === 6 || face === 10) {
      state.done = true;
      state.winner = face === 6 ? state.seat : 1 - state.seat;
      state.bank = 0;
      return;
    }
    last.points = 100 * face;
    state.bank += last.points;
    state.data = {remaining: CUBES, flash: 0, clearing: true};
    return;
  }

  const sun = faces.indexOf(0);
  const groups = FACES.map(face => ({
    face,
    indices: faces.flatMap((value, index) => value === face ? [index] : []),
  }));
  // The automated Sun uses the highest available pair, or scores 10 on its own.
  const pair = sun < 0 ? null : groups.filter(group => group.indices.length >= 2)
    .sort((a, b) => b.face - a.face)[0];
  const triple = pair || groups.find(group => group.indices.length >= 3);
  const kept = new Set();
  if (triple) {
    const members = pair ? [...pair.indices.slice(0, 2), sun] : triple.indices.slice(0, 3);
    members.forEach(index => kept.add(index));
    last.kind = "flash";
    last.face = triple.face;
    last.points = triple.face * 10;
  }
  faces.forEach((face, index) => {
    if (kept.has(index) || face === triple?.face) return;
    if (face === 5 || face === 10 || face === 0) {
      last.points += face || 10;
      kept.add(index);
    }
  });

  if (last.points === 0) {
    last.kind = ids.length === CUBES.length ? "wreck" : "bust";
    last.points = state.bank;
    resetTurn(state);
    return;
  }

  last.kept = ids.filter((id, index) => kept.has(index));
  const remaining = ids.filter((id, index) => !kept.has(index));
  state.bank += last.points;
  state.data = {
    remaining: remaining.length ? remaining : CUBES,
    flash: triple?.face || 0,
    clearing: Boolean(triple) || remaining.length === 0,
  };
}

function settle(state, ctx) {
  const humans = ctx.players.filter(player => player.kind === "human" && player.active !== false);
  const winner = ctx.players[state.winner];
  if (humans.includes(winner)) {
    return Object.fromEntries(humans.map(player => [player.id, player === winner ? ctx.pot : 0]));
  }
  return Object.fromEntries(humans.map((player, index) => [
    player.id, Math.floor(ctx.pot / humans.length) + (index < ctx.pot % humans.length ? 1 : 0),
  ]));
}

const game = {
  newMatch(ctx) {
    return {
      state: {
        seat: 0, round: 1, scores: [0, 0], seed: Math.floor(ctx.random() * 4294967296),
        roll: [], bank: 0, done: false, winner: null,
        data: {remaining: CUBES, flash: 0, clearing: false},
      },
      turn: [ctx.players[0].id],
    };
  },

  applyMove(state, playerId, move, ctx) {
    if (ctx.players[state.seat].id !== playerId ||
        !options(state).some(option => JSON.stringify(option) === JSON.stringify(move))) {
      throw new InvalidMove("Choose a legal move.");
    }

    const next = JSON.parse(JSON.stringify(state));
    if (move.a === "bank") {
      const seat = next.seat;
      next.scores[seat] += next.bank;
      next.last = {kind: "bank", seat, points: next.bank, dice: [], kept: []};
      next.roll = [];
      if (next.scores[seat] >= 300) {
        next.bank = 0;
        next.done = true;
        next.winner = seat;
      } else {
        resetTurn(next);
      }
    } else {
      rollCubes(next);
    }

    if (!next.done) return {state: next, turn: [ctx.players[next.seat].id]};
    return {
      state: next,
      turn: null,
      payouts: settle(next, ctx),
      outcome: {kind: "win", winner_ids: [ctx.players[next.winner].id]},
    };
  },

  viewFor(state, playerId, ctx) {
    const {seed, ...view} = state;
    return {...view, actions: ctx.players[state.seat].id === playerId ? options(state) : []};
  },

  randomMove(state, playerId, ctx) {
    const moves = options(state);
    return moves[Math.floor(ctx.random() * moves.length)];
  },

  computerMove(state, playerId, ctx) {
    if (state.bank >= 40 && options(state).includes(BANK)) return BANK;
    return game.randomMove(state, playerId, ctx);
  },
};
