
const BUDGET = 120;
const POT = 24;
const DIRS8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const CHAR = ["a", "b"];
function activeHumans(ctx) { return ctx.players.filter((p) => p.kind === "human" && p.active !== false); }
function settle(winnerId, ctx) {
  const hs = activeHumans(ctx);
  const pot = ctx.pot;
  const out = {};
  if (hs.length === 0) return out;
  if (winnerId && hs.some((p) => p.id === winnerId)) {
    for (const p of hs) out[p.id] = p.id === winnerId ? pot : 0;
    return out;
  }
  const base = Math.floor(pot / hs.length);
  let rem = pot - base * hs.length;
  for (const p of hs) { out[p.id] = base + (rem > 0 ? 1 : 0); if (rem > 0) rem--; }
  return out;
}
function land(cell, dir, power) {
  const r = Math.floor(cell / 7), c = cell % 7;
  const r2 = r + DIRS8[dir][0] * power, c2 = c + DIRS8[dir][1] * power;
  if (r2 >= 0 && r2 < 7 && c2 >= 0 && c2 < 7) return r2 * 7 + c2;
  return -1;
}
function legalMoves(state) {
  if (state.over) return [];
  const ch = CHAR[state.seat];
  const moves = [];
  for (let cell = 0; cell < 49; cell++) {
    const stack = state.cells[cell];
    if (stack && stack[stack.length - 1] === ch) {
      for (let d = 0; d < 8; d++) {
        for (let power = 1; power <= 4; power++) {
          if (land(cell, d, power) >= 0) moves.push({ cell, dir: d, power });
        }
      }
    }
  }
  return moves;
}
function sameMove(a, b) {
  return a.cell === b.cell && a.dir === b.dir && a.power === b.power;
}
const game = {
  newMatch(ctx) {
    const cells = Array(49).fill("");
    for (const cell of [43, 44, 46, 47]) cells[cell] = "a";
    for (const cell of [1, 2, 4, 5]) cells[cell] = "b";
    return {
      state: { cells, potted: [0, 0], seat: 0, winner: null, over: false, draw: false, plies: 0 },
      turn: [ctx.players[0].id]
    };
  },
  viewFor(state, playerId, ctx) {
    const yourSeat = ctx.players.findIndex((p) => p.id === playerId);
    return {
      cells: state.cells,
      potted: state.potted,
      seat: state.seat,
      your_seat: yourSeat,
      winner: state.winner,
      winner_name: state.winner === null ? null : ctx.players[state.winner].display_name,
      over: state.over,
      draw: state.draw,
      plies_left: BUDGET - state.plies,
      ...(state.last_shot ? { last_shot: state.last_shot } : {}),
      options: legalMoves(state)
    };
  },
  applyMove(state, playerId, move, ctx) {
    if (state.over) throw new InvalidMove("the game is over");
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    if (seat !== state.seat) throw new InvalidMove("it is not your turn");
    if (!move || typeof move !== "object" || Array.isArray(move)) throw new InvalidMove("that move is not allowed");
    const legal = legalMoves(state);
    if (!legal.some((m) => sameMove(m, move))) throw new InvalidMove("that move is not allowed");
    const st = JSON.parse(JSON.stringify(state));
    const ch = CHAR[seat];
    st.plies = state.plies + 1;
    const cell = move.cell;
    st.cells[cell] = st.cells[cell].slice(0, -1);
    const dest = land(cell, move.dir, move.power);
    st.last_shot = { from: cell, to: dest, seat, covered: dest !== POT && st.cells[dest].length > 0 };
    if (dest === POT) st.potted[seat] += 1;
    else st.cells[dest] = st.cells[dest] + ch;
    const nxt = 1 - seat;
    st.seat = nxt;
    if (st.potted[seat] >= 4) {
      st.over = true;
      st.winner = seat;
      return { state: st, turn: null, payouts: settle(ctx.players[seat].id, ctx) };
    }
    if (st.plies >= BUDGET) {
      st.over = true;
      if (st.potted[0] !== st.potted[1]) {
        st.winner = st.potted[0] > st.potted[1] ? 0 : 1;
        return { state: st, turn: null, payouts: settle(ctx.players[st.winner].id, ctx) };
      }
      st.draw = true;
      return { state: st, turn: null, payouts: settle(null, ctx) };
    }
    if (legalMoves(st).length === 0) {
      st.seat = seat;
      if (legalMoves(st).length === 0) {
        st.over = true;
        if (st.potted[0] !== st.potted[1]) {
          st.winner = st.potted[0] > st.potted[1] ? 0 : 1;
          return { state: st, turn: null, payouts: settle(ctx.players[st.winner].id, ctx) };
        }
        st.draw = true;
        return { state: st, turn: null, payouts: settle(null, ctx) };
      }
      return { state: st, turn: [ctx.players[seat].id] };
    }
    return { state: st, turn: [ctx.players[nxt].id] };
  },
  computerMove(state, playerId, ctx) {
    const opts = legalMoves(state);
    const pots = opts.filter((o) => land(o.cell, o.dir, o.power) === POT);
    const pool = pots.length ? pots : opts;
    return pool[Math.floor(ctx.random() * pool.length)];
  },
  randomMove(state, playerId, ctx) {
    const opts = legalMoves(state);
    return opts[Math.floor(ctx.random() * opts.length)];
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
