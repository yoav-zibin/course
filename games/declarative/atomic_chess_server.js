"use strict";
const W = 8, H = 8, BUDGET = 300;
const SETUP = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR", RAND960 = false, CASTLING_START = "AHah";
const PAWN_DOUBLE = true, HOME0 = 1, HOME1 = 6;
const PROMO = ["Q", "R", "B", "N"], ROYAL = "both", FORCED_CAPTURE = false;
const STALEMATE_WINS = false, FLAGS = {"atomic": true, "grid": false, "cylinder": false, "mono": false, "koth": false, "threecheck": false, "extinction": false, "horde": false, "racing": false, "krieg": false};
const TYPES0 = "PNBRQK", TYPES1 = "PNBRQK", CENTER_SQS = [27, 28, 35, 36];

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

const VAL = { P: 100, N: 300, B: 320, R: 500, Q: 900, K: 0, A: 650, C: 850, O: 300, F: 150, M: 350, W: 120 };
function row(i) { return (i / W) | 0; }
function col(i) { return i % W; }
function idx(r, c) { return r * W + c; }
function seatOf(p) { return p === "." ? -1 : (p === p.toUpperCase() ? 0 : 1); }
function typeOf(p) { return p.toUpperCase(); }
function wrapC(c) { return FLAGS.cylinder ? ((c % W) + W) % W : c; }
function onBoard(r, c) { return r >= 0 && r < H && (FLAGS.cylinder ? true : (c >= 0 && c < W)); }

function parseSetup(s) {
  const board = new Array(W * H).fill(".");
  const rows = s.split("/");
  for (let ri = 0; ri < rows.length; ri++) {
    const r = H - 1 - ri;
    let c = 0;
    for (const ch of rows[ri]) {
      if (ch >= "0" && ch <= "9") { c += Number(ch); continue; }
      board[idx(r, c)] = ch;
      c++;
    }
  }
  return board;
}
function arrangement960(id) {
  let n = id;
  const files = new Array(8).fill("");
  const light = [1, 3, 5, 7], dark = [0, 2, 4, 6];
  files[light[n % 4]] = "B"; n = (n / 4) | 0;
  files[dark[n % 4]] = "B"; n = (n / 4) | 0;
  const free = () => files.map((v, i) => (v === "" ? i : -1)).filter((i) => i >= 0);
  files[free()[n % 6]] = "Q"; n = (n / 6) | 0;
  const pairs = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]];
  const f5 = free();
  files[f5[pairs[n][0]]] = "N";
  files[f5[pairs[n][1]]] = "N";
  const f3 = free();
  files[f3[0]] = "R"; files[f3[1]] = "K"; files[f3[2]] = "R";
  return files;
}
function startPosition(ctx) {
  if (!RAND960) return { board: parseSetup(SETUP), castling: CASTLING_START };
  const id = Math.floor(ctx.random() * 960);
  const files = arrangement960(id);
  let back = "", rights = "";
  for (let c = 0; c < 8; c++) {
    back += files[c];
    if (files[c] === "R") rights += "ABCDEFGH"[c];
  }
  const setupStr = back.toLowerCase() + "/pppppppp/8/8/8/8/PPPPPPPP/" + back;
  return { board: parseSetup(setupStr), castling: rights + rights.toLowerCase() };
}
function originsOf(board) { return board.map((_, i) => (row(i) + col(i)) % 2); }
function kingSq(board, seat) {
  const k = seat === 0 ? "K" : "k";
  return board.indexOf(k);
}
function countPieces(board, seat) {
  let n = 0;
  for (const p of board) if (seatOf(p) === seat) n++;
  return n;
}
function material(board, seat) {
  let s = 0;
  for (const p of board) if (seatOf(p) === seat) s += VAL[typeOf(p)] || 0;
  return s;
}

function attacked(board, sq, by) {
  const r = row(sq), c = col(sq);
  const pdir = by === 0 ? 1 : -1;
  const pr = r - pdir;
  if (pr >= 0 && pr < H) {
    for (const dc of [-1, 1]) {
      const cc = wrapC(c + dc);
      if (!FLAGS.cylinder && (cc < 0 || cc >= W)) continue;
      if (board[idx(pr, cc)] === (by === 0 ? "P" : "p")) return true;
    }
  }
  const leaps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  for (const [dr, dc] of leaps) {
    const rr = r + dr, cc = wrapC(c + dc);
    if (rr < 0 || rr >= H) continue;
    if (!FLAGS.cylinder && (cc < 0 || cc >= W)) continue;
    const lp = board[idx(rr, cc)];
    if (seatOf(lp) === by && "NAC".includes(typeOf(lp))) return true;
  }
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const rr = r + dr, cc = wrapC(c + dc);
    if (rr < 0 || rr >= H) continue;
    if (!FLAGS.cylinder && (cc < 0 || cc >= W)) continue;
    const ap = board[idx(rr, cc)];
    if (seatOf(ap) === by) {
      const at = typeOf(ap);
      const diag = dr !== 0 && dc !== 0;
      if (at === "K" || at === "M" || (at === "F" && diag) || (at === "W" && !diag)) return true;
    }
  }
  const rays = [
    [[-1, -1], [-1, 1], [1, -1], [1, 1], "BQAO"],
    [[-1, 0], [1, 0], [0, -1], [0, 1], "RQC"],
  ];
  for (const group of rays) {
    const types = group[group.length - 1];
    for (let gi = 0; gi < 4; gi++) {
      const [dr, dc] = group[gi];
      let rr = r + dr, cc = c + dc;
      let steps = 0;
      while (rr >= 0 && rr < H && steps < W + H) {
        const c2 = wrapC(cc);
        if (!FLAGS.cylinder && (c2 < 0 || c2 >= W)) break;
        const p = board[idx(rr, c2)];
        if (p !== ".") {
          if (seatOf(p) === by && types.includes(typeOf(p))) return true;
          break;
        }
        rr += dr; cc += dc; steps++;
      }
    }
  }
  return false;
}

// Direct check is disabled next to the other king: capturing either king
// there would also explode the attacker’s king.
function atomicCheck(board, square, seat) {
  const enemyKing = kingSq(board, 1 - seat);
  if (square < 0 || enemyKing < 0) return false;
  const adjacent = Math.abs(row(square) - row(enemyKing)) <= 1 &&
    Math.abs(col(square) - col(enemyKing)) <= 1;
  return !adjacent && attacked(board, square, 1 - seat);
}

function castleMoves(board, state, seat) {
  if (FLAGS.mono) return [];
  if (!(ROYAL === "both" || (ROYAL === "black" && seat === 1))) return [];
  const letters = state.castling.split("").filter((ch) => seat === 0 ? (ch >= "A" && ch <= "J") : (ch >= "a" && ch <= "j"));
  if (!letters.length) return [];
  const ksq = kingSq(board, seat);
  if (ksq < 0) return [];
  const home = seat === 0 ? 0 : H - 1;
  if (row(ksq) !== home) return [];
  const out = [];
  for (const ch of letters) {
    const rf = "abcdefghij".indexOf(ch.toLowerCase());
    const rsq = idx(home, rf);
    if (board[rsq] !== (seat === 0 ? "R" : "r")) continue;
    const kingside = rf > col(ksq);
    const kFin = idx(home, kingside ? W - 2 : 2);
    const rFin = idx(home, kingside ? W - 3 : 3);
    let ok = true;
    const lo = Math.min(ksq, kFin), hi = Math.max(ksq, kFin);
    for (let s = lo; s <= hi && ok; s++) if (s !== ksq && s !== rsq && board[s] !== ".") ok = false;
    const lo2 = Math.min(rsq, rFin), hi2 = Math.max(rsq, rFin);
    for (let s = lo2; s <= hi2 && ok; s++) if (s !== ksq && s !== rsq && board[s] !== ".") ok = false;
    if (!ok) continue;
    const step = kFin > ksq ? 1 : -1;
    let s = ksq;
    while (true) {
      const transit = board.slice();
      if (s !== ksq) { transit[ksq] = "."; transit[s] = board[ksq]; }
      const unsafe = FLAGS.atomic ? atomicCheck(transit, s, seat) : attacked(board, s, 1 - seat);
      if (unsafe) { ok = false; break; }
      if (s === kFin) break;
      s += step;
    }
    if (ok) out.push({ from: ksq, to: kFin, promo: "" });
  }
  return out;
}

function pseudoMoves(board, state, seat) {
  const out = [];
  const enemy = 1 - seat;
  const push = (from, to, promo) => out.push({ from, to, promo: promo || "" });
  for (let i = 0; i < board.length; i++) {
    const p = board[i];
    if (seatOf(p) !== seat) continue;
    const t = typeOf(p), r = row(i), c = col(i);
    if (t === "P") {
      const dir = seat === 0 ? 1 : -1;
      const last = seat === 0 ? H - 1 : 0;
      const home = seat === 0 ? HOME0 : HOME1;
      const oneR = r + dir;
      if (oneR >= 0 && oneR < H && board[idx(oneR, c)] === ".") {
        if (oneR === last) { for (const pr of PROMO) push(i, idx(oneR, c), pr); }
        else push(i, idx(oneR, c));
        const twoR = r + 2 * dir;
        if (PAWN_DOUBLE && r === home && board[idx(twoR, c)] === ".") push(i, idx(twoR, c));
      }
      for (const dc of [-1, 1]) {
        const cc = wrapC(c + dc), rr = r + dir;
        if (rr < 0 || rr >= H) continue;
        if (!FLAGS.cylinder && (cc < 0 || cc >= W)) continue;
        const j = idx(rr, cc);
        const target = board[j];
        if (seatOf(target) === enemy) {
          if (rr === last && !FLAGS.atomic) { for (const pr of PROMO) push(i, j, pr); }
          else push(i, j);
        } else if (state.ep === j && target === ".") {
          push(i, j);
        }
      }
    } else if (t === "N" || t === "K" || t === "A" || t === "C" || t === "F" || t === "M" || t === "W") {
      const leaps = t === "N" || t === "A" || t === "C"
        ? [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]
        : t === "F" ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
        : t === "W" ? [[-1, 0], [1, 0], [0, -1], [0, 1]]
        : [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
      for (const [dr, dc] of leaps) {
        const rr = r + dr, cc = wrapC(c + dc);
        if (rr < 0 || rr >= H) continue;
        if (!FLAGS.cylinder && (cc < 0 || cc >= W)) continue;
        const j = idx(rr, cc);
        if (seatOf(board[j]) !== seat) push(i, j);
      }
      if (t === "A" || t === "C") {
        const dirs = t === "A" ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : [[-1, 0], [1, 0], [0, -1], [0, 1]];
        for (const [dr, dc] of dirs) {
          let rr = r + dr, cc = c + dc, steps = 0;
          while (rr >= 0 && rr < H && steps < W + H) {
            const c2 = wrapC(cc);
            if (!FLAGS.cylinder && (c2 < 0 || c2 >= W)) break;
            const j = idx(rr, c2);
            const target = board[j];
            if (target === ".") push(i, j);
            else { if (seatOf(target) === enemy) push(i, j); break; }
            rr += dr; cc += dc; steps++;
          }
        }
      }
    } else {
      const dirs = [];
      if (t === "B" || t === "Q" || t === "O") dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
      if (t === "R" || t === "Q") dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc, steps = 0;
        while (rr >= 0 && rr < H && steps < W + H) {
          const c2 = wrapC(cc);
          if (!FLAGS.cylinder && (c2 < 0 || c2 >= W)) break;
          const j = idx(rr, c2);
          const target = board[j];
          if (target === ".") push(i, j);
          else { if (seatOf(target) === enemy) push(i, j); break; }
          if (FLAGS.cylinder && j === i) break;
          rr += dr; cc += dc; steps++;
        }
      }
    }
  }
  for (const m of castleMoves(board, state, seat)) out.push(m);
  return out;
}

function applyOnBoard(board, state, seat, move) {
  const b = board.slice();
  const origin = state.origin.slice();
  const piece = b[move.from];
  const t = typeOf(piece);
  const info = { captured: ".", exploded: [] };
  const castles = (t === "K") ? castleMoves(board, state, seat) : [];
  const castle = castles.find((m) => m.from === move.from && m.to === move.to);
  if (castle) {
    const home = seat === 0 ? 0 : H - 1;
    const kingside = col(move.to) > 3;
    const rFin = idx(home, kingside ? W - 3 : 3);
    let rsq = -1;
    for (let cc = 0; cc < W; cc++) {
      const s = idx(home, cc);
      if (b[s] === (seat === 0 ? "R" : "r") && ((cc > col(move.from)) === kingside)) {
        if (kingside ? (rsq < 0 || cc < col(rsq)) : (rsq < 0 || cc > col(rsq))) rsq = s;
      }
    }
    const rook = b[rsq];
    info.rook_from = rsq;
    info.rook_to = rFin;
    b[move.from] = "."; b[rsq] = ".";
    b[move.to] = piece; b[rFin] = rook;
    const oFrom = origin[move.from], oRook = origin[rsq];
    origin[move.to] = oFrom; origin[rFin] = oRook;
    origin[move.from] = (row(move.from) + col(move.from)) % 2;
    if (rsq !== move.to && rsq !== move.from) origin[rsq] = (row(rsq) + col(rsq)) % 2;
    return { board: b, origin, info };
  }
  let capturedSq = move.to;
  info.captured = b[move.to];
  if (t === "P" && state.ep === move.to && b[move.to] === "." && col(move.to) !== col(move.from)) {
    capturedSq = idx(row(move.from), col(move.to));
    info.captured = b[capturedSq];
    b[capturedSq] = ".";
    origin[capturedSq] = (row(capturedSq) + col(capturedSq)) % 2;
  }
  b[move.from] = ".";
  origin[move.to] = origin[move.from];
  origin[move.from] = (row(move.from) + col(move.from)) % 2;
  if (FLAGS.atomic && info.captured !== ".") {
    if (capturedSq !== move.to) info.exploded.push(capturedSq);
    const blast = [];
    const r = row(move.to), c = col(move.to);
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < H && cc >= 0 && cc < W) blast.push(idx(rr, cc));
    }
    for (const s of blast) {
      const p = b[s];
      if (s === move.to || (p !== "." && typeOf(p) !== "P")) {
        if (s === move.to || p !== ".") info.exploded.push(s);
        b[s] = ".";
        origin[s] = (row(s) + col(s)) % 2;
      }
    }
    return { board: b, origin, info };
  }
  let placed = piece;
  if (move.promo) placed = seat === 0 ? move.promo : move.promo.toLowerCase();
  b[move.to] = placed;
  return { board: b, origin, info };
}

function isCapture(board, state, move) {
  if (board[move.to] !== ".") return true;
  const t = typeOf(board[move.from]);
  return t === "P" && state.ep === move.to && col(move.to) !== col(move.from);
}

function legalMoves(state, capturesOnly = false) {
  if (state.over) return [];
  const seat = state.seat, board = state.board;
  let moves = pseudoMoves(board, state, seat);
  if (capturesOnly) moves = moves.filter(move => isCapture(board, state, move));
  if (FLAGS.grid) {
    moves = moves.filter((m) =>
      ((row(m.from) / 2) | 0) !== ((row(m.to) / 2) | 0) || ((col(m.from) / 2) | 0) !== ((col(m.to) / 2) | 0));
  }
  if (FLAGS.mono) {
    moves = moves.filter((m) => (row(m.to) + col(m.to)) % 2 === state.origin[m.from]);
  }
  if (FLAGS.racing) {
    moves = moves.filter((m) => typeOf(board[m.to]) !== "K");
    moves = moves.filter((m) => {
      const r = applyOnBoard(board, state, seat, m);
      const ek = kingSq(r.board, 1 - seat);
      return ek < 0 || !attacked(r.board, ek, seat);
    });
  }
  if (FORCED_CAPTURE) {
    const caps = moves.filter((m) => isCapture(board, state, m));
    if (caps.length) moves = caps;
  }
  const royalApplies = ROYAL === "both" || (ROYAL === "black" && seat === 1);
  if (FLAGS.atomic) {
    return moves.filter(move => {
      const next = applyOnBoard(board, state, seat, move).board;
      const king = kingSq(next, seat);
      return king >= 0 && !atomicCheck(next, king, seat);
    });
  }
  if (royalApplies) {
    moves = moves.filter((m) => {
      const r = applyOnBoard(board, state, seat, m);
      const k = kingSq(r.board, seat);
      return k >= 0 && !attacked(r.board, k, 1 - seat);
    });
  }
  return moves;
}

function rightsAfter(state, seat, move, boardBefore, boardAfter) {
  let rights = state.castling;
  const piece = boardBefore[move.from];
  const drop = (ch) => { rights = rights.split("").filter((x) => x !== ch).join(""); };
  if (typeOf(piece) === "K") {
    for (const ch of rights.slice()) {
      const isUpper = ch === ch.toUpperCase();
      if ((seat === 0 && isUpper) || (seat === 1 && !isUpper)) drop(ch);
    }
  }
  const homes = [];
  for (const ch of state.castling) {
    const isUpper = ch === ch.toUpperCase();
    const s = isUpper ? 0 : 1;
    homes.push([idx(s === 0 ? 0 : H - 1, "abcdefghij".indexOf(ch.toLowerCase())), ch]);
  }
  for (const [sq, ch] of homes) {
    const rook = ch === ch.toUpperCase() ? "R" : "r";
    if (move.from === sq || move.to === sq || (boardBefore[sq] === rook && boardAfter[sq] !== rook)) drop(ch);
  }
  return rights;
}

const game = {
  newMatch(ctx) {
    const start = startPosition(ctx);
    const state = {
      board: start.board, origin: originsOf(start.board), seat: 0,
      castling: start.castling, ep: null, checks: [0, 0], flag: -1,
      winner: null, over: false, draw: false, plies: 0,
    };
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
    const applied = applyOnBoard(state.board, state, seat, found);
    const nb = applied.board;
    const mover = seat, opp = 1 - seat;
    let ep = null;
    const piece = state.board[found.from];
    if (typeOf(piece) === "P" && Math.abs(row(found.to) - row(found.from)) === 2) {
      ep = idx((row(found.to) + row(found.from)) / 2, col(found.from));
    }
    const checks = state.checks.slice();
    let winner = null, draw = false, flag = state.flag;
    const oppKing = kingSq(nb, opp);
    const givesCheck = FLAGS.atomic ? atomicCheck(nb, oppKing, opp) : oppKing >= 0 && attacked(nb, oppKing, mover);
    if (FLAGS.threecheck && givesCheck) checks[mover]++;
    if (FLAGS.atomic && applied.info.captured !== ".") {
      if (kingSq(nb, opp) < 0) winner = mover;
    } else if (FORCED_CAPTURE) {
      if (countPieces(nb, opp) === 0) winner = opp;
    } else if (FLAGS.extinction) {
      const types = opp === 0 ? TYPES0 : TYPES1;
      for (const t of types) {
        let n = 0;
        for (const p of nb) if (seatOf(p) === opp && typeOf(p) === t) n++;
        if (n === 0) { winner = mover; break; }
      }
    }
    if (winner === null && FLAGS.horde && countPieces(nb, 0) === 0) winner = 1;
    if (winner === null && FLAGS.koth && CENTER_SQS.includes(kingSq(nb, mover))) winner = mover;
    if (winner === null && FLAGS.threecheck && checks[mover] >= 3) winner = mover;
    if (FLAGS.racing) {
      const mk = kingSq(nb, mover);
      const goal = mover === 0 ? H - 1 : 0;
      if (state.flag === 0 && mover === 1) {
        if (row(mk) === goal) draw = true; else winner = 0;
      } else if (row(mk) === goal) {
        if (mover === 1) winner = 1;
        else flag = 0;
      }
    }
    const plies = state.plies + 1;
    const next = {
      board: nb, origin: applied.origin, seat: opp,
      castling: rightsAfter(state, seat, found, state.board, nb), ep,
      checks, flag, winner: null, over: false, draw: false, plies,
      last_move: {
        from: found.from, to: found.to, blast: applied.info.exploded,
        ...(applied.info.rook_from == null ? {} : {
          rook_from: applied.info.rook_from, rook_to: applied.info.rook_to,
        }),
      },
    };
    if (winner !== null) {
      next.over = true; next.winner = winner;
      return { state: next, turn: null, payouts: settle(ctx.players[winner].id, ctx) };
    }
    if (draw) {
      next.over = true; next.draw = true;
      return { state: next, turn: null, payouts: settle(null, ctx) };
    }
    const oppMoves = legalMoves(next);
    if (oppMoves.length === 0) {
      next.over = true;
      const oppRoyal = ROYAL === "both" || (ROYAL === "black" && opp === 1);
      if (oppRoyal && givesCheck) {
        next.winner = mover;
        return { state: next, turn: null, payouts: settle(playerId, ctx) };
      }
      if (STALEMATE_WINS) {
        next.winner = opp;
        return { state: next, turn: null, payouts: settle(ctx.players[opp].id, ctx) };
      }
      next.draw = true;
      return { state: next, turn: null, payouts: settle(null, ctx) };
    }
    if (countPieces(nb, 0) + countPieces(nb, 1) === 2 && !FLAGS.horde && !FLAGS.racing && ROYAL !== "none") {
      next.over = true; next.draw = true;
      return { state: next, turn: null, payouts: settle(null, ctx) };
    }
    if (plies >= BUDGET) {
      next.over = true; next.draw = true;
      return { state: next, turn: null, payouts: settle(null, ctx) };
    }
    return { state: next, turn: [ctx.players[opp].id] };
  },
  computerMove(state, playerId, ctx) {
    const legal = legalMoves(state);
    const seat = state.seat;
    const opponent = 1 - seat;
    let best = legal[0], bestScore = -Infinity, bestTie = -Infinity;
    for (const move of legal) {
      const {board, origin} = applyOnBoard(state.board, state, seat, move);
      if (kingSq(board, opponent) < 0) return move;
      const balance = material(board, seat) - material(board, opponent);
      const tie = hashStr(JSON.stringify(board) + "|" + playerId);
      if (balance < bestScore || (balance === bestScore && tie <= bestTie)) continue;

      // Score the worst legal reply, accounting for both sides of an atomic blast.
      const pawnDouble = typeOf(state.board[move.from]) === "P" &&
        Math.abs(row(move.to) - row(move.from)) === 2;
      const response = {...state, board, origin, seat: opponent,
        ep: pawnDouble ? idx((row(move.from) + row(move.to)) / 2, col(move.to)) : null,
        castling: rightsAfter(state, seat, move, state.board, board)};
      let worst = balance;
      for (const reply of legalMoves(response, true)) {
        const after = applyOnBoard(board, response, opponent, reply).board;
        if (kingSq(after, seat) < 0) { worst = -Infinity; break; }
        worst = Math.min(worst, material(after, seat) - material(after, opponent));
        if (worst < bestScore || (worst === bestScore && tie <= bestTie)) break;
      }
      if (worst > bestScore || (worst === bestScore && tie > bestTie)) {
        best = move; bestScore = worst; bestTie = tie;
      }
    }
    return best;
  },
  randomMove(state, playerId, ctx) {
    const legal = legalMoves(state);
    return legal[Math.floor(ctx.random() * legal.length)];
  },
  viewFor(state, playerId, ctx) {
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    if (FLAGS.krieg && seat >= 0) {
      const masked = state.board.map((p) => (p === "." || seatOf(p) === seat) ? p : ".");
      let options = [];
      if (seat === state.seat && !state.over) {
        const mstate = Object.assign({}, state, { board: masked, ep: null });
        options = legalMoves(mstate);
        const pawn = seat === 0 ? "P" : "p";
        const dir = seat === 0 ? 1 : -1;
        const last = seat === 0 ? H - 1 : 0;
        for (let i = 0; i < masked.length; i++) {
          if (masked[i] !== pawn) continue;
          for (const dc of [-1, 1]) {
            const rr = row(i) + dir, cc = col(i) + dc;
            if (rr < 0 || rr >= H || cc < 0 || cc >= W) continue;
            const j = idx(rr, cc);
            if (masked[j] !== ".") continue;
            if (rr === last) { for (const pr of PROMO) options.push({ from: i, to: j, promo: pr }); }
            else options.push({ from: i, to: j, promo: "" });
          }
        }
      }
      const k = kingSq(state.board, seat);
      return {
        board: masked,
        seat: state.seat,
        your_seat: seat,
        winner: state.winner,
        winner_name: state.winner === null ? null : ctx.players[state.winner].display_name,
        over: state.over,
        draw: state.draw,
        plies_left: BUDGET - state.plies,
        checks: state.checks,
        in_check: k >= 0 && attacked(state.board, k, 1 - seat),
        options,
      };
    }
    const view = {
      board: state.board,
      seat: state.seat,
      your_seat: seat,
      winner: state.winner,
      winner_name: state.winner === null ? null : ctx.players[state.winner].display_name,
      over: state.over,
      draw: state.draw,
      plies_left: BUDGET - state.plies,
      checks: state.checks,
      options: legalMoves(state),
    };
    if (state.last_move) view.last_move = state.last_move;
    const king = kingSq(state.board, state.seat);
    if (!state.over && atomicCheck(state.board, king, state.seat)) view.check_square = king;
    if (FLAGS.krieg) view.in_check = false;
    return view;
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
