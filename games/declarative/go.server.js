// GO_SIZE is supplied by the package builder.
const GO_EMPTY = -1;
const GO_KOMI = 7.5;
const GO_CELLS = GO_SIZE * GO_SIZE;
const GO_NEIGHBORS = Array.from({ length: GO_CELLS }, (_, cell) => {
  const row = Math.floor(cell / GO_SIZE);
  const col = cell % GO_SIZE;
  const neighbors = [];
  if (row > 0) neighbors.push(cell - GO_SIZE);
  if (row < GO_SIZE - 1) neighbors.push(cell + GO_SIZE);
  if (col > 0) neighbors.push(cell - 1);
  if (col < GO_SIZE - 1) neighbors.push(cell + 1);
  return neighbors;
});

function goGroup(board, start) {
  const color = board[start];
  const cells = [start];
  const seen = new Set(cells);
  const liberties = new Set();
  for (let i = 0; i < cells.length; i++) {
    for (const next of GO_NEIGHBORS[cells[i]]) {
      if (board[next] === GO_EMPTY) liberties.add(next);
      if (board[next] !== color || seen.has(next)) continue;
      seen.add(next);
      cells.push(next);
    }
  }
  return { cells, liberties };
}

// Four ternary intersections fit in one printable ASCII character. Skipping
// the quote and backslash keeps the encoding compact when serialized as JSON.
const GO_ALPHABET = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i))
  .filter(char => char !== '"' && char !== '\\').join('');

function goPosition(board) {
  let code = '';
  for (let i = 0; i < GO_CELLS; i += 4) {
    let chunk = 0;
    for (let j = i; j < Math.min(i + 4, GO_CELLS); j++) chunk = 3 * chunk + board[j] + 1;
    code += GO_ALPHABET[chunk];
  }
  return code;
}

function goCountKey(counts) {
  return counts.join(',');
}

function goPlacementFinder(state) {
  const board = state.board;
  const groups = [];
  for (let cell = 0; cell < GO_CELLS; cell++) {
    if (board[cell] === GO_EMPTY || groups[cell]) continue;
    const group = goGroup(board, cell);
    for (const member of group.cells) groups[member] = group;
  }
  const seat = state.turn;
  return cell => {
    if (board[cell] !== GO_EMPTY) return null;
    const enemies = new Set();
    let survives = false;
    let friends = 0;
    let spaces = 0;
    for (const next of GO_NEIGHBORS[cell]) {
      if (board[next] === GO_EMPTY) {
        survives = true;
        spaces++;
      } else if (board[next] === seat) {
        if (groups[next].liberties.size > 1) survives = true;
        friends++;
      } else if (groups[next].liberties.size === 1) {
        enemies.add(groups[next]);
      }
    }
    if (!survives && !enemies.size) return null;
    const captured = Array.from(enemies).flatMap(group => group.cells);
    const counts = state.counts.slice();
    counts[seat]++;
    counts[1 - seat] -= captured.length;
    const countKey = goCountKey(counts);
    const previous = state.positions[countKey];
    if (previous) {
      const candidate = goPlacedBoard(board, cell, seat, captured);
      if (previous.includes(goPosition(candidate))) return null;
    }
    return { captured, counts, countKey, friends, spaces };
  };
}

function goPlacedBoard(board, cell, seat, captured) {
  const next = board.slice();
  next[cell] = seat;
  for (const taken of captured) next[taken] = GO_EMPTY;
  return next;
}

function goPlacements(state) {
  const find = goPlacementFinder(state);
  const placements = [];
  for (let cell = 0; cell < GO_CELLS; cell++) {
    const placement = find(cell);
    if (placement) placements.push({ cell, ...placement });
  }
  return placements;
}

function goArea(board, dead) {
  const marked = new Set(dead);
  const live = board.map((color, cell) => marked.has(cell) ? GO_EMPTY : color);
  const territory = Array(GO_CELLS).fill(GO_EMPTY);
  const seen = new Set();
  const scores = [0, GO_KOMI];
  for (let cell = 0; cell < GO_CELLS; cell++) {
    if (live[cell] !== GO_EMPTY) {
      scores[live[cell]]++;
      continue;
    }
    if (seen.has(cell)) continue;
    const region = [cell];
    const border = new Set();
    seen.add(cell);
    for (let i = 0; i < region.length; i++) {
      for (const next of GO_NEIGHBORS[region[i]]) {
        if (live[next] !== GO_EMPTY) border.add(live[next]);
        else if (!seen.has(next)) {
          seen.add(next);
          region.push(next);
        }
      }
    }
    if (border.size !== 1) continue;
    const owner = border.values().next().value;
    scores[owner] += region.length;
    for (const next of region) territory[next] = owner;
  }
  return { scores, territory };
}

function goScoringMoves(state) {
  const moves = [{ action: 'accept' }, { action: 'resume' }];
  for (let cell = 0; cell < GO_CELLS; cell++) {
    if (state.board[cell] !== GO_EMPTY) moves.push({ action: 'mark', cell });
  }
  return moves;
}

function goFinish(state, winner, ctx, departed = null) {
  state.phase = 'finished';
  state.winner = winner;
  const victor = ctx.players[winner];
  const humans = ctx.players.filter(p => p.kind === 'human' && p.active !== false);
  const recipients = victor.kind === 'human' && victor.active !== false && victor.id !== departed
    ? [victor] : humans;
  const payouts = {};
  for (const [i, player] of recipients.entries()) {
    payouts[player.id] = Math.floor(ctx.pot / recipients.length) + (i < ctx.pot % recipients.length ? 1 : 0);
  }
  return { state, turn: null, payouts };
}

const game = {
  newMatch(ctx) {
    const board = Array(GO_CELLS).fill(GO_EMPTY);
    const state = {
      board, counts: [0, 0], captures: [0, 0], positions: { '0,0': [goPosition(board)] },
      turn: 0, phase: 'play', passes: 0, approved: false, dead: [],
      winner: null, last: null
    };
    return { state, turn: [ctx.players[0].id] };
  },

  applyMove(state, id, move, ctx) {
    const seat = state.turn;
    if (state.phase === 'finished' || ctx.players[seat].id !== id || !move ||
        typeof move !== 'object' || Array.isArray(move)) throw new InvalidMove('Illegal Go move');
    const action = move.action;
    const usesCell = action === 'place' || action === 'mark';
    if (Object.keys(move).length !== (usesCell ? 2 : 1) ||
        (usesCell && (!Number.isInteger(move.cell) || move.cell < 0 || move.cell >= GO_CELLS))) {
      throw new InvalidMove('Illegal Go move');
    }

    const next = { ...state, last: { seat, ...move, captured: [] } };
    if (action === 'resign') return goFinish(next, 1 - seat, ctx);
    if (state.phase === 'play' && action === 'place') {
      const placement = goPlacementFinder(state)(move.cell);
      if (!placement) throw new InvalidMove('Illegal Go move');
      const { captured, counts, countKey } = placement;
      next.board = goPlacedBoard(state.board, move.cell, seat, captured);
      next.positions = { ...state.positions,
        [countKey]: [...(state.positions[countKey] || []), goPosition(next.board)] };
      next.counts = counts;
      next.captures = state.captures.slice();
      next.captures[seat] += captured.length;
      next.last.captured = captured;
      next.passes = 0;
      next.turn = 1 - seat;
    } else if (state.phase === 'play' && action === 'pass') {
      next.passes++;
      next.turn = 1 - seat;
      if (next.passes === 2) next.phase = 'scoring';
    } else if (state.phase === 'scoring' && action === 'mark' && state.board[move.cell] !== GO_EMPTY) {
      const dead = new Set(state.dead);
      const remove = dead.has(move.cell);
      for (const cell of goGroup(state.board, move.cell).cells) {
        if (remove) dead.delete(cell);
        else dead.add(cell);
      }
      next.dead = Array.from(dead).sort((a, b) => a - b);
      next.approved = false;
    } else if (state.phase === 'scoring' && action === 'accept') {
      if (state.approved) {
        const { scores } = goArea(state.board, state.dead);
        return goFinish(next, scores[0] > scores[1] ? 0 : 1, ctx);
      }
      next.approved = true;
      next.turn = 1 - seat;
    } else if (state.phase === 'scoring' && action === 'resume') {
      next.passes = 0;
      next.approved = false;
      next.dead = [];
      next.phase = 'play';
    } else {
      throw new InvalidMove('Illegal Go move');
    }
    return { state: next, turn: [ctx.players[next.turn].id] };
  },

  viewFor(state, id, ctx) {
    const { board, captures, turn, phase, passes, approved, dead, winner, last } = state;
    const active = phase !== 'finished' && id === ctx.players[turn].id;
    const legal = !active ? [] : phase === 'play'
      ? [...goPlacements(state).map(({ cell }) => ({ action: 'place', cell })), { action: 'pass' }]
      : goScoringMoves(state);
    if (active) legal.push({ action: 'resign' });
    const scored = phase === 'scoring' || (phase === 'finished' && last.action === 'accept');
    const area = scored ? goArea(board, dead) : { scores: null, territory: [] };
    return { board, captures, turn, phase, passes, approved, dead, winner, last, legal, ...area };
  },

  randomMove(state, id, ctx) {
    if (state.phase === 'scoring') return { action: 'accept' };
    const moves = goPlacements(state);
    if (!moves.length || ctx.random() < 0.09) return { action: 'pass' };
    return { action: 'place', cell: moves[Math.floor(ctx.random() * moves.length)].cell };
  },

  computerMove(state, id, ctx) {
    if (state.phase === 'scoring') return { action: 'accept' };
    const { territory } = goArea(state.board, []);
    const settled = state.counts[0] > 0 && state.counts[1] > 0;
    let bestCell = null;
    let bestScore = -Infinity;
    for (const move of goPlacements(state)) {
      const { cell, captured, friends, spaces } = move;
      if (settled && territory[cell] === state.turn && !captured.length) continue;
      const col = cell % GO_SIZE;
      const row = Math.floor(cell / GO_SIZE);
      const edge = Math.min(col, row, GO_SIZE - 1 - col, GO_SIZE - 1 - row);
      let merit = captured.length * 5 + spaces * 0.6 + Math.min(friends, 2) * 0.4;
      if (edge === (GO_SIZE === 9 ? 2 : 3)) merit += 1;
      if (edge === 0) merit -= 0.8;
      if (spaces <= 1 && !friends && !captured.length) merit -= 3;
      const score = merit + ctx.random() * 0.8;
      if (score > bestScore) {
        bestScore = score;
        bestCell = cell;
      }
    }
    if (bestCell === null || (settled && bestScore < 1.9)) return { action: 'pass' };
    return { action: 'place', cell: bestCell };
  },

  playerLeft(state, id, ctx) {
    if (state.phase === 'finished') return goFinish({ ...state }, state.winner, ctx);
    const seat = ctx.players.findIndex(player => player.id === id);
    return goFinish({ ...state, last: { action: 'leave', seat, captured: [] } }, 1 - seat, ctx, id);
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
