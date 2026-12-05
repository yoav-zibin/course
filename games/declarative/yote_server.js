const ROWS = 5, COLS = 6, N = 30, BUDGET = 300;
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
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
function legalMoves(state) {
  if (state.over) return [];
  const seat = state.seat;
  const mine = seat + 1;
  const foe = 2 - seat;
  const board = state.board;
  const moves = [];
  if (state.hand[seat] > 0) {
    for (let cell = 0; cell < N; cell++) if (board[cell] === 0) moves.push({ place: cell });
  }
  for (let f = 0; f < N; f++) {
    if (board[f] !== mine) continue;
    const r = Math.floor(f / COLS), c = f % COLS;
    for (const [dr, dc] of DIRS) {
      const r1 = r + dr, c1 = c + dc;
      if (r1 < 0 || r1 >= ROWS || c1 < 0 || c1 >= COLS) continue;
      const mid = r1 * COLS + c1;
      if (board[mid] === 0) {
        moves.push({ from: f, to: mid });
      } else if (board[mid] === foe) {
        const r2 = r + 2 * dr, c2 = c + 2 * dc;
        if (r2 < 0 || r2 >= ROWS || c2 < 0 || c2 >= COLS) continue;
        const to = r2 * COLS + c2;
        if (board[to] !== 0) continue;
        const others = [];
        for (let i = 0; i < N; i++) if (board[i] === foe && i !== mid) others.push(i);
        if (others.length) for (const rem of others) moves.push({ from: f, to, remove: rem });
        else moves.push({ from: f, to });
      }
    }
  }
  return moves;
}
function sameMove(a, b) {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (ka.length !== kb.length) return false;
  return ka.every((k) => a[k] === b[k]);
}
const game = {
  newMatch(ctx) {
    return {
      state: { board: Array(N).fill(0), hand: [12, 12], seat: 0, winner: null, over: false, draw: false, plies: 0 },
      turn: [ctx.players[0].id]
    };
  },
  viewFor(state, playerId, ctx) {
    const yourSeat = ctx.players.findIndex((p) => p.id === playerId);
    return {
      board: state.board,
      hand: state.hand,
      seat: state.seat,
      your_seat: yourSeat,
      winner: state.winner,
      winner_name: state.winner === null ? null : ctx.players[state.winner].display_name,
      over: state.over,
      draw: state.draw,
      plies_left: BUDGET - state.plies,
      options: legalMoves(state),
      ...(state.last_move ? {last_move: state.last_move} : {})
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
    const mine = seat + 1;
    st.plies = state.plies + 1;
    st.last_move = move;
    if ("place" in move) {
      st.board[move.place] = mine;
      st.hand[seat] -= 1;
    } else {
      const f = move.from, t = move.to;
      st.board[f] = 0;
      st.board[t] = mine;
      const fr = Math.floor(f / COLS), fc = f % COLS;
      const tr = Math.floor(t / COLS), tc = t % COLS;
      if (Math.abs(fr - tr) + Math.abs(fc - tc) === 2) {
        const mid = ((fr + tr) / 2) * COLS + (fc + tc) / 2;
        st.board[mid] = 0;
        if ("remove" in move) st.board[move.remove] = 0;
      }
    }
    const nxt = 1 - seat;
    st.seat = nxt;
    if (!legalMoves(st).length) {
      st.over = true;
      st.winner = seat;
      return { state: st, turn: null, payouts: settle(ctx.players[seat].id, ctx) };
    }
    if (st.plies >= BUDGET) {
      st.over = true;
      st.draw = true;
      return { state: st, turn: null, payouts: settle(null, ctx) };
    }
    return { state: st, turn: [ctx.players[nxt].id] };
  },
  computerMove(state, playerId, ctx) {
    const opts = legalMoves(state);
    const caps = opts.filter((o) => "remove" in o || ("from" in o && Math.abs(o.from - o.to) === 2 * COLS || ("from" in o && Math.abs(o.from - o.to) === 2)));
    const pool = caps.length ? caps : opts;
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
