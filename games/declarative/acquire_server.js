"use strict";

// Acquire for BuildPlay. 2-4 players. A simplified tile-and-stock game:
// a 6x6 board (36 cells, row-major 0-35), four hotel chains (Tower,
// Luxor, Worldwide, Festival), and a tile bag. Each player starts with
// $6,000 and 6 tiles. On a turn the player places one tile from hand,
// then buys up to 3 shares (or passes), then draws a replacement tile.
// Placement: an isolated tile is a lone tile; a tile next to one chain
// grows it; a tile next to lone tiles founds a new chain (the player
// picks an unused chain and gets one free share); a tile next to two or
// more chains merges them - the largest chain survives (ties: the chain
// founded first survives), the defunct chains pay a majority bonus of
// $1,000 and a minority bonus of $500 and their shares are sold back
// at the defunct chain's price. A share costs 100 * min(size, 7) for a
// chain of size 2 or more (200-700). The game ends when a chain reaches
// size 11 or the tile bag runs out; final bonuses are paid per active
// chain (majority $1,000, minority $500) and the richest player wins.

const SIZE = 6;
const CELLS = 36;
const CHAINS = 4;
const START_CASH = 6000;
const HAND_SIZE = 6;
const MAX_BUY = 3;
const END_SIZE = 11;
const SUPPLY = 25;
const MAJORITY_BONUS = 1000;
const MINORITY_BONUS = 500;

function hashContext(ctx) {
  const s = ctx.players.map(function (p) { return p.id; }).join(",") + "|" + ctx.pot + "|" + ctx.players.length;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function shuffledTiles(ctx) {
  const tiles = [];
  for (let i = 0; i < CELLS; i++) tiles.push(i);
  for (let i = CELLS - 1; i > 0; i--) {
    const j = Math.floor(ctx.random() * (i + 1));
    const tmp = tiles[i];
    tiles[i] = tiles[j];
    tiles[j] = tmp;
  }
  return tiles;
}

function neighbours(idx) {
  const r = Math.floor(idx / SIZE);
  const c = idx % SIZE;
  const out = [];
  if (r > 0) out.push(idx - SIZE);
  if (r < SIZE - 1) out.push(idx + SIZE);
  if (c > 0) out.push(idx - 1);
  if (c < SIZE - 1) out.push(idx + 1);
  return out;
}

// Number of cells held by each chain on the board.
function chainSizes(board) {
  const sizes = [0, 0, 0, 0];
  for (let i = 0; i < CELLS; i++) {
    if (board[i] >= 0) sizes[board[i]]++;
  }
  return sizes;
}

function priceOf(size) {
  if (size < 2) return 0;
  return 100 * Math.min(size, 7);
}

// Seats holding the most / second most of one chain's shares.
function majorityMinority(holdings) {
  let best = 0;
  for (let i = 0; i < holdings.length; i++) {
    if (holdings[i] > best) best = holdings[i];
  }
  if (best === 0) return { major: [], minor: [] };
  const major = [];
  let second = 0;
  for (let i = 0; i < holdings.length; i++) {
    if (holdings[i] === best) major.push(i);
    else if (holdings[i] > second) second = holdings[i];
  }
  const minor = [];
  if (second > 0) {
    for (let i = 0; i < holdings.length; i++) {
      if (holdings[i] === second) minor.push(i);
    }
  }
  return { major: major, minor: minor };
}

// Split a bonus evenly among seats; any remainder goes to the first
// seat in the list.
function splitBonus(amount, seats) {
  const out = {};
  if (seats.length === 0) return out;
  const share = Math.floor(amount / seats.length);
  const rem = amount - share * seats.length;
  for (let i = 0; i < seats.length; i++) {
    out[seats[i]] = share + (i === 0 ? rem : 0);
  }
  return out;
}

// Bonus cash each seat earns for one chain: majority 1000, minority
// 500, split among ties. holdings is shares per seat for that chain.
function chainBonus(holdings) {
  const mm = majorityMinority(holdings);
  const bonus = {};
  const maj = splitBonus(MAJORITY_BONUS, mm.major);
  const min = splitBonus(MINORITY_BONUS, mm.minor);
  for (const k in maj) bonus[k] = (bonus[k] || 0) + maj[k];
  for (const k in min) bonus[k] = (bonus[k] || 0) + min[k];
  return bonus;
}

// End-of-game bonuses for every active chain (size >= 2).
function endBonuses(state, sizes) {
  const bonus = [];
  for (let i = 0; i < state.cash.length; i++) bonus.push(0);
  for (let c = 0; c < CHAINS; c++) {
    if (sizes[c] < 2) continue;
    const holdings = [];
    for (let i = 0; i < state.cash.length; i++) holdings.push(state.shares[i][c]);
    const b = chainBonus(holdings);
    for (const k in b) bonus[Number(k)] += b[k];
  }
  return bonus;
}

// Wealth per seat: cash + shares at current prices + end bonuses.
function wealthOf(state) {
  const sizes = chainSizes(state.board);
  const bonus = endBonuses(state, sizes);
  const wealth = [];
  for (let i = 0; i < state.cash.length; i++) {
    let w = state.cash[i] + bonus[i];
    for (let c = 0; c < CHAINS; c++) {
      w += state.shares[i][c] * priceOf(sizes[c]);
    }
    wealth.push(w);
  }
  return wealth;
}

function winnersOf(state) {
  const wealth = wealthOf(state);
  let best = -Infinity;
  for (let i = 0; i < wealth.length; i++) {
    if (wealth[i] > best) best = wealth[i];
  }
  const w = [];
  for (let i = 0; i < wealth.length; i++) {
    if (wealth[i] === best) w.push(i);
  }
  return w;
}

function endPayouts(state, ctx) {
  const humans = ctx.players.filter(function (p) { return p.kind === "human"; });
  if (humans.length === 0) return {};
  const winners = winnersOf(state);
  const humanWinners = [];
  for (let i = 0; i < winners.length; i++) {
    if (ctx.players[winners[i]] && ctx.players[winners[i]].kind === "human") {
      humanWinners.push(ctx.players[winners[i]]);
    }
  }
  const recipients = humanWinners.length > 0 ? humanWinners : humans;
  const payouts = {};
  for (let i = 0; i < humans.length; i++) payouts[humans[i].id] = 0;
  const share = Math.floor(ctx.pot / recipients.length);
  for (let i = 0; i < recipients.length; i++) {
    payouts[recipients[i].id] =
      share + (i < ctx.pot - share * recipients.length ? 1 : 0);
  }
  return payouts;
}

// Turn every lone tile and every cell of the chains in `extra`
// connected to `start` (through lone tiles or cells of those chains)
// into chain c.
function floodJoin(board, start, c, extra) {
  const extraSet = extra || [];
  const stack = [start];
  const seen = {};
  seen[start] = true;
  while (stack.length > 0) {
    const cur = stack.pop();
    if (board[cur] === -2 || extraSet.indexOf(board[cur]) !== -1) board[cur] = c;
    const ns = neighbours(cur);
    for (let k = 0; k < ns.length; k++) {
      const n = ns[k];
      if (seen[n]) continue;
      if (board[n] === -2 || extraSet.indexOf(board[n]) !== -1) {
        seen[n] = true;
        stack.push(n);
      }
    }
  }
}

// Resolve placing `tile` (a cell index in the mover's hand) on the
// board. Returns the new board, cash, shares, issued counts and
// foundOrder, with merger payouts, share sales and the founder share
// already applied. The caller has already validated the move.
function resolvePlacement(state, seat, tile, chainChoice) {
  const board = state.board.slice();
  const cash = state.cash.slice();
  const shares = state.shares.map(function (s) { return s.slice(); });
  const issued = state.issued.slice();
  const foundOrder = state.foundOrder.slice();

  const adj = neighbours(tile);
  const adjChains = [];
  let adjLone = false;
  for (let k = 0; k < adj.length; k++) {
    const v = board[adj[k]];
    if (v >= 0 && adjChains.indexOf(v) === -1) adjChains.push(v);
    if (v === -2) adjLone = true;
  }

  if (adjChains.length === 0 && !adjLone) {
    board[tile] = -2;
    return { board: board, cash: cash, shares: shares, issued: issued, foundOrder: foundOrder };
  }

  if (adjChains.length === 0) {
    const available = [];
    for (let c = 0; c < CHAINS; c++) {
      if (foundOrder.indexOf(c) === -1) available.push(c);
    }
    if (available.length === 0 || chainChoice === null || chainChoice === undefined || available.indexOf(chainChoice) === -1) {
      board[tile] = -2;
      return { board: board, cash: cash, shares: shares, issued: issued, foundOrder: foundOrder };
    }
    const c = chainChoice;
    board[tile] = c;
    floodJoin(board, tile, c);
    foundOrder.push(c);
    if (issued[c] < SUPPLY) {
      shares[seat][c] += 1;
      issued[c] += 1;
    }
    return { board: board, cash: cash, shares: shares, issued: issued, foundOrder: foundOrder };
  }

  if (adjChains.length === 1) {
    const c = adjChains[0];
    board[tile] = c;
    floodJoin(board, tile, c);
    return { board: board, cash: cash, shares: shares, issued: issued, foundOrder: foundOrder };
  }

  // Merge: the largest chain survives; ties are broken by the chain
  // founded first.
  const sizes = chainSizes(board);
  let survivor = adjChains[0];
  for (let k = 1; k < adjChains.length; k++) {
    const c = adjChains[k];
    if (sizes[c] > sizes[survivor]) survivor = c;
    else if (sizes[c] === sizes[survivor] && foundOrder.indexOf(c) < foundOrder.indexOf(survivor)) survivor = c;
  }
  const defunct = adjChains.filter(function (c) { return c !== survivor; });
  for (let k = 0; k < defunct.length; k++) {
    const d = defunct[k];
    const holdings = [];
    for (let i = 0; i < cash.length; i++) holdings.push(shares[i][d]);
    const bonus = chainBonus(holdings);
    const price = priceOf(sizes[d]);
    for (let i = 0; i < cash.length; i++) {
      if (bonus[i]) cash[i] += bonus[i];
      if (shares[i][d] > 0) {
        cash[i] += shares[i][d] * price;
        issued[d] -= shares[i][d];
        shares[i][d] = 0;
      }
    }
    const at = foundOrder.indexOf(d);
    if (at !== -1) foundOrder.splice(at, 1);
  }
  board[tile] = survivor;
  floodJoin(board, tile, survivor, defunct);
  return { board: board, cash: cash, shares: shares, issued: issued, foundOrder: foundOrder };
}

// End the mover's turn: draw a replacement tile and pass to the next
// seat. Ends the game when the bag runs out or a chain reaches size 11.
function endTurn(state, seat, cash, shares, issued, lastMove, ctx) {
  const n = ctx.players.length;
  const hands = state.hands.map(function (h) { return h.slice(); });
  const bag = state.bag.slice();
  if (bag.length > 0) hands[seat].push(bag.pop());
  const nextSeat = (seat + 1) % n;
  const next = {
    board: state.board.slice(),
    hands: hands,
    bag: bag,
    cash: cash,
    shares: shares,
    issued: issued,
    foundOrder: state.foundOrder.slice(),
    phase: "place",
    bought: 0,
    seat: nextSeat,
    over: false,
    winners: [],
    lastMove
  };
  const sizes = chainSizes(next.board);
  let biggest = 0;
  for (let c = 0; c < CHAINS; c++) {
    if (sizes[c] > biggest) biggest = sizes[c];
  }
  if (bag.length === 0 || biggest >= END_SIZE) {
    next.over = true;
    next.winners = winnersOf(next);
    return { state: next, turn: null, payouts: endPayouts(next, ctx) };
  }
  return { state: next, turn: [ctx.players[nextSeat].id] };
}


function acquisitionMoves(state, seat, sizes) {
  if (state.over || seat !== state.seat) return [];
  if (state.phase === "buy") {
    const buys = sizes.flatMap((size, chain) => size >= 2 && state.issued[chain] < SUPPLY &&
      state.cash[seat] >= priceOf(size) && state.bought < MAX_BUY ? [{action:"buy",chain}] : []);
    return [...buys,{action:"pass"}];
  }
  const unclaimed = sizes.flatMap((_, chain) => state.foundOrder.includes(chain) ? [] : [chain]);
  return state.hands[seat].flatMap(tile => {
    const adj = neighbours(tile).map(cell => state.board[cell]);
    const founding = adj.includes(-2) && adj.every(value => value < 0) && unclaimed.length > 0;
    return (founding ? unclaimed : [null]).map(chain => ({action:"place",tile,chain}));
  });
}
const game = {
  name: "Acquire",

  newMatch(ctx) {
    const tiles = shuffledTiles(ctx);
    const n = ctx.players.length;
    const hands = [];
    for (let s = 0; s < n; s++) hands.push([]);
    for (let i = 0; i < HAND_SIZE; i++) {
      for (let s = 0; s < n; s++) hands[s].push(tiles[i * n + s]);
    }
    const bag = tiles.slice(HAND_SIZE * n);
    const board = [];
    for (let i = 0; i < CELLS; i++) board.push(-1);
    const state = {
      board: board,
      hands: hands,
      bag: bag,
      cash: ctx.players.map(function () { return START_CASH; }),
      shares: ctx.players.map(function () { return [0, 0, 0, 0]; }),
      issued: [0, 0, 0, 0],
      foundOrder: [],
      phase: "place",
      bought: 0,
      seat: 0,
      over: false,
      winners: []
    };
    return { state: state, turn: [ctx.players[0].id] };
  },

  viewFor(state, playerId, ctx) {
    const seat = playerId === null ? -1 : ctx.players.findIndex(function (p) { return p.id === playerId; });
    const sizes = chainSizes(state.board);
    const bonus = state.over ? endBonuses(state, sizes) : state.cash.map(function () { return 0; });
    const wealth = [];
    for (let i = 0; i < state.cash.length; i++) {
      let w = state.cash[i] + bonus[i];
      for (let c = 0; c < CHAINS; c++) w += state.shares[i][c] * priceOf(sizes[c]);
      wealth.push(w);
    }
    return {
      seat: state.seat,
      choices: acquisitionMoves(state, seat, sizes),
      prices: sizes.map(priceOf),
      board: state.board.slice(),
      hand: seat >= 0 ? state.hands[seat].slice() : null,
      cash: state.cash.slice(),
      shares: state.shares.map(function (s) { return s.slice(); }),
      issued: state.issued.slice(),
      sizes: sizes,
      phase: state.phase,
      bought: state.bought,
      bagCount: state.bag.length,
      over: state.over,
      winners: state.winners.slice(),
      wealth: wealth,
      ...(state.lastMove ? { lastMove: state.lastMove } : {})
    };
  },

  applyMove(state, playerId, move, ctx) {
    if (state.over) throw new InvalidMove("the game is over");
    if (!move || typeof move !== "object" || (move.action !== "place" && move.action !== "buy" && move.action !== "pass")) {
      throw new InvalidMove("send a valid move");
    }
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    if (seat === -1) throw new InvalidMove("you are not in this match");
    if (seat !== state.seat) throw new InvalidMove("that move is not allowed");

    if (move.action === "place") {
      if (state.phase !== "place") throw new InvalidMove("that move is not allowed");
      if (!Number.isInteger(move.tile) || move.tile < 0 || move.tile >= CELLS) throw new InvalidMove("send a valid move");
      const hand = state.hands[seat];
      const at = hand.indexOf(move.tile);
      if (at === -1) throw new InvalidMove("that tile is not in your hand");
      const adj = neighbours(move.tile);
      const adjChains = [];
      let adjLone = false;
      for (let k = 0; k < adj.length; k++) {
        const v = state.board[adj[k]];
        if (v >= 0 && adjChains.indexOf(v) === -1) adjChains.push(v);
        if (v === -2) adjLone = true;
      }
      const available = [];
      for (let c = 0; c < CHAINS; c++) {
        if (state.foundOrder.indexOf(c) === -1) available.push(c);
      }
      const founding = adjChains.length === 0 && adjLone && available.length > 0;
      if (founding) {
        if (!Number.isInteger(move.chain) || available.indexOf(move.chain) === -1) {
          throw new InvalidMove("choose an unused chain to found");
        }
      } else if (move.chain !== null && move.chain !== undefined) {
        throw new InvalidMove("that move is not allowed");
      }
      const res = resolvePlacement(state, seat, move.tile, founding ? move.chain : null);
      const chain = res.board[move.tile];
      const kind = chain < 0 ? "independent" : founding ? "found" : adjChains.length > 1 ? "merge" : "grow";
      const lastMove = { kind, tile: move.tile, ...(chain >= 0 ? { chain } : {}) };
      const hands = state.hands.map(function (h) { return h.slice(); });
      hands[seat].splice(at, 1);
      const sizes = chainSizes(res.board);
      let biggest = 0;
      for (let c = 0; c < CHAINS; c++) {
        if (sizes[c] > biggest) biggest = sizes[c];
      }
      const next = {
        board: res.board,
        hands: hands,
        bag: state.bag.slice(),
        cash: res.cash,
        shares: res.shares,
        issued: res.issued,
        foundOrder: res.foundOrder,
        phase: biggest >= END_SIZE ? "place" : "buy",
        bought: 0,
        seat: seat,
        over: false,
        winners: [],
        lastMove
      };
      if (biggest >= END_SIZE) {
        next.over = true;
        next.winners = winnersOf(next);
        return { state: next, turn: null, payouts: endPayouts(next, ctx) };
      }
      return { state: next, turn: [ctx.players[seat].id] };
    }

    if (move.action === "buy") {
      if (state.phase !== "buy") throw new InvalidMove("that move is not allowed");
      if (!Number.isInteger(move.chain) || move.chain < 0 || move.chain >= CHAINS) throw new InvalidMove("send a valid move");
      const sizes = chainSizes(state.board);
      if (sizes[move.chain] < 2) throw new InvalidMove("that chain is not on the board");
      const price = priceOf(sizes[move.chain]);
      if (state.cash[seat] < price) throw new InvalidMove("you cannot afford that share");
      if (state.issued[move.chain] >= SUPPLY) throw new InvalidMove("that share is not available");
      if (state.bought >= MAX_BUY) throw new InvalidMove("that move is not allowed");
      const cash = state.cash.slice();
      const shares = state.shares.map(function (s) { return s.slice(); });
      const issued = state.issued.slice();
      cash[seat] -= price;
      shares[seat][move.chain] += 1;
      issued[move.chain] += 1;
      const bought = state.bought + 1;
      const lastMove = { kind: "buy", chain: move.chain };
      if (bought >= MAX_BUY) return endTurn(state, seat, cash, shares, issued, lastMove, ctx);
      const next = {
        board: state.board.slice(),
        hands: state.hands.map(function (h) { return h.slice(); }),
        bag: state.bag.slice(),
        cash: cash,
        shares: shares,
        issued: issued,
        foundOrder: state.foundOrder.slice(),
        phase: "buy",
        bought: bought,
        seat: seat,
        over: false,
        winners: [],
        lastMove
      };
      return { state: next, turn: [ctx.players[seat].id] };
    }

    // pass: only legal in the buy phase.
    if (state.phase !== "buy") throw new InvalidMove("that move is not allowed");
    return endTurn(state, seat, state.cash.slice(), state.shares.map(function (s) { return s.slice(); }), state.issued.slice(), { kind: "pass" }, ctx);
  },

  computerMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    if (state.phase === "place") {
      const hand = state.hands[seat];
      let best = null;
      for (let k = 0; k < hand.length; k++) {
        const tile = hand[k];
        const adj = neighbours(tile);
        const adjChains = [];
        let adjLone = false;
        for (let m = 0; m < adj.length; m++) {
          const v = state.board[adj[m]];
          if (v >= 0 && adjChains.indexOf(v) === -1) adjChains.push(v);
          if (v === -2) adjLone = true;
        }
        const sizes = chainSizes(state.board);
        let score = 0;
        let founding = false;
        if (adjChains.length >= 2) {
          let biggest = 0;
          for (let m = 0; m < adjChains.length; m++) {
            if (sizes[adjChains[m]] > biggest) biggest = sizes[adjChains[m]];
          }
          score = 100 + biggest;
        } else if (adjChains.length === 1) {
          score = 50 + sizes[adjChains[0]];
        } else if (adjLone) {
          score = 20;
          founding = true;
        }
        if (best === null || score > best.score) {
          best = { tile: tile, score: score, founding: founding, tied: [{ tile: tile, founding: founding }] };
        } else if (score === best.score) {
          best.tied.push({ tile: tile, founding: founding });
        }
      }
      const pick = best.tied[Math.floor(ctx.random() * best.tied.length)];
      let chain = null;
      if (pick.founding) {
        const available = [];
        for (let c = 0; c < CHAINS; c++) {
          if (state.foundOrder.indexOf(c) === -1) available.push(c);
        }
        chain = available.length > 0 ? available[Math.floor(ctx.random() * available.length)] : null;
      }
      return { action: "place", tile: pick.tile, chain: chain };
    }
    const sizes = chainSizes(state.board);
    let bestChain = -1;
    let bestSize = -1;
    for (let c = 0; c < CHAINS; c++) {
      if (sizes[c] >= 2 && state.issued[c] < SUPPLY && state.cash[seat] >= priceOf(sizes[c]) && sizes[c] > bestSize) {
        bestSize = sizes[c];
        bestChain = c;
      }
    }
    if (bestChain === -1 || state.bought >= MAX_BUY) return { action: "pass" };
    return { action: "buy", chain: bestChain };
  },

  randomMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    if (state.phase === "place") {
      const hand = state.hands[seat];
      const tile = hand[Math.floor(ctx.random() * hand.length)];
      const adj = neighbours(tile);
      const adjChains = [];
      let adjLone = false;
      for (let k = 0; k < adj.length; k++) {
        const v = state.board[adj[k]];
        if (v >= 0 && adjChains.indexOf(v) === -1) adjChains.push(v);
        if (v === -2) adjLone = true;
      }
      let chain = null;
      if (adjChains.length === 0 && adjLone) {
        const available = [];
        for (let c = 0; c < CHAINS; c++) {
          if (state.foundOrder.indexOf(c) === -1) available.push(c);
        }
        if (available.length > 0) chain = available[Math.floor(ctx.random() * available.length)];
      }
      return { action: "place", tile: tile, chain: chain };
    }
    const sizes = chainSizes(state.board);
    const options = [];
    for (let c = 0; c < CHAINS; c++) {
      if (sizes[c] >= 2 && state.issued[c] < SUPPLY && state.cash[seat] >= priceOf(sizes[c]) && state.bought < MAX_BUY) {
        options.push(c);
      }
    }
    if (options.length > 0 && ctx.random() < 0.6) {
      return { action: "buy", chain: options[Math.floor(ctx.random() * options.length)] };
    }
    return { action: "pass" };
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
    const tied = winners => winners.length === 1 ? win(winners) : {kind: 'draw'};
    return tied(state.winners);
  }
  const applyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {
    const result = applyMove.call(this, state, playerId, move, ctx);
    if (result.turn !== null || result.outcome !== undefined) return result;
    return { ...result, outcome: matchOutcomeFromRules(result.state, ctx) };
  };
}
