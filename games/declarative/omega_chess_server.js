"use strict";
const BUDGET = 160;
const START = ["w", "#", "#", "#", "#", "#", "#", "#", "#", "#", "#", "w", "#", "c", "r", "n", "b", "q", "k", "b", "n", "r", "c", "#", "#", "p", "p", "p", "p", "p", "p", "p", "p", "p", "p", "#", "#", ".", ".", ".", ".", ".", ".", ".", ".", ".", ".", "#", "#", ".", ".", ".", ".", ".", ".", ".", ".", ".", ".", "#", "#", ".", ".", ".", ".", ".", ".", ".", ".", ".", ".", "#", "#", ".", ".", ".", ".", ".", ".", ".", ".", ".", ".", "#", "#", ".", ".", ".", ".", ".", ".", ".", ".", ".", ".", "#", "#", ".", ".", ".", ".", ".", ".", ".", ".", ".", ".", "#", "#", "P", "P", "P", "P", "P", "P", "P", "P", "P", "P", "#", "#", "C", "R", "N", "B", "Q", "K", "B", "N", "R", "C", "#", "W", "#", "#", "#", "#", "#", "#", "#", "#", "#", "#", "W"];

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
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) { h = ((h * 31) + s.charCodeAt(i)) >>> 0; } return h; }

const VAL = { P: 100, N: 300, B: 320, R: 500, Q: 900, C: 450, W: 300, K: 0 };
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const CLEAP = [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [2, -2], [-2, 2], [-2, -2]];
const CAMEL = [[1, 3], [3, 1], [-1, 3], [-3, 1], [1, -3], [3, -1], [-1, -3], [-3, -1]];
function rc(i) { return [ (i / 12) | 0, i % 12 ]; }
function idx(r, c) { return r * 12 + c; }
function onboard(r, c) {
  if (r === 0 || r === 11) return c === 0 || c === 11;
  return r >= 1 && r <= 10 && c >= 1 && c <= 10;
}
function seatOf(p) { return (p === "." || p === "#") ? -1 : (p === p.toUpperCase() ? 0 : 1); }
function typeOf(p) { return p.toUpperCase(); }
function kingSq(board, seat) { return board.indexOf(seat === 0 ? "K" : "k"); }
function material(board, seat) {
  let s = 0;
  for (const p of board) if (seatOf(p) === seat) s += VAL[typeOf(p)] || 0;
  return s;
}
function attacked(board, sq, by) {
  const [r, c] = rc(sq);
  for (const [group, types] of [[ORTHO, "RQ"], [DIAG, "BQ"]]) {
    for (const [dr, dc] of group) {
      let rr = r + dr, cc = c + dc;
      while (onboard(rr, cc)) {
        const p = board[idx(rr, cc)];
        if (p !== ".") {
          if (seatOf(p) === by && types.includes(typeOf(p))) return true;
          break;
        }
        rr += dr; cc += dc;
      }
    }
  }
  const leapers = [[KNIGHT, "N"], [CLEAP.concat(D8), "C"], [CAMEL.concat(DIAG), "W"], [D8, "K"]];
  for (const [steps, t] of leapers) {
    for (const [dr, dc] of steps) {
      const rr = r + dr, cc = c + dc;
      if (onboard(rr, cc) && board[idx(rr, cc)] === (by === 0 ? t : t.toLowerCase())) return true;
    }
  }
  const fwd = by === 0 ? 1 : -1;
  for (const dc of [-1, 1]) {
    const rr = r + fwd, cc = c + dc;
    if (onboard(rr, cc) && board[idx(rr, cc)] === (by === 0 ? "P" : "p")) return true;
  }
  return false;
}
function pseudoMoves(board, seat) {
  const out = [];
  const enemy = 1 - seat;
  const push = (from, to, promo) => out.push({ from, to, promo: promo || "" });
  for (let i = 0; i < 144; i++) {
    const p = board[i];
    if (seatOf(p) !== seat) continue;
    const t = typeOf(p);
    const [r, c] = rc(i);
    if (t === "P") {
      const dir = seat === 0 ? -1 : 1;
      const home = seat === 0 ? 9 : 2;
      const last = seat === 0 ? 1 : 10;
      const r1 = r + dir;
      if (onboard(r1, c) && board[idx(r1, c)] === ".") {
        const j = idx(r1, c);
        if (r1 === last) { for (const pr of ["Q", "R", "B", "N", "C", "W"]) push(i, j, pr); }
        else push(i, j);
        const r2 = r + 2 * dir;
        if (r === home && onboard(r2, c) && board[idx(r2, c)] === ".") push(i, idx(r2, c));
      }
      for (const dc of [-1, 1]) {
        const rr = r + dir, cc = c + dc;
        if (!onboard(rr, cc)) continue;
        const j = idx(rr, cc);
        if (seatOf(board[j]) === enemy) {
          if (rr === last) { for (const pr of ["Q", "R", "B", "N", "C", "W"]) push(i, j, pr); }
          else push(i, j);
        }
      }
    } else if (t === "N" || t === "K" || t === "C" || t === "W") {
      const steps = t === "N" ? KNIGHT : t === "K" ? D8 : t === "C" ? D8.concat(CLEAP) : DIAG.concat(CAMEL);
      for (const [dr, dc] of steps) {
        const rr = r + dr, cc = c + dc;
        if (!onboard(rr, cc)) continue;
        const j = idx(rr, cc);
        if (seatOf(board[j]) !== seat) push(i, j);
      }
    } else {
      const groups = [];
      if (t === "B" || t === "Q") groups.push(DIAG);
      if (t === "R" || t === "Q") groups.push(ORTHO);
      for (const group of groups) {
        for (const [dr, dc] of group) {
          let rr = r + dr, cc = c + dc;
          while (onboard(rr, cc)) {
            const j = idx(rr, cc);
            const target = board[j];
            if (target === ".") push(i, j);
            else { if (seatOf(target) === enemy) push(i, j); break; }
            rr += dr; cc += dc;
          }
        }
      }
    }
  }
  return out;
}
function applyOn(board, seat, move) {
  const b = board.slice();
  const piece = b[move.from];
  b[move.from] = ".";
  let placed = piece;
  if (move.promo) placed = seat === 0 ? move.promo : move.promo.toLowerCase();
  b[move.to] = placed;
  return b;
}
function legalMoves(state) {
  if (state.over) return [];
  const seat = state.seat;
  const enemyKing = kingSq(state.board, 1 - seat);
  return pseudoMoves(state.board, seat).filter((m) => {
    if (m.to === enemyKing) return false;
    const nb = applyOn(state.board, seat, m);
    const k = kingSq(nb, seat);
    return k >= 0 && !attacked(nb, k, 1 - seat);
  });
}

const game = {
  newMatch(ctx) {
    const state = { board: START.slice(), seat: 0, winner: null, over: false, draw: false, plies: 0 };
    return { state, turn: [ctx.players[0].id] };
  },
  applyMove(state, playerId, move, ctx) {
    if (state.over) throw new InvalidMove("the game is over");
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    if (seat !== state.seat) throw new InvalidMove("it is not your turn");
    if (!move || typeof move !== "object") throw new InvalidMove("that move is not allowed");
    const found = legalMoves(state).find((m) =>
      m.from === move.from && m.to === move.to && (m.promo || "") === (move.promo || ""));
    if (!found) throw new InvalidMove("that move is not allowed");
    const nb = applyOn(state.board, seat, found);
    const opp = 1 - seat;
    const plies = state.plies + 1;
    const next = { board: nb, seat: opp, winner: null, over: false, draw: false, plies, last_move: found };
    if (legalMoves(next).length === 0) {
      next.over = true;
      const k = kingSq(nb, opp);
      if (k >= 0 && attacked(nb, k, seat)) {
        next.winner = seat;
        next.end_reason = "mate";
        return { state: next, turn: null, payouts: settle(playerId, ctx) };
      }
      next.draw = true;
      next.end_reason = "stalemate";
      return { state: next, turn: null, payouts: settle(null, ctx) };
    }
    let total = 0;
    for (const p of nb) if (p !== "." && p !== "#") total++;
    if (total === 2 || plies >= BUDGET) {
      next.over = true; next.draw = true;
      next.end_reason = total === 2 ? "bare_kings" : "move_limit";
      return { state: next, turn: null, payouts: settle(null, ctx) };
    }
    return { state: next, turn: [ctx.players[opp].id] };
  },
  computerMove(state, playerId, ctx) {
    const legal = legalMoves(state);
    const seat = state.seat;
    let best = legal[0] ?? null, bestScore = -Infinity;
    for (const m of legal) {
      const nb = applyOn(state.board, seat, m);
      const score = (material(nb, seat) - material(nb, 1 - seat)) * 2 + (hashStr(JSON.stringify(nb) + "|" + playerId) % 13);
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  },
  randomMove(state, playerId, ctx) {
    const legal = legalMoves(state);
    return legal[Math.floor(ctx.random() * legal.length)] ?? null;
  },
  viewFor(state, playerId, ctx) {
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    const king = kingSq(state.board, state.seat);
    return {
      board: state.board,
      seat: state.seat,
      your_seat: seat,
      winner: state.winner,
      winner_name: state.winner === null ? null : ctx.players[state.winner].display_name,
      over: state.over,
      draw: state.draw,
      plies_left: BUDGET - state.plies,
      options: legalMoves(state),
      ...(state.last_move ? { last_move: state.last_move } : {}),
      ...(state.end_reason ? { end_reason: state.end_reason } : {}),
      check: king >= 0 && attacked(state.board, king, 1 - state.seat) ? king : null,
    };
  },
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
