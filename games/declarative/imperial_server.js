"use strict";

// Imperial for BuildPlay, 2-4 players. A heavily simplified investment
// game after the classic Imperial board game (Mac Gerdts).
//
// Map: 8 regions.
//   regions: 0 Vienna (Austria-Hungary home), 1 Paris (France home),
//            2 Berlin (Germany home), 3 London (Britain home),
//            4 Belgium, 5 Spain, 6 Italy, 7 Balkans (neutral).
//   links:  0-2, 0-6, 0-7, 1-2, 1-4, 1-5, 1-3, 2-4, 2-7, 3-4, 4-5, 5-6, 6-7.
// Powers (fixed): 0 Austria-Hungary, 1 France, 2 Germany, 3 Britain.
// Each power starts with a treasury of $10 and one army in its home
// region. Each player starts with $12 cash.
// Bonds: each power issues four bonds worth $2, $4, $6 and $9; each
// bond exists once. Buying a bond pays its value into that power's
// treasury. A player controls a power when they hold more bond value
// in it than any other player; ties go to the earliest seat. A power
// with no bonds has no controller.
//
// Play: 4 rounds. In each round every player in seat order takes
// exactly ONE action:
//   buy  - buy an available bond of a power (pay its value from cash
//          into that power's treasury).
//   move - with a power you control, move one army to an adjacent
//          region that is empty or holds your own armies.
//   build - with a power you control, pay $3 from its treasury to
//          place one army in its home region (only if the home region
//          is empty or holds that power's armies).
//   tax  - with a power you control, add $2 per region it occupies
//          to its treasury.
//   pass - take no action.
// At the end of each round every bond pays interest from the bank:
// $1 for a $2 bond, $2 for a $4 bond, $3 for a $6 bond, $4 for a $9
// bond. The game ends after the 4th round. Richest player wins:
// cash + bond values. Money left in a power's treasury does not
// count. A tie splits the pot. All information is public; there are
// no hidden hands.
//
// State: { cash: [n], bonds: [[[4] x 4] per seat] (0/1),
//          treasury: [4], owner: [8] (-1 empty, else power),
//          count: [8] (armies in the region), round: 1..4,
//          seat: seat to move, over: bool, winners: [seats] }.

var REGIONS = 8;
var POWERS = 4;
var BOND_VALUES = [2, 4, 6, 9];
var BOND_INTEREST = [1, 2, 3, 4];
var HOME = [0, 1, 2, 3];
var ADJ = [
  [2, 6, 7],
  [2, 4, 5, 3],
  [0, 1, 4, 7],
  [1, 4],
  [1, 2, 3, 5],
  [1, 4, 6],
  [0, 5, 7],
  [0, 2, 6]
];
var START_CASH = 12;
var START_TREASURY = 10;
var BUILD_COST = 3;
var TAX_PER_REGION = 2;
var ROUNDS = 4;

function cloneState(state) {
  return {
    cash: state.cash.slice(),
    bonds: state.bonds.map(function (row) {
      return row.map(function (r) { return r.slice(); });
    }),
    treasury: state.treasury.slice(),
    owner: state.owner.slice(),
    count: state.count.slice(),
    round: state.round,
    seat: state.seat,
    over: state.over,
    winners: state.winners.slice()
  };
}

// Total bond value a seat holds in a power.
function bondValueOf(state, seat, power) {
  var total = 0;
  for (var b = 0; b < 4; b++) {
    if (state.bonds[seat][power][b]) total += BOND_VALUES[b];
  }
  return total;
}

// Seat holding a bond certificate, or -1 when it is unowned.
function bondOwner(state, power, bond) {
  for (var s = 0; s < state.cash.length; s++) {
    if (state.bonds[s][power][bond]) return s;
  }
  return -1;
}

// Seat controlling a power: most bond value, ties to the earliest
// seat. -1 when nobody holds any bond in the power.
function controllerOf(state, power) {
  var best = 0;
  var seat = -1;
  for (var s = 0; s < state.cash.length; s++) {
    var value = bondValueOf(state, s, power);
    if (value > best) {
      best = value;
      seat = s;
    }
  }
  return seat;
}

function controllersOf(state) {
  var out = [];
  for (var p = 0; p < POWERS; p++) out.push(controllerOf(state, p));
  return out;
}

// Regions occupied by a power (at least one army there).
function regionsOf(state, power) {
  var n = 0;
  for (var r = 0; r < REGIONS; r++) {
    if (state.owner[r] === power) n++;
  }
  return n;
}

// Interest one seat earns from all their bonds in one round.
function interestOf(bondsRow) {
  var total = 0;
  for (var p = 0; p < POWERS; p++) {
    for (var b = 0; b < 4; b++) {
      if (bondsRow[p][b]) total += BOND_INTEREST[b];
    }
  }
  return total;
}

function wealthOf(state) {
  var wealth = [];
  for (var s = 0; s < state.cash.length; s++) {
    var w = state.cash[s];
    for (var p = 0; p < POWERS; p++) w += bondValueOf(state, s, p);
    wealth.push(w);
  }
  return wealth;
}

function winnersOf(state) {
  var wealth = wealthOf(state);
  var best = -Infinity;
  for (var i = 0; i < wealth.length; i++) {
    if (wealth[i] > best) best = wealth[i];
  }
  var w = [];
  for (var j = 0; j < wealth.length; j++) {
    if (wealth[j] === best) w.push(j);
  }
  return w;
}

function endPayouts(state, ctx) {
  var humans = ctx.players.filter(function (p) { return p.kind === "human"; });
  if (humans.length === 0) return {};
  var winners = winnersOf(state);
  var humanWinners = [];
  for (var i = 0; i < winners.length; i++) {
    if (ctx.players[winners[i]] && ctx.players[winners[i]].kind === "human") {
      humanWinners.push(ctx.players[winners[i]]);
    }
  }
  var recipients = humanWinners.length > 0 ? humanWinners : humans;
  var payouts = {};
  for (var h = 0; h < humans.length; h++) payouts[humans[h].id] = 0;
  var share = Math.floor(ctx.pot / recipients.length);
  for (var r = 0; r < recipients.length; r++) {
    payouts[recipients[r].id] =
      share + (r < ctx.pot - share * recipients.length ? 1 : 0);
  }
  return payouts;
}

// Advance after the acting player's move: next seat in the round, or
// pay interest and start the next round, or end the game after round 4.
function advance(state, ctx) {
  var n = ctx.players.length;
  if (state.seat + 1 < n) {
    var next = cloneState(state);
    next.seat = state.seat + 1;
    return { state: next, turn: [ctx.players[next.seat].id] };
  }
  var cash = state.cash.slice();
  for (var s = 0; s < n; s++) cash[s] += interestOf(state.bonds[s]);
  if (state.round >= ROUNDS) {
    var end = cloneState(state);
    end.cash = cash;
    end.over = true;
    end.winners = winnersOf(end);
    return { state: end, turn: null, payouts: endPayouts(end, ctx) };
  }
  var nextRound = cloneState(state);
  nextRound.cash = cash;
  nextRound.round = state.round + 1;
  nextRound.seat = 0;
  return { state: nextRound, turn: [ctx.players[0].id] };
}

function hasExtraKeys(move, allowed) {
  for (var key in move) {
    if (allowed.indexOf(key) === -1) return true;
  }
  return false;
}

function isIntIn(value, lo, hi) {
  return Number.isInteger(value) && value >= lo && value <= hi;
}

// Every legal move for a seat (pass is always available).
function legalMoves(state, seat) {
  var moves = [];
  var cash = state.cash[seat];
  for (var p = 0; p < POWERS; p++) {
    for (var b = 0; b < 4; b++) {
      if (bondOwner(state, p, b) === -1 && cash >= BOND_VALUES[b]) {
        moves.push({ action: "buy", power: p, bond: b });
      }
    }
  }
  for (var q = 0; q < POWERS; q++) {
    if (controllerOf(state, q) !== seat) continue;
    for (var f = 0; f < REGIONS; f++) {
      if (state.owner[f] !== q || state.count[f] <= 0) continue;
      for (var k = 0; k < ADJ[f].length; k++) {
        var to = ADJ[f][k];
        if (state.owner[to] === -1 || state.owner[to] === q) {
          moves.push({ action: "move", power: q, from: f, to: to });
        }
      }
    }
    var home = HOME[q];
    if (state.treasury[q] >= BUILD_COST &&
        (state.owner[home] === -1 || state.owner[home] === q)) {
      moves.push({ action: "build", power: q });
    }
    moves.push({ action: "tax", power: q });
  }
  moves.push({ action: "pass" });
  return moves;
}

const game = {
  newMatch(ctx) {
    var n = ctx.players.length;
    var cash = [];
    var bonds = [];
    for (var s = 0; s < n; s++) {
      cash.push(START_CASH);
      bonds.push([[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    }
    return {
      state: {
        cash: cash,
        bonds: bonds,
        treasury: [START_TREASURY, START_TREASURY, START_TREASURY, START_TREASURY],
        owner: [0, 1, 2, 3, -1, -1, -1, -1],
        count: [1, 1, 1, 1, 0, 0, 0, 0],
        round: 1,
        seat: 0,
        over: false,
        winners: []
      },
      turn: [ctx.players[0].id]
    };
  },

  applyMove(state, playerId, move, ctx) {
    if (state.over) throw new InvalidMove("the game is over");
    if (!move || typeof move !== "object" || typeof move.action !== "string") {
      throw new InvalidMove("send a valid move");
    }
    var seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    if (seat === -1) throw new InvalidMove("you are not in this match");
    if (seat !== state.seat) throw new InvalidMove("that move is not allowed");

    if (move.action === "buy") {
      if (hasExtraKeys(move, ["action", "power", "bond"]) ||
          !isIntIn(move.power, 0, POWERS - 1) || !isIntIn(move.bond, 0, 3)) {
        throw new InvalidMove("send a valid move");
      }
      if (bondOwner(state, move.power, move.bond) !== -1) {
        throw new InvalidMove("that bond is not available");
      }
      var price = BOND_VALUES[move.bond];
      if (state.cash[seat] < price) throw new InvalidMove("you cannot afford that bond");
      var bought = cloneState(state);
      bought.cash[seat] -= price;
      bought.bonds[seat][move.power][move.bond] = 1;
      bought.treasury[move.power] += price;
      return advance(bought, ctx);
    }

    if (move.action === "move") {
      if (hasExtraKeys(move, ["action", "power", "from", "to"]) ||
          !isIntIn(move.power, 0, POWERS - 1) ||
          !isIntIn(move.from, 0, REGIONS - 1) || !isIntIn(move.to, 0, REGIONS - 1)) {
        throw new InvalidMove("send a valid move");
      }
      if (controllerOf(state, move.power) !== seat) {
        throw new InvalidMove("you do not control that power");
      }
      if (state.owner[move.from] !== move.power || state.count[move.from] <= 0) {
        throw new InvalidMove("there is no army of that power there");
      }
      if (ADJ[move.from].indexOf(move.to) === -1) {
        throw new InvalidMove("those regions are not adjacent");
      }
      if (state.owner[move.to] !== -1 && state.owner[move.to] !== move.power) {
        throw new InvalidMove("that region is occupied by another power");
      }
      var moved = cloneState(state);
      moved.count[move.from] -= 1;
      if (moved.count[move.from] === 0) moved.owner[move.from] = -1;
      if (moved.owner[move.to] === -1) {
        moved.owner[move.to] = move.power;
        moved.count[move.to] = 1;
      } else {
        moved.count[move.to] += 1;
      }
      return advance(moved, ctx);
    }

    if (move.action === "build") {
      if (hasExtraKeys(move, ["action", "power"]) || !isIntIn(move.power, 0, POWERS - 1)) {
        throw new InvalidMove("send a valid move");
      }
      if (controllerOf(state, move.power) !== seat) {
        throw new InvalidMove("you do not control that power");
      }
      var home = HOME[move.power];
      if (state.owner[home] !== -1 && state.owner[home] !== move.power) {
        throw new InvalidMove("your home region is occupied by another power");
      }
      if (state.treasury[move.power] < BUILD_COST) {
        throw new InvalidMove("your power cannot afford an army");
      }
      var built = cloneState(state);
      built.treasury[move.power] -= BUILD_COST;
      if (built.owner[home] === -1) {
        built.owner[home] = move.power;
        built.count[home] = 1;
      } else {
        built.count[home] += 1;
      }
      return advance(built, ctx);
    }

    if (move.action === "tax") {
      if (hasExtraKeys(move, ["action", "power"]) || !isIntIn(move.power, 0, POWERS - 1)) {
        throw new InvalidMove("send a valid move");
      }
      if (controllerOf(state, move.power) !== seat) {
        throw new InvalidMove("you do not control that power");
      }
      var taxed = cloneState(state);
      taxed.treasury[move.power] += TAX_PER_REGION * regionsOf(state, move.power);
      return advance(taxed, ctx);
    }

    if (move.action === "pass") {
      if (hasExtraKeys(move, ["action"])) {
        throw new InvalidMove("send a valid move");
      }
      return advance(cloneState(state), ctx);
    }

    throw new InvalidMove("send a valid move");
  },

  computerMove(state, playerId, ctx) {
    var seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    // Bonds earn interest and keep their face value in the final score.
    // Military actions change only board positions or national treasuries.
    var best = { action: "pass" };
    for (var move of legalMoves(state, seat)) {
      if (move.action === "buy" && (best.action === "pass" ||
          BOND_INTEREST[move.bond] > BOND_INTEREST[best.bond])) {
        best = move;
      }
    }
    return best;
  },

  randomMove(state, playerId, ctx) {
    var seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    var options = legalMoves(state, seat);
    return options[Math.floor(ctx.random() * options.length)];
  },

  // No hidden information in Imperial: every viewer sees the same view.
  viewFor(state, playerId, ctx) {
    return {
      cash: state.cash.slice(),
      bonds: state.bonds.map(function (row) {
        return row.map(function (r) { return r.slice(); });
      }),
      treasury: state.treasury.slice(),
      owner: state.owner.slice(),
      count: state.count.slice(),
      round: state.round,
      seat: state.seat,
      over: state.over,
      winners: state.winners.slice(),
      ...(state.last_move ? { last_move: state.last_move } : {}),
      wealth: wealthOf(state),
      controllers: controllersOf(state)
    };
  }
};

{
  function available(state,seat){return legalMoves(state,seat);}
  const viewFor=game.viewFor;
  game.viewFor=function(state,id,ctx){
    const view=viewFor.call(this,state,id,ctx);
    const seat=ctx.players.findIndex(p=>p.id===id);
    return {...view,board_options:seat>=0&&(!state.over && seat===state.seat)?available(state,seat):[]};
  };
}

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
    return tied(winnersOf(state));
  }
  const applyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {
    const result = applyMove.call(this, state, playerId, move, ctx);
    result.state.last_move = { seat: state.seat, move: { ...move } };
    if (result.turn !== null || result.outcome !== undefined) return result;
    return { ...result, outcome: matchOutcomeFromRules(result.state, ctx) };
  };
}
