"use strict";

// The Princes of Florence for BuildPlay, 2-4 players, 7 rounds.
// A simplified auction game: each round one item card (building,
// landscape or profession) is auctioned. Players bid in turn, raising
// by at least 10 florins, or pass. The highest bidder pays and takes
// the item into their estate. After 7 rounds the most prestige wins.
// This BuildPlay version plays 2 to 4 players, not the 2 to 5 of the
// classic game, and uses no cards, freedoms or building-placement rules.
//
// Item cards 0..15:
//   0-7 buildings: type = id >> 1 (0 Chapel, 1 Tower, 2 Library,
//     3 Workshop), points [5,4,5,4,4,3,4,3].
//   8-11 landscapes: type = id - 8, 3 prestige each.
//   12-15 professions: type = id - 12, 2 prestige per building of
//     that type in the estate.
// The deck is shuffled once using the match random stream.
// State: { deck: [16], round: 1..7, item: 0..15 | -1, bid: 0..100,
//   bidder: -1..3, passed: [n bool], florins: [n], estates: [[ids]..],
//   starter: 0..3, toMove: 0..3, over: bool, winners: [seats],
//   points: [n] }.
// The future deck order is hidden: viewFor never includes deck.

const START_FLORINS = 100;
const ROUNDS = 7;
const BID_STEP = 10;
const BUILDING_POINTS = [5, 4, 5, 4, 4, 3, 4, 3];

function shuffledDeck(ctx) {
  const deck = [];
  for (let i = 0; i < 16; i++) deck.push(i);
  const next=ctx.random;
  for (let i = 15; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
  }
  return deck;
}

function cardKind(id) {
  return id < 8 ? 0 : id < 12 ? 1 : 2; // 0 building, 1 landscape, 2 profession
}

function cardType(id) {
  return id < 8 ? (id >> 1) : id < 12 ? id - 8 : id - 12;
}

function cardPoints(id) {
  return id < 8 ? BUILDING_POINTS[id] : id < 12 ? 3 : 0;
}

// Prestige of one estate: landscapes score 3 each; a building scores
// its printed points only if the estate holds a landscape of the same
// type; a profession scores 2 per building of its type; leftover
// florins score 1 per 10.
function prestige(estate, florins) {
  let pts = Math.floor(florins / 10);
  const landscapes = [false, false, false, false];
  const buildingsByType = [0, 0, 0, 0];
  for (let i = 0; i < estate.length; i++) {
    const id = estate[i];
    if (cardKind(id) === 1) landscapes[cardType(id)] = true;
    if (cardKind(id) === 0) buildingsByType[cardType(id)]++;
  }
  for (let i = 0; i < estate.length; i++) {
    const id = estate[i];
    if (cardKind(id) === 0) {
      if (landscapes[cardType(id)]) pts += cardPoints(id);
    } else if (cardKind(id) === 1) {
      pts += 3;
    } else {
      pts += 2 * buildingsByType[cardType(id)];
    }
  }
  return pts;
}

function pointsOf(estates, florins) {
  const pts = [];
  for (let i = 0; i < estates.length; i++) pts.push(prestige(estates[i], florins[i]));
  return pts;
}

function winnersOfPoints(points) {
  let best = -Infinity;
  for (let i = 0; i < points.length; i++) {
    if (points[i] > best) best = points[i];
  }
  const w = [];
  for (let i = 0; i < points.length; i++) {
    if (points[i] === best) w.push(i);
  }
  return w;
}

function endPayouts(state, ctx) {
  const humans = ctx.players.filter(function (p) { return p.kind === "human"; });
  if (humans.length === 0) return {};
  const winners = winnersOfPoints(state.points);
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

function cloneState(state) {
  return {
    deck: state.deck.slice(),
    round: state.round,
    item: state.item,
    bid: state.bid,
    bidder: state.bidder,
    passed: state.passed.slice(),
    florins: state.florins.slice(),
    estates: state.estates.map(function (e) { return e.slice(); }),
    starter: state.starter,
    toMove: state.toMove,
    over: state.over,
    winners: state.winners.slice(),
    points: state.points.slice(),
  };
}

const game = {
  newMatch: function (ctx) {
    const n = ctx.players.length;
    const deck = shuffledDeck(ctx);
    const florins = [];
    const estates = [];
    const passed = [];
    for (let i = 0; i < n; i++) {
      florins.push(START_FLORINS);
      estates.push([]);
      passed.push(false);
    }
    const state = {
      deck: deck,
      round: 1,
      item: deck[0],
      bid: 0,
      bidder: -1,
      passed: passed,
      florins: florins,
      estates: estates,
      starter: 0,
      toMove: 0,
      over: false,
      winners: [],
      points: pointsOf(estates, florins),
    };
    return { state: state, turn: [ctx.players[0].id] };
  },

  applyMove: function (state, playerId, move, ctx) {
    if (state.over) throw new InvalidMove("the game is over");
    if (
      !move ||
      typeof move !== "object" ||
      Array.isArray(move) ||
      Object.keys(move).length !== 2 ||
      (move.action !== "bid" && move.action !== "pass") ||
      !Number.isInteger(move.amount)
    ) {
      throw new InvalidMove("send a bid or a pass");
    }
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    if (seat === -1) throw new InvalidMove("you are not in this match");
    if (seat !== state.toMove) throw new InvalidMove("that move is not allowed");
    if (state.passed[seat]) throw new InvalidMove("you have already passed");
    if (move.action === "pass") {
      if (move.amount !== 0) throw new InvalidMove("a pass has no amount");
    } else {
      if (move.amount < state.bid + BID_STEP) throw new InvalidMove("raise the bid by at least 10");
      if (move.amount % BID_STEP !== 0) throw new InvalidMove("the bid must be a multiple of 10");
      if (move.amount > state.florins[seat]) throw new InvalidMove("you cannot afford that bid");
    }

    const n = ctx.players.length;
    const next = cloneState(state);
    next.last_action = {seat, item: state.item, action: move.action, amount: move.amount};
    if (move.action === "bid") {
      next.bid = move.amount;
      next.bidder = seat;
    } else {
      next.passed[seat] = true;
    }

    // Is the round over? With a bidder, it ends when every other player
    // has passed; with no bidder, it ends when everyone has passed.
    let active = 0;
    for (let i = 0; i < n; i++) {
      if (!next.passed[i] && i !== next.bidder) active++;
    }
    const roundOver =
      (next.bidder >= 0 && active === 0) ||
      (next.bidder === -1 && next.passed.every(function (p) { return p; }));
    if (roundOver) {
      const winner = next.bidder;
      next.last_action.sale = {winner, amount: next.bid};
      if (winner >= 0) {
        next.florins[winner] -= next.bid;
        next.estates[winner] = next.estates[winner].concat([next.item]);
      }
      next.points = pointsOf(next.estates, next.florins);
      if (next.round >= ROUNDS) {
        next.over = true;
        next.item = -1;
        next.winners = winnersOfPoints(next.points);
        return { state: next, turn: null, payouts: endPayouts(next, ctx) };
      }
      next.round += 1;
      next.item = next.deck[next.round - 1];
      next.bid = 0;
      next.bidder = -1;
      next.passed = ctx.players.map(function () { return false; });
      next.starter = (winner >= 0 ? winner + 1 : next.starter + 1) % n;
      next.toMove = next.starter;
      return { state: next, turn: [ctx.players[next.toMove].id] };
    }

    // The turn passes to the next seat that has not passed and is not
    // the current high bidder.
    let t = (seat + 1) % n;
    while (next.passed[t] || t === next.bidder) t = (t + 1) % n;
    next.toMove = t;
    return { state: next, turn: [ctx.players[t].id] };
  },

  computerMove: function (state, playerId, ctx) {
    if (state.over) return { action: "pass", amount: 0 };
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    if (seat === -1) return { action: "pass", amount: 0 };
    // Bid up to the prestige the item would add to this estate, at
    // 10 florins a point; otherwise pass.
    const estate = state.estates[seat];
    const gain =
      prestige(estate.concat([state.item]), state.florins[seat]) -
      prestige(estate, state.florins[seat]);
    const nextBid = state.bid + BID_STEP;
    if (gain > 0 && nextBid <= gain * BID_STEP && nextBid <= state.florins[seat]) {
      return { action: "bid", amount: nextBid };
    }
    return { action: "pass", amount: 0 };
  },

  randomMove: function (state, playerId, ctx) {
    if (state.over) return { action: "pass", amount: 0 };
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    const nextBid = state.bid + BID_STEP;
    if (
      seat >= 0 &&
      nextBid <= state.florins[seat] &&
      ctx.random() < 0.5
    ) {
      return { action: "bid", amount: nextBid };
    }
    return { action: "pass", amount: 0 };
  },

  // No hidden information except the future deck order: every viewer
  // sees the same view, without the deck.
  viewFor: function (state, playerId, ctx) {
    return {
      round: state.round,
      item: state.item,
      bid: state.bid,
      bidder: state.bidder,
      passed: state.passed.slice(),
      florins: state.florins.slice(),
      estates: state.estates.map(function (e) { return e.slice(); }),
      starter: state.starter,
      toMove: state.toMove,
      over: state.over,
      winners: state.winners.slice(),
      points: state.points.slice(),
      ...(state.last_action ? {last_action: state.last_action} : {}),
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
