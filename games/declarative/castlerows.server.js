"use strict";
// Castle Rows (declarative): an original game with the mechanics of Kingdoms (Reiner Knizia,
// 2002), for 2 to 4 players. Rules: en.wikipedia.org/wiki/Kingdoms_(board_game) (the class sheet's
// link), which describes the tiles, castles, mountains, dragon, gold mine, wizard and three-round
// scoring. Choices where the page is silent (the board size, castle counts and starting gold follow
// the published game as I remember it, not checked against the rulebook): a 5 x 6 board; 17 tiles:
// resources +1 to +6, hazards -1 to -6, two mountains, a dragon, a gold mine and a wizard. Each
// player has rank-1 castles (4 with 2 players, 3 with 3, 2 with 4) and one castle each of rank 2,
// 3 and 4, and starts with 50 gold. Three epochs. At the start of an epoch each player secretly
// takes one tile. On your turn: draw a tile and place it, place your own tile, or place a castle.
// When the board is full the epoch is scored: every row and every column is scored separately (a
// mountain splits it into two parts, scored on their own); a part's value is the sum of its tiles,
// where a dragon cancels the resources (not the hazards) and a gold mine doubles the result; each
// castle earns its rank (plus one for each wizard next to it) times the value of its row part plus
// times the value of its column part (this can be negative). Then the board is cleared, rank-1
// castles return to their owners, higher castles that were placed are gone, and the next player
// starts. After three epochs the most gold wins; ties share the win. Gold may go below zero; a
// player who can do nothing (no castles, no own tile, no tiles left) passes, and if nobody can
// act the epoch ends.
// ---- shared rules
const ROWS = 5, COLS = 6, CELLS = ROWS * COLS, EPOCHS = 3, START_GOLD = 50;
const TILES = (() => {
  const t = [];
  for (let v = 1; v <= 6; v++) t.push({ kind: "res", value: v });
  for (let v = 1; v <= 6; v++) t.push({ kind: "haz", value: -v });
  t.push({ kind: "mountain", value: 0 }, { kind: "mountain", value: 0 }, { kind: "dragon", value: 0 },
         { kind: "gold", value: 0 }, { kind: "wizard", value: 0 });
  return t;
})(); // tile ids 0..16 index this list
const STACK = TILES.map((_, i) => i);
const rankOnes = (n) => (n === 2 ? 4 : n === 3 ? 3 : 2);
const rowOf = (cell) => Math.floor(cell / COLS), colOf = (cell) => cell % COLS;

function crShuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** The value of one part of a row or column (cells between mountains). */
function partValue(board, cells) {
  let sum = 0, dragon = false, gold = false;
  for (const c of cells) {
    const x = board[c];
    if (!x || x.tile === undefined) continue;
    const t = TILES[x.tile];
    if (t.kind === "dragon") dragon = true;
    if (t.kind === "gold") gold = true;
  }
  for (const c of cells) {
    const x = board[c];
    if (!x || x.tile === undefined) continue;
    const t = TILES[x.tile];
    if (t.kind === "res" && !dragon) sum += t.value;
    if (t.kind === "haz") sum += t.value;
  }
  return gold ? sum * 2 : sum;
}

/** The part of the line (row or column) through [cell] between mountains. */
function lineCells(cell, horizontal) {
  const out = [];
  if (horizontal) { const r = rowOf(cell); for (let c = 0; c < COLS; c++) out.push(r * COLS + c); }
  else { const c = colOf(cell); for (let r = 0; r < ROWS; r++) out.push(r * COLS + c); }
  return out;
}
function partAround(board, cell, horizontal) {
  const line = lineCells(cell, horizontal), k = line.indexOf(cell);
  const isMountain = (c) => board[c] && board[c].tile !== undefined && TILES[board[c].tile].kind === "mountain";
  let a = k, b = k;
  while (a > 0 && !isMountain(line[a - 1])) a--;
  while (b < line.length - 1 && !isMountain(line[b + 1])) b++;
  return line.slice(a, b + 1);
}
function neighbors(cell) {
  const r = rowOf(cell), c = colOf(cell), out = [];
  if (r > 0) out.push(cell - COLS);
  if (r < ROWS - 1) out.push(cell + COLS);
  if (c > 0) out.push(cell - 1);
  if (c < COLS - 1) out.push(cell + 1);
  return out;
}
function castleRank(board, cell) {
  const x = board[cell];
  const wizards = neighbors(cell).filter((c) => board[c] && board[c].tile !== undefined && TILES[board[c].tile].kind === "wizard").length;
  return x.castle.rank + wizards;
}
/** Gold each player earns from the board as it stands. */
function scoreBoard(board, n) {
  const gold = Array(n).fill(0);
  for (let cell = 0; cell < CELLS; cell++) {
    const x = board[cell];
    if (!x || !x.castle) continue;
    const rank = castleRank(board, cell);
    gold[x.castle.seat] += rank * (partValue(board, partAround(board, cell, true)) + partValue(board, partAround(board, cell, false)));
  }
  return gold;
}

function crCanAct(state, seat) {
  const p = state.players[seat];
  return state.stack.length > 0 || p.own !== null || Object.values(p.castles).some((k) => k > 0);
}
const emptyCells = (board) => board.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0);

function crStartEpoch(state, epoch, first, rng) {
  const stack = crShuffle(STACK, rng);
  const players = state.players.map((p) => ({ ...p, own: stack.shift() }));
  return { ...state, epoch, board: Array(CELLS).fill(null), stack, players, to_move: first, first, drawn: null, phase: "act", last: null };
}

function crEndEpoch(state, rng) {
  const n = state.players.length;
  const earned = scoreBoard(state.board, n);
  const players = state.players.map((p, s) => {
    const placedOnes = state.board.filter((x) => x && x.castle && x.castle.seat === s && x.castle.rank === 1).length;
    return { ...p, gold: p.gold + earned[s], castles: { ...p.castles, 1: p.castles[1] + placedOnes }, own: null };
  });
  const history = state.history.concat([{ epoch: state.epoch, earned, board: state.board }]);
  const next = { ...state, players, history, drawn: null };
  if (state.epoch + 1 >= EPOCHS) {
    const best = Math.max(...players.map((p) => p.gold));
    return { ...next, phase: "over", over: true, winners: players.map((_, i) => i).filter((i) => players[i].gold === best) };
  }
  return crStartEpoch(next, state.epoch + 1, (state.first + 1) % n, rng);
}

/** After an action: the next player who can act, or the end of the epoch. */
function crAdvance(state, rng) {
  const n = state.players.length;
  if (emptyCells(state.board).length === 0) return crEndEpoch(state, rng);
  for (let k = 1; k <= n; k++) {
    const s = (state.to_move + k) % n;
    if (crCanAct(state, s)) return { ...state, to_move: s, phase: "act" };
  }
  return crEndEpoch(state, rng);
}

function crApply(state, seat, move, rng) {
  if (state.over) throw new InvalidMove("the game is over");
  if (seat !== state.to_move) throw new InvalidMove("it is not your turn");
  const p = state.players[seat];
  const freeCell = (cell) => Number.isInteger(cell) && cell >= 0 && cell < CELLS && state.board[cell] === null;
  if (state.phase === "place") {
    if (move.place === undefined) throw new InvalidMove("place the tile you drew");
    if (!freeCell(move.place)) throw new InvalidMove("choose an empty square");
    const board = state.board.slice(); board[move.place] = { tile: state.drawn };
    return crAdvance({ ...state, board, drawn: null, last: { seat, kind: "tile", tile: state.drawn, cell: move.place } }, rng);
  }
  if (move.draw) {
    if (!state.stack.length) throw new InvalidMove("there are no tiles left to draw");
    return { ...state, drawn: state.stack[0], stack: state.stack.slice(1), phase: "place", last: { seat, kind: "draw", tile: state.stack[0] } };
  }
  if (move.own_tile !== undefined) {
    if (p.own === null) throw new InvalidMove("you have already placed your own tile");
    if (!freeCell(move.own_tile)) throw new InvalidMove("choose an empty square");
    const board = state.board.slice(); board[move.own_tile] = { tile: p.own };
    const players = state.players.map((q, s) => (s === seat ? { ...q, own: null } : q));
    return crAdvance({ ...state, board, players, last: { seat, kind: "own", tile: p.own, cell: move.own_tile } }, rng);
  }
  if (move.castle !== undefined) {
    if (!(p.castles[move.castle] > 0)) throw new InvalidMove("you have no castle of that rank left");
    if (!freeCell(move.cell)) throw new InvalidMove("choose an empty square");
    const board = state.board.slice(); board[move.cell] = { castle: { seat, rank: move.castle } };
    const players = state.players.map((q, s) => (s === seat ? { ...q, castles: { ...q.castles, [move.castle]: q.castles[move.castle] - 1 } } : q));
    return crAdvance({ ...state, board, players, last: { seat, kind: "castle", rank: move.castle, cell: move.cell } }, rng);
  }
  if (move.pass) {
    if (crCanAct(state, seat)) throw new InvalidMove("you can still act");
    return crAdvance({ ...state, last: { seat, kind: "pass" } }, rng);
  }
  throw new InvalidMove("draw, place a tile or place a castle");
}

/** Gold [seat] gains minus the best rival's gain if [board] were scored now. */
function crValue(board, seat, n) {
  const g = scoreBoard(board, n);
  let rival = -Infinity;
  for (let s = 0; s < n; s++) if (s !== seat) rival = Math.max(rival, g[s]);
  return g[seat] - (n > 1 ? rival : 0);
}
/** Where a tile helps [seat] most. */
function crBestTileCell(state, seat, tile) {
  const n = state.players.length;
  let best = null, bestScore = -Infinity;
  for (const cell of emptyCells(state.board)) {
    const board = state.board.slice(); board[cell] = { tile };
    const score = crValue(board, seat, n);
    if (score > bestScore) { bestScore = score; best = cell; }
  }
  return { cell: best, score: bestScore };
}

/** A sensible ruler: castles on rich lines, good tiles near its castles and bad ones near rivals'. */
function crChoose(state, seat) {
  const n = state.players.length, p = state.players[seat];
  if (state.phase === "place") return { place: crBestTileCell(state, seat, state.drawn).cell };
  const empties = emptyCells(state.board);
  const base = crValue(state.board, seat, n);
  // The best castle: score now, plus a little for empty squares it can still profit from.
  let castle = null, castleScore = -Infinity;
  for (const rank of [4, 3, 2, 1]) {
    if (!(p.castles[rank] > 0)) continue;
    for (const cell of empties) {
      const board = state.board.slice(); board[cell] = { castle: { seat, rank } };
      const open = partAround(board, cell, true).concat(partAround(board, cell, false)).filter((c) => board[c] === null).length;
      const score = crValue(board, seat, n) - base + open * 0.6 * rank - (rank > 1 && empties.length > 12 ? 4 * rank : 0);
      if (score > castleScore) { castleScore = score; castle = { castle: rank, cell }; }
    }
  }
  const ownTile = p.own !== null ? crBestTileCell(state, seat, p.own) : null;
  const castlesLeft = Object.values(p.castles).reduce((a, b) => a + b, 0);
  const mustHurry = castlesLeft > 0 && empties.length <= castlesLeft + n;
  if (castle && (castleScore >= 6 || mustHurry || !state.stack.length && (!ownTile || castleScore >= ownTile.score - base))) return castle;
  if (ownTile && (ownTile.score - base >= 8 || !state.stack.length || empties.length <= n + 1)) return { own_tile: ownTile.cell };
  if (state.stack.length) return { draw: true };
  if (castle) return castle;
  if (ownTile) return { own_tile: ownTile.cell };
  return { pass: true };
}

/** Every action [seat] may take now (for random play and the screen). */
function crOptions(state, seat) {
  if (state.over || seat !== state.to_move) return [];
  if (state.phase === "place") return emptyCells(state.board).map((cell) => ({ place: cell }));
  const p = state.players[seat], out = [];
  if (state.stack.length) out.push({ draw: true });
  for (const cell of emptyCells(state.board)) {
    if (p.own !== null) out.push({ own_tile: cell });
    for (const rank of [1, 2, 3, 4]) if (p.castles[rank] > 0) out.push({ castle: rank, cell });
  }
  if (!out.length) out.push({ pass: true });
  return out;
}
// ---- end shared rules ----

function crSeat(ctx, playerId) { return ctx.players.findIndex((pl) => pl.id === playerId); }

function crPayouts(winners, ctx) {
  const humans = ctx.players.filter((pl) => pl.kind === "human");
  if (!humans.length) return {};
  const out = Object.fromEntries(humans.map((h) => [h.id, 0]));
  const takers = winners.map((i) => ctx.players[i]).filter((pl) => pl.kind === "human");
  const pool = takers.length ? takers : humans;
  const share = Math.floor(ctx.pot / pool.length);
  pool.forEach((pl, i) => { out[pl.id] = share + (i < ctx.pot - share * pool.length ? 1 : 0); });
  return out;
}

function crValidate(move) {
  const keys = move && typeof move === "object" && !Array.isArray(move) ? Object.keys(move).sort().join(",") : "";
  const int = (v) => Number.isInteger(v);
  const ok = (keys === "draw" && move.draw === true) || (keys === "place" && int(move.place)) || (keys === "own_tile" && int(move.own_tile)) ||
    (keys === "castle,cell" && [1, 2, 3, 4].includes(move.castle) && int(move.cell)) || (keys === "pass" && move.pass === true);
  if (!ok) throw new InvalidMove("draw, place a tile or place a castle");
}

const game = {
  newMatch(ctx) {
    const n = ctx.players.length;
    if (n < 2 || n > 4) throw new InvalidMove("two to four players");
    const players = Array.from({ length: n }, () => ({ gold: START_GOLD, castles: { 1: rankOnes(n), 2: 1, 3: 1, 4: 1 }, own: null }));
    const base = { players, history: [], over: false, winners: null, epoch: 0, first: 0 };
    const state = crStartEpoch(base, 0, 0, () => ctx.random());
    return { state, turn: [ctx.players[0].id] };
  },

  applyMove(state, playerId, move, ctx) {
    crValidate(move);
    const seat = crSeat(ctx, playerId);
    if (seat < 0) throw new InvalidMove("unknown player");
    const next = crApply(state, seat, move, () => ctx.random());
    if (next.over) {
      return { state: next, turn: null, payouts: crPayouts(next.winners, ctx),
               outcome: { kind: "win", winner_ids: next.winners.map((s) => ctx.players[s].id) } };
    }
    return { state: next, turn: [ctx.players[next.to_move].id] };
  },

  computerMove(state, playerId, ctx) { return crChoose(state, crSeat(ctx, playerId)); },

  randomMove(state, playerId, ctx) {
    const options = crOptions(state, crSeat(ctx, playerId));
    const draw = options.find((o) => o.draw);
    if (draw && ctx.random() < 0.5) return draw;
    return options[Math.floor(ctx.random() * options.length)];
  },

  viewFor(state, playerId, ctx) {
    const seat = playerId === null ? -1 : crSeat(ctx, playerId);
    return {
      epoch: state.epoch, epochs: EPOCHS, board: state.board, tiles: TILES, stack_count: state.stack.length,
      drawn: state.drawn, phase: state.phase, to_move: state.to_move, last: state.last,
      // Each player's own tile is secret; everyone sees who still has one.
      players: state.players.map((p, s) => ({ gold: p.gold, castles: p.castles, has_own: p.own !== null, own: s === seat ? p.own : null })),
      scores_now: scoreBoard(state.board, state.players.length), history: state.history, over: state.over, winners: state.winners,
      my_seat: seat >= 0 ? seat : null,
      options: seat >= 0 ? crOptions(state, seat) : [],
    };
  },
};
