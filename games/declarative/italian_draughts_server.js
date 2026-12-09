"use strict";

const N = 8;
const MOVE_LIMIT = 200;
const DIAGONALS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const row = square => Math.floor(square / N);
const column = square => square % N;
const owner = piece => piece === 0 ? -1 : piece <= 2 ? 0 : 1;
const isKing = piece => piece === 2 || piece === 4;
const forward = seat => seat === 0 ? -1 : 1;
const inside = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
const directions = (piece, seat) => isKing(piece)
  ? DIAGONALS : DIAGONALS.filter(([dr]) => dr === forward(seat));

function settle(winnerId, ctx) {
  const humans = ctx.players.filter(p => p.kind === "human" && p.active !== false);
  if (humans.some(p => p.id === winnerId)) {
    return Object.fromEntries(humans.map(p => [p.id, p.id === winnerId ? ctx.pot : 0]));
  }
  const base = Math.floor(ctx.pot / humans.length);
  const remainder = ctx.pot % humans.length;
  return Object.fromEntries(humans.map((p, i) => [p.id, base + (i < remainder ? 1 : 0)]));
}

function extendCaptures(board, seat, dirs, path, captured, routes) {
  const origin = path[0];
  const from = path[path.length - 1];
  const r = row(from), c = column(from);
  let extended = false;
  for (const [dr, dc] of dirs) {
    const landRow = r + 2 * dr, landColumn = c + 2 * dc;
    if (!inside(landRow, landColumn)) continue;
    const victim = (r + dr) * N + c + dc;
    const land = landRow * N + landColumn;
    const piece = board[victim];
    if (owner(piece) !== 1 - seat || captured.has(victim)) continue;
    if (!isKing(board[origin]) && isKing(piece)) continue;
    // Previously jumped pieces stay on the board until the route ends.
    if (land !== origin && board[land]) continue;
    extended = true;
    captured.add(victim);
    path.push(land);
    extendCaptures(board, seat, dirs, path, captured, routes);
    path.pop();
    captured.delete(victim);
  }
  if (!extended && captured.size) {
    const kings = Array.from(captured, square => Number(isKing(board[square])));
    routes.push({
      path: path.slice(),
      priority: [captured.size, Number(isKing(board[origin])), kings.reduce((a, b) => a + b, 0), ...kings],
    });
  }
}

function comparePriority(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function legalMoves(state) {
  if (state.over) return [];
  const {board, seat} = state;
  const captures = [];
  const quiet = [];
  for (const [from, piece] of board.entries()) {
    if (owner(piece) !== seat) continue;
    const dirs = directions(piece, seat);
    extendCaptures(board, seat, dirs, [from], new Set(), captures);
    for (const [dr, dc] of dirs) {
      const r = row(from) + dr, c = column(from) + dc;
      const to = r * N + c;
      if (inside(r, c) && !board[to]) quiet.push({path: [from, to]});
    }
  }
  if (!captures.length) return quiet;
  let best = captures[0].priority;
  for (const {priority} of captures) {
    if (comparePriority(priority, best) > 0) best = priority;
  }
  return captures.filter(route => comparePriority(route.priority, best) === 0).map(({path}) => ({path}));
}

function samePath(a, b) {
  return a.length === b.length && a.every((square, index) => square === b[index]);
}

function hash(text) {
  let value = 0;
  for (let i = 0; i < text.length; i++) value = (value * 31 + text.charCodeAt(i)) >>> 0;
  return value;
}

const game = {
  newMatch(ctx) {
    const board = Array.from({length: N * N}, (_, square) => {
      const r = row(square);
      if ((r + column(square)) % 2) return 0;
      return r < 3 ? 3 : r >= N - 3 ? 1 : 0;
    });
    return {state: {board, seat: 0, winner: null, over: false, draw: false, plies: 0}, turn: [ctx.players[0].id]};
  },

  applyMove(state, playerId, move, ctx) {
    if (state.over) throw new InvalidMove("the game is over");
    const seat = ctx.players.findIndex(p => p.id === playerId);
    if (seat !== state.seat) throw new InvalidMove("it is not your turn");
    if (!Array.isArray(move?.path)) throw new InvalidMove("that move is not allowed");
    const found = legalMoves(state).find(({path}) => samePath(path, move.path));
    if (!found) throw new InvalidMove("that move is not allowed");

    const {path} = found;
    const from = path[0], to = path[path.length - 1];
    const board = state.board.slice();
    const piece = board[from];
    const captured = [];
    board[from] = 0;
    for (let i = 1; i < path.length; i++) {
      if (Math.abs(row(path[i]) - row(path[i - 1])) !== 2) continue;
      const victim = (path[i - 1] + path[i]) / 2;
      captured.push(victim);
      board[victim] = 0;
    }
    const promoted = !isKing(piece) && row(to) === (seat === 0 ? 0 : N - 1);
    board[to] = promoted ? piece + 1 : piece;

    const next = {
      board, seat: 1 - seat, winner: null, over: false, draw: false, plies: state.plies + 1,
      last_move: {path, captured, promoted},
    };
    if (!legalMoves(next).length) {
      next.over = true;
      next.winner = seat;
      return {state: next, turn: null, payouts: settle(playerId, ctx),
        outcome: {kind: "win", winner_ids: [playerId]}};
    }
    if (next.plies >= MOVE_LIMIT) {
      next.over = true;
      next.draw = true;
      return {state: next, turn: null, payouts: settle(null, ctx), outcome: {kind: "draw"}};
    }
    return {state: next, turn: [ctx.players[next.seat].id]};
  },

  computerMove(state, playerId) {
    let best, bestScore = -1;
    for (const move of legalMoves(state)) {
      const score = hash(JSON.stringify(move.path) + "|" + playerId) % 13;
      if (score > bestScore) {
        bestScore = score;
        best = move;
      }
    }
    return best;
  },

  randomMove(state, playerId, ctx) {
    const moves = legalMoves(state);
    return moves[Math.floor(ctx.random() * moves.length)];
  },

  viewFor(state, playerId, ctx) {
    return {
      board: state.board,
      seat: state.seat,
      your_seat: ctx.players.findIndex(p => p.id === playerId),
      winner: state.winner,
      winner_name: state.winner === null ? null : ctx.players[state.winner].display_name,
      over: state.over,
      draw: state.draw,
      plies_left: MOVE_LIMIT - state.plies,
      options: legalMoves(state),
      ...(state.last_move ? {last_move: state.last_move} : {}),
    };
  },
};
