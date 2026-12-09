"use strict";
const W = 8, H = 8, BUDGET = 400;
const SETUP = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";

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

const VAL = { P: 100, N: 300, B: 320, R: 500, Q: 900, K: 0 };
function row(i) { return (i / W) | 0; }
function col(i) { return i % W; }
function idx(r, c) { return r * W + c; }
function seatOf(p) { return p === "." ? -1 : (p === p.toUpperCase() ? 0 : 1); }
function typeOf(p) { return p.toUpperCase(); }
function kingSq(board, seat) { return board.indexOf(seat === 0 ? "K" : "k"); }
function material(board, seat) {
  let s = 0;
  for (const p of board) if (seatOf(p) === seat) s += VAL[typeOf(p)] || 0;
  return s;
}
function countPieces(board, seat) {
  let n = 0;
  for (const p of board) if (seatOf(p) === seat) n++;
  return n;
}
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
function attacked(board, sq, by) {
  const r = row(sq), c = col(sq);
  const pdir = by === 0 ? 1 : -1;
  const pr = r - pdir;
  if (pr >= 0 && pr < H) {
    for (const dc of [-1, 1]) {
      const cc = c + dc;
      if (cc >= 0 && cc < W && board[idx(pr, cc)] === (by === 0 ? "P" : "p")) return true;
    }
  }
  const leaps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  for (const [dr, dc] of leaps) {
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < H && cc >= 0 && cc < W && board[idx(rr, cc)] === (by === 0 ? "N" : "n")) return true;
  }
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < H && cc >= 0 && cc < W && board[idx(rr, cc)] === (by === 0 ? "K" : "k")) return true;
  }
  const rays = [
    [[-1, -1], [-1, 1], [1, -1], [1, 1], "BQ"],
    [[-1, 0], [1, 0], [0, -1], [0, 1], "RQ"],
  ];
  for (const group of rays) {
    const types = group[4];
    for (let gi = 0; gi < 4; gi++) {
      const [dr, dc] = group[gi];
      let rr = r + dr, cc = c + dc;
      while (rr >= 0 && rr < H && cc >= 0 && cc < W) {
        const p = board[idx(rr, cc)];
        if (p !== ".") {
          if (seatOf(p) === by && types.includes(typeOf(p))) return true;
          break;
        }
        rr += dr; cc += dc;
      }
    }
  }
  return false;
}
function castleMoves(board, state, seat) {
  const letters = state.castling.split("").filter((ch) => seat === 0 ? (ch >= "A" && ch <= "H") : (ch >= "a" && ch <= "h"));
  if (!letters.length) return [];
  const ksq = kingSq(board, seat);
  if (ksq < 0) return [];
  const home = seat === 0 ? 0 : H - 1;
  if (row(ksq) !== home) return [];
  const out = [];
  for (const ch of letters) {
    const rf = "abcdefgh".indexOf(ch.toLowerCase());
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
      if (attacked(board, s, 1 - seat)) { ok = false; break; }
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
      const home = seat === 0 ? 1 : H - 2;
      const oneR = r + dir;
      if (oneR >= 0 && oneR < H && board[idx(oneR, c)] === ".") {
        if (oneR === last) { for (const pr of ["Q", "R", "B", "N"]) push(i, idx(oneR, c), pr); }
        else push(i, idx(oneR, c));
        const twoR = r + 2 * dir;
        if (r === home && board[idx(twoR, c)] === ".") push(i, idx(twoR, c));
      }
      for (const dc of [-1, 1]) {
        const cc = c + dc, rr = r + dir;
        if (rr < 0 || rr >= H || cc < 0 || cc >= W) continue;
        const j = idx(rr, cc);
        const target = board[j];
        if (seatOf(target) === enemy) {
          if (rr === last) { for (const pr of ["Q", "R", "B", "N"]) push(i, j, pr); }
          else push(i, j);
        } else if (canEnPassant(state, i, j)) {
          push(i, j);
        }
      }
    } else if (t === "N" || t === "K") {
      const leaps = t === "N"
        ? [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]
        : [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
      for (const [dr, dc] of leaps) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || rr >= H || cc < 0 || cc >= W) continue;
        const j = idx(rr, cc);
        if (seatOf(board[j]) !== seat) push(i, j);
      }
    } else {
      const dirs = [];
      if (t === "B" || t === "Q") dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
      if (t === "R" || t === "Q") dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < H && cc >= 0 && cc < W) {
          const j = idx(rr, cc);
          const target = board[j];
          if (target === ".") push(i, j);
          else { if (seatOf(target) === enemy) push(i, j); break; }
          rr += dr; cc += dc;
        }
      }
    }
  }
  for (const m of castleMoves(board, state, seat)) out.push(m);
  return out;
}
function applyOnBoard(board, state, seat, move) {
  const b = board.slice();
  const piece = b[move.from];
  const t = typeOf(piece);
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
    b[move.from] = "."; b[rsq] = ".";
    b[move.to] = piece; b[rFin] = rook;
    return b;
  }
  if (t === "P" && canEnPassant(state, move.from, move.to)) {
    b[idx(row(move.from), col(move.to))] = ".";
  }
  b[move.from] = ".";
  let placed = piece;
  if (move.promo) placed = seat === 0 ? move.promo : move.promo.toLowerCase();
  b[move.to] = placed;
  return b;
}
function canEnPassant(state, from, to) {
  const {board, seat, sub, turns, ep} = state;
  return sub === turns + 1 && col(from) !== col(to) && board[to] === "." &&
    ep.includes(to) && board[idx(row(from), col(to))] === (seat === 0 ? "p" : "P");
}

function inCheck(board, seat) {
  const king = kingSq(board, seat);
  return king >= 0 && attacked(board, king, 1 - seat);
}

function legalSub(state) {
  if (state.over) return [];
  const {seat, board, sub, turns} = state;
  const checked = inCheck(board, seat);
  const mustBeSafe = sub === 1 || (sub === turns + 1 && checked);
  const moves = pseudoMoves(board, state, seat).filter(move => {
    if (typeOf(board[move.to]) === "K") return false;
    const next = applyOnBoard(board, state, seat, move);
    return (!mustBeSafe || !inCheck(next, seat)) &&
      (sub === 1 || !inCheck(next, 1 - seat));
  });
  if (!moves.length && sub > 1 && !mustBeSafe) {
    const king = kingSq(board, seat);
    return [{from: king, to: king, promo: ""}];
  }
  return moves;
}

function enPassantAfter(state, move, nextBoard) {
  // A series can leave more than one double-stepped pawn available.
  const direction = state.seat === 0 ? 8 : -8;
  const pawn = state.seat === 0 ? "P" : "p";
  const targets = state.sub === state.turns + 1 ? [] : state.ep.filter(
    square => move.from !== square + direction && nextBoard[square + direction] === pawn,
  );
  if (state.board[move.from] === pawn && move.to - move.from === 2 * direction) {
    targets.push(move.from + direction);
  }
  return targets;
}

function rightsAfter(state, seat, move, boardBefore) {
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
    homes.push([idx(isUpper ? 0 : H - 1, "abcdefgh".indexOf(ch.toLowerCase())), ch]);
  }
  for (const [sq, ch] of homes) if (move.from === sq || move.to === sq) drop(ch);
  return rights;
}

const game = {
  newMatch(ctx) {
    const state = {
      board: parseSetup(SETUP), seat: 0, castling: "AHah", ep: [],
      last_move: null, finish: null,
      sub: 1, turns: 0, winner: null, over: false, draw: false, plies: 0,
    };
    return { state, turn: [ctx.players[0].id] };
  },
  applyMove(state, playerId, move, ctx) {
    if (state.over) throw new InvalidMove("the game is over");
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    if (seat !== state.seat) throw new InvalidMove("it is not your turn");
    if (!move || typeof move !== "object") throw new InvalidMove("that move is not allowed");
    const found = legalSub(state).find((m) =>
      m.from === move.from && m.to === move.to && (m.promo || "") === (move.promo || ""));
    if (!found) throw new InvalidMove("that move is not allowed");
    const isPass = found.from === found.to;
    const nb = isPass ? state.board : applyOnBoard(state.board, state, seat, found);
    const opp = 1 - seat;
    const plies = state.plies + 1;
    const next = {
      ...state, board: nb, plies, ep: enPassantAfter(state, found, nb),
      castling: isPass ? state.castling : rightsAfter(state, seat, found, state.board),
      last_move: {...found, seat},
    };
    const following = state.sub > 1
      ? {...next, sub: state.sub - 1}
      : {...next, seat: opp, turns: state.turns + 1, sub: state.turns + 2};
    const finish = (reason, winner = null) => ({
      state: {...next, over: true, draw: winner === null, winner, finish: reason},
      turn: null,
      payouts: settle(winner === null ? null : ctx.players[winner].id, ctx),
      outcome: winner === null ? {kind: "draw"} : {kind: "win", winner_ids: [ctx.players[winner].id]},
    });
    if (!legalSub(following).length) {
      return inCheck(nb, following.seat)
        ? finish("checkmate", 1 - following.seat)
        : finish("stalemate");
    }
    if (countPieces(nb, 0) + countPieces(nb, 1) === 2) return finish("bare_kings");
    if (plies >= BUDGET) return finish("move_limit");
    return {state: following, turn: [ctx.players[following.seat].id]};
  },
  computerMove(state, playerId, ctx) {
    const legal = legalSub(state);
    const seat = state.seat;
    let best = legal[0], bestScore = -Infinity;
    for (const m of legal) {
      const nb = m.from === m.to ? state.board : applyOnBoard(state.board, state, seat, m);
      let score = (material(nb, seat) - material(nb, 1 - seat)) * 2 + (hashStr(JSON.stringify(nb) + "|" + playerId) % 13);
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  },
  randomMove(state, playerId, ctx) {
    const legal = legalSub(state);
    return legal[Math.floor(ctx.random() * legal.length)];
  },
  viewFor(state, playerId, ctx) {
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    const checkedSeat = state.finish === "checkmate" ? 1 - state.winner : state.seat;
    return {
      board: state.board,
      seat: state.seat,
      your_seat: seat,
      winner: state.winner,
      winner_name: state.winner === null ? null : ctx.players[state.winner].display_name,
      over: state.over,
      draw: state.draw,
      plies_left: BUDGET - state.plies,
      sub: state.sub,
      series_length: state.turns + 1,
      check_square: inCheck(state.board, checkedSeat) ? kingSq(state.board, checkedSeat) : null,
      last_move: state.last_move ?? null,
      finish: state.finish ?? null,
      options: legalSub(state),
    };
  },
};
