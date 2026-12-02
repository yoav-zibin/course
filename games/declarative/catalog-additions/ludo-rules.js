function roll(ctx) {
  return 1 + Math.floor(ctx.random() * 6);
}

function destination(step, die) {
  return step === -1 ? 0 : step + die;
}

function legal(state) {
  const pawns = state.pawns[state.turn];
  const moves = [];
  for (let pawn = 0; pawn < pawns.length; pawn++) {
    const step = pawns[pawn];
    const end = destination(step, state.die);
    if ((step === -1 && state.die !== 6) || end > finish) continue;
    const isSafe = end <= 50 && safe.has(trackIndex(state.sides[state.turn], end));
    if (isSafe || end === finish || !pawns.includes(end)) moves.push({pawn});
  }
  return moves.length ? moves : [{pawn: -1}];
}

function captured(state, end) {
  if (end > 50) return null;
  const cell = trackIndex(state.sides[state.turn], end);
  if (safe.has(cell)) return null;
  for (let seat = 0; seat < state.pawns.length; seat++) {
    if (seat === state.turn) continue;
    const pawn = state.pawns[seat].findIndex(step =>
      step >= 0 && step <= 50 && trackIndex(state.sides[seat], step) === cell);
    if (pawn >= 0) return {seat, pawn};
  }
  return null;
}

const game = {
  newMatch(ctx) {
    const count = ctx.players.length;
    const sides = count === 2 ? [0, 2] : Array.from({length: count}, (_, index) => index);
    return result({sides, pawns: sides.map(() => [-1, -1, -1, -1]), turn: 0, die: roll(ctx), winner: null}, ctx);
  },
  applyMove(state, id, move, ctx) {
    if (!canAct(state, id, ctx) || !legal(state).some(option => option.pawn === move.pawn)) {
      throw new InvalidMove('Illegal move');
    }
    const pawns = state.pawns.map(row => row.slice());
    const seat = state.turn;
    if (move.pawn >= 0) {
      const end = destination(pawns[seat][move.pawn], state.die);
      const capture = captured(state, end);
      if (capture) pawns[capture.seat][capture.pawn] = -1;
      pawns[seat][move.pawn] = end;
    }
    if (pawns[seat].every(step => step === finish)) {
      return result({...state, pawns, winner: seat}, ctx);
    }
    const turn = state.die === 6 ? seat : (seat + 1) % pawns.length;
    return result({...state, pawns, turn, die: roll(ctx)}, ctx);
  },
  viewFor(state, id, ctx) {
    return {...state, legal: canAct(state, id, ctx) ? legal(state) : []};
  },
  randomMove(state, id, ctx) {
    return randomOption(legal(state), ctx);
  },
  computerMove(state) {
    const pawns = state.pawns[state.turn];
    function priority({pawn}) {
      if (pawn < 0) return 0;
      const start = pawns[pawn];
      const end = destination(start, state.die);
      if (end === finish) return 110;
      if (captured(state, end)) return 105;
      if (start === -1) return 72;
      return end;
    }
    return legal(state).sort((first, second) => priority(second) - priority(first))[0];
  },
};
