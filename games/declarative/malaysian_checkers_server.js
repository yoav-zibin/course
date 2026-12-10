"use strict";
const N = 8, HOME = 3, BUDGET = 200;
const MEN_BACK = true, KING_MODE = "fly", MAX_RULE = null;
const PROMO = "stay", MEN_CAPTURE_KINGS = true;
const KING_PRIORITY = false, MEN_8DIR = false;
const START = [0, 3, 0, 3, 0, 3, 0, 3, 3, 0, 3, 0, 3, 0, 3, 0, 0, 3, 0, 3, 0, 3, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0];

// The original occupied square is the checker identity throughout the match.
function pieceIds(board) { return board.map((piece, square) => piece ? square : null); }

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

const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
function owner(v) { return v === 0 ? -1 : (v <= 2 ? 0 : 1); }
function isKing(v) { return v === 2 || v === 4; }
function fwd(seat) { return seat === 0 ? -1 : 1; }
function promoRow(seat) { return seat === 0 ? 0 : N - 1; }
function inside(r, c) { return r >= 0 && r < N && c >= 0 && c < N; }

function captureOptions(board, pos, origin, kind, seat, captured) {
  const out = [];
  const r = (pos / N) | 0, c = pos % N;
  const occ = (i) => board[i] !== 0 && i !== origin && i !== pos;
  if (kind === "man" || KING_MODE === "step") {
    let dirs;
    if (kind === "king") dirs = DIAG;
    else if (MEN_8DIR) dirs = DIAG.concat(ORTHO);
    else if (MEN_BACK) dirs = DIAG;
    else dirs = DIAG.filter(([dr]) => dr === fwd(seat));
    for (const [dr, dc] of dirs) {
      const r1 = r + dr, c1 = c + dc, r2 = r + 2 * dr, c2 = c + 2 * dc;
      if (!inside(r2, c2)) continue;
      const vi = r1 * N + c1, li = r2 * N + c2;
      const v = board[vi];
      if (v === 0 || owner(v) === seat || captured.has(vi)) continue;
      if (kind === "man" && isKing(v) && !MEN_CAPTURE_KINGS) continue;
      if (occ(li)) continue;
      out.push({ victim: vi, land: li });
    }
  } else {
    for (const [dr, dc] of DIAG) {
      let r1 = r + dr, c1 = c + dc;
      while (inside(r1, c1) && !occ(r1 * N + c1)) { r1 += dr; c1 += dc; }
      if (!inside(r1, c1)) continue;
      const vi = r1 * N + c1;
      const v = board[vi];
      if (owner(v) === seat || captured.has(vi)) continue;
      let r2 = r1 + dr, c2 = c1 + dc;
      while (inside(r2, c2) && !occ(r2 * N + c2)) {
        out.push({ victim: vi, land: r2 * N + c2 });
        r2 += dr; c2 += dc;
      }
    }
  }
  return out;
}
function extendCaptures(board, origin, pos, kind, seat, captured, path, out) {
  const opts = captureOptions(board, pos, origin, kind, seat, captured);
  if (opts.length === 0) {
    if (path.length > 1) out.push({ path: path.slice(), captured: Array.from(captured) });
    return;
  }
  for (const o of opts) {
    captured.add(o.victim);
    path.push(o.land);
    let k2 = kind;
    if (kind === "man" && PROMO === "king" && ((o.land / N) | 0) === promoRow(seat)) k2 = "king";
    extendCaptures(board, origin, o.land, k2, seat, captured, path, out);
    path.pop();
    captured.delete(o.victim);
  }
}
function allCaptures(state) {
  const board = state.board, seat = state.seat, out = [];
  for (let i = 0; i < board.length; i++) {
    if (owner(board[i]) !== seat) continue;
    extendCaptures(board, i, i, isKing(board[i]) ? "king" : "man", seat, new Set(), [i], out);
  }
  if (out.length === 0) return [];
  let seqs = out;
  if (KING_PRIORITY) {
    const ks = seqs.filter((s) => isKing(board[s.path[0]]));
    if (ks.length) seqs = ks;
  }
  if (MAX_RULE === "count" || MAX_RULE === "count_kings") {
    const mx = Math.max.apply(null, seqs.map((s) => s.captured.length));
    seqs = seqs.filter((s) => s.captured.length === mx);
    if (MAX_RULE === "count_kings") {
      const kc = (s) => s.captured.filter((ci) => isKing(board[ci])).length;
      const mk = Math.max.apply(null, seqs.map(kc));
      seqs = seqs.filter((s) => kc(s) === mk);
    }
  } else if (MAX_RULE === "value") {
    const val = (s) => s.captured.reduce((a, ci) => a + (isKing(board[ci]) ? 3 : 1), 0);
    const mx = Math.max.apply(null, seqs.map(val));
    seqs = seqs.filter((s) => val(s) === mx);
  }
  return seqs.map((s) => ({ path: s.path }));
}
function quietMoves(state) {
  const board = state.board, seat = state.seat, out = [];
  for (let i = 0; i < board.length; i++) {
    if (owner(board[i]) !== seat) continue;
    const r = (i / N) | 0, c = i % N, v = board[i];
    if (!isKing(v)) {
      for (const [dr, dc] of DIAG) {
        if (dr !== fwd(seat)) continue;
        const r1 = r + dr, c1 = c + dc;
        if (inside(r1, c1) && board[r1 * N + c1] === 0) out.push({ path: [i, r1 * N + c1] });
      }
    } else if (KING_MODE === "step") {
      for (const [dr, dc] of DIAG) {
        const r1 = r + dr, c1 = c + dc;
        if (inside(r1, c1) && board[r1 * N + c1] === 0) out.push({ path: [i, r1 * N + c1] });
      }
    } else {
      for (const [dr, dc] of DIAG) {
        let r1 = r + dr, c1 = c + dc;
        while (inside(r1, c1) && board[r1 * N + c1] === 0) {
          out.push({ path: [i, r1 * N + c1] });
          r1 += dr; c1 += dc;
        }
      }
    }
  }
  return out;
}
function legalMoves(state) {
  if (state.over) return [];
  const caps = allCaptures(state);
  return caps.length ? caps : quietMoves(state);
}
function samePath(a, b) {
  return Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]);
}
const game = {
  newMatch(ctx) {
    return { state: { board: START.slice(), piece_ids: pieceIds(START), last_move: null, seat: 0, winner: null, over: false, draw: false, plies: 0 }, turn: [ctx.players[0].id] };
  },
  applyMove(state, playerId, move, ctx) {
    if (state.over) throw new InvalidMove("the game is over");
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    if (seat !== state.seat) throw new InvalidMove("it is not your turn");
    if (!move || typeof move !== "object" || !Array.isArray(move.path)) throw new InvalidMove("that move is not allowed");
    const found = legalMoves(state).find((m) => samePath(m.path, move.path));
    if (!found) throw new InvalidMove("that move is not allowed");
    const path = found.path;
    const board = state.board.slice();
    const piece = board[path[0]];
    const piece_ids = (state.piece_ids || pieceIds(board)).slice();
    const checkerId = piece_ids[path[0]];
    const captured = [];
    board[path[0]] = 0;
    piece_ids[path[0]] = null;
    for (let s = 0; s + 1 < path.length; s++) {
      const a = path[s], b = path[s + 1];
      const ar = (a / N) | 0, ac = a % N, br = (b / N) | 0, bc = b % N;
      const dr = Math.sign(br - ar), dc = Math.sign(bc - ac);
      let r = ar + dr, c = ac + dc;
      while (r !== br || c !== bc) {
        const i = r * N + c;
        if (board[i] !== 0 && owner(board[i]) !== seat) {
          captured.push(i);
          board[i] = 0;
          piece_ids[i] = null;
        }
        r += dr; c += dc;
      }
    }
    let newPiece = piece;
    if (!isKing(piece)) {
      let promoted = false;
      if (PROMO === "king") promoted = path.slice(1).some((sq) => ((sq / N) | 0) === promoRow(seat));
      else promoted = ((path[path.length - 1] / N) | 0) === promoRow(seat);
      if (promoted) newPiece = seat === 0 ? 2 : 4;
    }
    const landing = path[path.length - 1];
    board[landing] = newPiece;
    piece_ids[landing] = checkerId;
    const last_move = {path, captured, promoted: piece !== newPiece};
    const plies = state.plies + 1;
    const next = { board, piece_ids, last_move, seat: 1 - seat, winner: null, over: false, draw: false, plies };
    if (legalMoves(next).length === 0) {
      next.over = true; next.winner = seat;
      return { state: next, turn: null, payouts: settle(playerId, ctx) };
    }
    if (plies >= BUDGET) {
      next.over = true; next.draw = true;
      return { state: next, turn: null, payouts: settle(null, ctx) };
    }
    return { state: next, turn: [ctx.players[next.seat].id] };
  },
  computerMove(state, playerId, ctx) {
    const legal = legalMoves(state);
    let best = legal[0], bestScore = -Infinity;
    for (const m of legal) {
      let score = hashStr(JSON.stringify(m.path) + "|" + playerId) % 13 + (m.path.length - 2) * 100;
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  },
  randomMove(state, playerId, ctx) {
    const legal = legalMoves(state);
    return legal[Math.floor(ctx.random() * legal.length)];
  },
  viewFor(state, playerId, ctx) {
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    return {
      board: state.board,
      piece_ids: state.piece_ids || pieceIds(state.board),
      last_move: state.last_move ?? null,
      seat: state.seat,
      your_seat: seat,
      winner: state.winner,
      winner_name: state.winner === null ? null : ctx.players[state.winner].display_name,
      over: state.over,
      draw: state.draw,
      plies_left: BUDGET - state.plies,
      options: legalMoves(state),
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
