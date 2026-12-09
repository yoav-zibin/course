const SIDE = 5;
const CELLS = SIDE * SIDE;
const CORNERS = [0, 24, 4, 20];
const TURN_LIMIT = 144;

function neighbors(cell) {
  const row = Math.floor(cell / SIDE);
  const col = cell % SIDE;
  return [
    row > 0 ? cell - SIDE : null,
    col < SIDE - 1 ? cell + 1 : null,
    row < SIDE - 1 ? cell + SIDE : null,
    col > 0 ? cell - 1 : null,
  ];
}

function edge(a, b) {
  return Math.min(a, b) * CELLS + Math.max(a, b);
}

function makeMaze(random) {
  const walk = [12];
  const visited = new Set(walk);
  const passages = [];
  while (walk.length) {
    const cell = walk[walk.length - 1];
    const choices = neighbors(cell).filter(n => n !== null && !visited.has(n));
    if (!choices.length) {
      walk.pop();
      continue;
    }
    const next = choices[Math.floor(random() * choices.length)];
    visited.add(next);
    walk.push(next);
    passages.push(edge(cell, next));
  }
  return passages;
}

function target(state, seat) {
  return state.returning[seat] ? CORNERS[seat] : 12;
}

function steps(state) {
  return neighbors(state.positions[state.seat]).filter(cell => cell !== null);
}

function finish(state, winner, ctx) {
  state.over = true;
  state.winner = winner;
  const humans = ctx.players.filter(player => player.kind === "human" && player.active !== false);
  const winnerId = winner === null ? null : ctx.players[winner].id;
  const paid = humans.some(p => p.id === winnerId)
    ? humans.filter(p => p.id === winnerId) : humans;
  const payouts = Object.fromEntries(paid.map((p, i) =>
    [p.id, Math.floor(ctx.pot / paid.length) + Number(i < ctx.pot % paid.length)]));
  const outcome = winner === null ? {kind: "draw"} : {kind: "win", winner_ids: [winnerId]};
  return {state, turn: null, payouts, outcome};
}

// Unexplored edges are possible routes, and
// a wall discovered in an earlier turn stays visible to all players.
function routeStep(state) {
  const start = state.positions[state.seat];
  const destination = target(state, state.seat);
  const queue = [{cell: start, first: null}];
  const visited = new Set([start]);
  for (let i = 0; i < queue.length; i++) {
    const {cell, first} = queue[i];
    for (const next of neighbors(cell)) {
      if (next === null || visited.has(next) || state.walls.includes(edge(cell, next))) continue;
      const firstStep = first ?? next;
      if (next === destination) return firstStep;
      visited.add(next);
      queue.push({cell: next, first: firstStep});
    }
  }
  throw new Error("The maze has no route to the destination");
}

const game = {
  newMatch(ctx) {
    const n = ctx.players.length;
    const state = {
      passages: makeMaze(ctx.random), walls: [], open: [],
      positions: CORNERS.slice(0, n), returning: Array(n).fill(false),
      seat: 0, moves: 0, last: null, over: false, winner: null,
    };
    return {state, turn: [ctx.players[0].id]};
  },

  applyMove(state, playerId, move, ctx) {
    const seat = state.seat;
    if (state.over || ctx.players[seat].id !== playerId || !steps(state).includes(move.cell) ||
        state.walls.includes(edge(state.positions[seat], move.cell))) {
      throw new InvalidMove("Choose a neighboring square.");
    }
    const from = state.positions[seat];
    const path = edge(from, move.cell);
    const open = state.passages.includes(path);
    const next = {...state, moves: state.moves + 1, positions: [...state.positions],
      returning: [...state.returning], last: {seat, from, to: move.cell, open}};
    if (open) {
      if (!state.open.includes(path)) next.open = [...state.open, path];
      next.positions[seat] = move.cell;
      if (move.cell === target(state, seat)) {
        if (state.returning[seat]) return finish(next, seat, ctx);
        next.returning[seat] = true;
      }
    } else if (!state.walls.includes(path)) {
      next.walls = [...state.walls, path];
    }
    if (next.moves === TURN_LIMIT) return finish(next, null, ctx);
    next.seat = (seat + 1) % ctx.players.length;
    return {state: next, turn: [ctx.players[next.seat].id]};
  },

  viewFor(state, playerId, ctx) {
    const {passages, ...visible} = state;
    const here = state.positions[state.seat];
    const legal = !state.over && ctx.players[state.seat].id === playerId
      ? steps(state).filter(cell => !state.walls.includes(edge(here, cell))) : [];
    return {...visible, legal};
  },

  computerMove(state) {
    return {cell: routeStep(state)};
  },

  randomMove(state, playerId, ctx) {
    const here = state.positions[state.seat];
    const legal = steps(state).filter(cell => !state.walls.includes(edge(here, cell)));
    return {cell: legal[Math.floor(ctx.random() * legal.length)]};
  },
};
