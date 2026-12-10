"use strict";

// 1001 server code (v2 Game API).
// 1001 (Tausendundeins / Tausendeins) for two players, after
// Hülsemann (1930) as summarised on Wikipedia's "1001 (card game)"
// and pagat.com's marriage/1000 page. This package fixes ONE
// variant:
//   * 24-card pack: ranks A, 10, K, Q, J, 9 in each suit (ace-ten
//     order, ace high, ten second). Card points: A 11, 10 10, K 4,
//     Q 3, J 2, 9 0 — 120 card points in the pack.
//   * A match is up to three deals. The dealer alternates (seat 1
//     deals the first deal); eight cards each are dealt in packets
//     of 3-2-3 beginning with forehand, and the remaining 8 cards
//     form the face-down stock. Forehand leads the first trick.
//   * There is no trump at the start of a deal. A player on lead
//     who plays a king or queen while holding its mate may declare
//     that marriage: the suit becomes trump and scores at once —
//     clubs 100, spades 80, hearts 60, diamonds 40. Each suit can
//     be declared at most once per deal, by either player, and a
//     later declaration replaces the trump suit. Declaration
//     points are lost if the declarer wins no trick in the deal.
//   * While the stock lasts (the first four tricks of the twelve
//     in a deal) the follower may play any card. After each of
//     those tricks the winner draws the top stock card, then the
//     loser draws the next.
//   * Once the stock is gone the follower must follow suit if
//     able, must head the trick (beat the led card) if able, and
//     if unable to follow suit must play a trump if able.
//   * At the end of a deal each player scores the card points of
//     the tricks they captured plus their valid marriage points.
//     If a player's match total reaches 1001 the match ends at
//     once; otherwise, after the third deal, the higher total
//     wins. An exact tie is a draw.
// Not in this variant: the three-player bidding game with a talon
// (pagat's three-hand 1001), the 32-card Feder/Gööck/Müller form,
// the alternative 40/60/80… declaration scoring, and score
// rounding (a three-hand habit).
// The shuffles are derived deterministically from the player ids,
// the pot and the match state (FNV-1a hash + splitmix-style
// PRNG), never from ctx.random(), so every deal is verifiable.

const RANKS = ["A", "10", "K", "Q", "J", "9"];
const RANK_VALUE = { A: 14, "10": 13, K: 12, Q: 11, J: 10, "9": 9 };
const CARD_POINTS = { A: 11, "10": 10, K: 4, Q: 3, J: 2, "9": 0 };
const SUITS = ["S", "H", "D", "C"];
const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3 };
const MARRIAGE_VALUE = { C: 100, S: 80, H: 60, D: 40 };
const TARGET = 1001;
const MAX_DEALS = 3;
const TRICKS_PER_DEAL = 12;

function rankOf(card) {
  return card.length === 3 ? card.slice(0, 2) : card[0];
}
function suitOf(card) {
  return card[card.length - 1];
}
function isCard(card) {
  return typeof card === "string" && card.length >= 2 && card.length <= 3 &&
    Object.prototype.hasOwnProperty.call(RANK_VALUE, rankOf(card)) &&
    Object.prototype.hasOwnProperty.call(SUIT_ORDER, suitOf(card)) &&
    (card.length === 2 || rankOf(card) === "10");
}
function sortHand(hand) {
  return hand.slice().sort(function (a, b) {
    const s = SUIT_ORDER[suitOf(a)] - SUIT_ORDER[suitOf(b)];
    if (s !== 0) return s;
    return RANK_VALUE[rankOf(b)] - RANK_VALUE[rankOf(a)];
  });
}
function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rngFromSeed(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffledDeck(rng) {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push(rank + suit);
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}
function cardPointsOf(cards) {
  let total = 0;
  for (const c of cards) total += CARD_POINTS[rankOf(c)];
  return total;
}
// Card points of captured tricks plus (provisional) marriage points.
function dealScoreOf(state, seat) {
  return cardPointsOf(state.captured[seat]) +
    (state.tricks[seat] > 0 ? state.marriage_points[seat] : 0);
}
function availableMarriages(state, seat) {
  if (state.trick.cards.length !== 0) return [];
  const hand = state.hands[seat];
  const out = [];
  for (const suit of SUITS) {
    if (state.declared.indexOf(suit) >= 0) continue;
    if (hand.indexOf("K" + suit) >= 0 && hand.indexOf("Q" + suit) >= 0) out.push(suit);
  }
  return out;
}
function beats(card, ledCard, trump) {
  if (trump !== null && suitOf(card) === trump && suitOf(ledCard) !== trump) return true;
  return suitOf(card) === suitOf(ledCard) &&
    RANK_VALUE[rankOf(card)] > RANK_VALUE[rankOf(ledCard)];
}
function legalCards(state, seat) {
  const hand = state.hands[seat];
  const trick = state.trick.cards;
  if (trick.length === 0) return hand.slice();
  if (state.stock.length > 0) return hand.slice(); // free play while the stock lasts
  const led = trick[0].card;
  const ledSuit = suitOf(led);
  const follow = hand.filter(function (c) { return suitOf(c) === ledSuit; });
  if (follow.length > 0) {
    const beaters = follow.filter(function (c) {
      return RANK_VALUE[rankOf(c)] > RANK_VALUE[rankOf(led)];
    });
    return beaters.length > 0 ? beaters : follow;
  }
  if (state.trump !== null) {
    const trumps = hand.filter(function (c) { return suitOf(c) === state.trump; });
    if (trumps.length > 0) return trumps;
  }
  return hand.slice();
}
function trickWinner(state) {
  const led = state.trick.cards[0];
  const fol = state.trick.cards[1];
  return beats(fol.card, led.card, state.trump) ? fol.player : led.player;
}
// Cheapest card: fewest card points, then lowest rank, then suit order.
function cheapestCard(cards) {
  return cards.slice().sort(function (a, b) {
    const p = CARD_POINTS[rankOf(a)] - CARD_POINTS[rankOf(b)];
    if (p !== 0) return p;
    const r = RANK_VALUE[rankOf(a)] - RANK_VALUE[rankOf(b)];
    if (r !== 0) return r;
    return SUIT_ORDER[suitOf(a)] - SUIT_ORDER[suitOf(b)];
  })[0];
}
function copyTrick(t) {
  return { leader: t.leader, cards: t.cards.map(function (c) { return { player: c.player, card: c.card }; }) };
}
function copyState(state) {
  return {
    ...(state.secure_deals ? {secure_deals:true} : {}),
    hands: [state.hands[0].slice(), state.hands[1].slice()],
    stock: state.stock.slice(),
    trump: state.trump,
    declared: state.declared.slice(),
    marriage_points: [state.marriage_points[0], state.marriage_points[1]],
    tricks: [state.tricks[0], state.tricks[1]],
    trick_number: state.trick_number,
    trick: copyTrick(state.trick),
    last_trick: state.last_trick === null ? null : { leader: state.last_trick.leader, cards: state.last_trick.cards.map(function (c) { return { player: c.player, card: c.card }; }), winner: state.last_trick.winner },
    captured: [state.captured[0].slice(), state.captured[1].slice()],
    deal: state.deal,
    dealer: state.dealer,
    scores: [state.scores[0], state.scores[1]],
    last_deal_scores: state.last_deal_scores === null ? null : [state.last_deal_scores[0], state.last_deal_scores[1]],
    phase: state.phase,
    winner: state.winner,
    final_scores: state.final_scores === null ? null : [state.final_scores[0], state.final_scores[1]],
    to_move: state.to_move
  };
}
function settle(state, ctx) {
  // state.winner: 0/1 = that seat wins the match, -1 = draw.
  if (ctx.pot === 0) return {};
  const humans = ctx.players.filter(function (p) { return p.kind === "human"; });
  if (humans.length === 0) return {};
  if (state.winner === -1) {
    const share = Math.floor(ctx.pot / humans.length);
    const payouts = {};
    humans.forEach(function (p, i) {
      payouts[p.id] = share + (i === 0 ? ctx.pot - share * humans.length : 0);
    });
    return payouts;
  }
  const winnerPlayer = ctx.players[state.winner];
  if (winnerPlayer && winnerPlayer.kind === "human") {
    const payouts = {};
    payouts[winnerPlayer.id] = ctx.pot;
    return payouts;
  }
  const payouts = {};
  payouts[humans[0].id] = ctx.pot;
  return payouts;
}
// Deal a fresh hand of the match into `base` (which carries scores,
// last_deal_scores, last_trick, deal and dealer). Forehand = 1 - dealer leads.
function startDeal(base, seedStr, ctx) {
  const deck = shuffledDeck(base.secure_deals ? ctx.random.bind(ctx) : rngFromSeed(hashStr(seedStr)));
  const forehand = 1 - base.dealer;
  const hands = [[], []];
  let idx = 0;
  const packets = [3, 2, 3];
  for (const size of packets) {
    for (let k = 0; k < size; k++) hands[forehand].push(deck[idx++]);
    for (let k = 0; k < size; k++) hands[1 - forehand].push(deck[idx++]);
  }
  base.hands = [sortHand(hands[0]), sortHand(hands[1])];
  base.stock = deck.slice(idx);
  base.trump = null;
  base.declared = [];
  base.marriage_points = [0, 0];
  base.tricks = [0, 0];
  base.trick_number = 0;
  base.trick = { leader: forehand, cards: [] };
  base.captured = [[], []];
  base.to_move = forehand;
  return base;
}

const game = {
  newMatch(ctx) {
    const ids = ctx.players.map(function (p) { return p.id; }).join("|");
    const base = {
      secure_deals: true, hands: [[], []], stock: [], trump: null, declared: [],
      marriage_points: [0, 0], tricks: [0, 0], trick_number: 0,
      trick: { leader: 0, cards: [] }, last_trick: null,
      captured: [[], []], deal: 1, dealer: 1,
      scores: [0, 0], last_deal_scores: null,
      phase: "play", winner: null, final_scores: null, to_move: 0
    };
    const state = startDeal(base, ids + "|" + String(ctx.pot), ctx);
    return { state: state, turn: [ctx.players[state.to_move].id] };
  },

  applyMove(state, playerId, move, ctx) {
    if (!move || typeof move !== "object" || Array.isArray(move)) {
      throw new InvalidMove("send a card like AS");
    }
    if (state.phase === "over") {
      throw new InvalidMove("the game is over");
    }
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    if (seat < 0 || seat !== state.to_move) {
      throw new InvalidMove("it is not your turn");
    }
    if (typeof move.card !== "string" || !isCard(move.card)) {
      throw new InvalidMove("send a card like AS");
    }
    const hand = state.hands[seat];
    if (hand.indexOf(move.card) < 0) {
      throw new InvalidMove("that card is not in your hand");
    }
    // Optional marriage declaration, only with a lead, by playing
    // the king or queen of a pair held in hand.
    let declareSuit = null;
    if (move.declare !== undefined) {
      if (move.declare !== true && move.declare !== false) {
        throw new InvalidMove("send declare as true or omit it");
      }
      if (move.declare === true) {
        if (state.trick.cards.length !== 0) {
          throw new InvalidMove("you can only declare a marriage when you lead");
        }
        const rank = rankOf(move.card);
        if (rank !== "K" && rank !== "Q") {
          throw new InvalidMove("declare a marriage by playing its king or queen");
        }
        declareSuit = suitOf(move.card);
        const mate = (rank === "K" ? "Q" : "K") + declareSuit;
        if (hand.indexOf(mate) < 0) {
          throw new InvalidMove("you do not hold that marriage");
        }
        if (state.declared.indexOf(declareSuit) >= 0) {
          throw new InvalidMove("that marriage is already declared");
        }
      }
    }
    const legal = legalCards(state, seat);
    if (legal.indexOf(move.card) < 0) {
      const ledSuit = suitOf(state.trick.cards[0].card);
      const hasFollow = hand.some(function (c) { return suitOf(c) === ledSuit; });
      if (hasFollow && suitOf(move.card) !== ledSuit) {
        throw new InvalidMove("you must follow suit");
      }
      if (hasFollow) throw new InvalidMove("you must head the trick");
      throw new InvalidMove("you must play a trump");
    }
    const next = copyState(state);
    if (declareSuit !== null) {
      next.declared.push(declareSuit);
      next.trump = declareSuit;
      next.marriage_points[seat] += MARRIAGE_VALUE[declareSuit];
    }
    next.hands[seat] = next.hands[seat].filter(function (c) { return c !== move.card; });
    next.trick.cards.push({ player: seat, card: move.card });
    if (next.trick.cards.length === 1) {
      next.to_move = 1 - seat;
      return { state: next, turn: [ctx.players[1 - seat].id] };
    }
    const winner = trickWinner(next);
    const loser = 1 - winner;
    next.last_trick = { leader: next.trick.leader, cards: next.trick.cards.slice(), winner: winner };
    next.trick = { leader: winner, cards: [] };
    next.tricks[winner] += 1;
    next.trick_number += 1;
    next.captured[winner].push(next.last_trick.cards[0].card, next.last_trick.cards[1].card);
    next.to_move = winner;
    if (next.trick_number === TRICKS_PER_DEAL) {
      // The deal is scored: captured card points plus marriage
      // points for anyone who won at least one trick.
      const dealScores = [dealScoreOf(next, 0), dealScoreOf(next, 1)];
      next.scores = [next.scores[0] + dealScores[0], next.scores[1] + dealScores[1]];
      next.last_deal_scores = dealScores;
      if (next.scores[0] >= TARGET || next.scores[1] >= TARGET || next.deal === MAX_DEALS) {
        next.final_scores = [next.scores[0], next.scores[1]];
        if (next.scores[0] > next.scores[1]) next.winner = 0;
        else if (next.scores[1] > next.scores[0]) next.winner = 1;
        else next.winner = -1;
        next.phase = "over";
        return { state: next, turn: null, payouts: settle(next, ctx) };
      }
      // Next deal: the other player deals. The shuffle seed uses
      // only data already in the state, so replays reproduce it.
      const seedStr = ctx.players.map(function (p) { return p.id; }).join("|") +
        "|" + String(ctx.pot) + "|deal" + String(next.deal + 1) +
        "|" + next.scores.join(",") + "|" + next.captured[0].join(",") +
        "|" + next.captured[1].join(",") + "|" + next.declared.join(",") +
        "|" + next.marriage_points.join(",");
      next.deal += 1;
      next.dealer = 1 - next.dealer;
      startDeal(next, seedStr, ctx);
      return { state: next, turn: [ctx.players[next.to_move].id] };
    }
    // Draw from the stock: trick winner first, then the loser.
    if (next.stock.length > 0) {
      next.hands[winner].push(next.stock.shift());
      if (next.stock.length > 0) next.hands[loser].push(next.stock.shift());
      next.hands[winner] = sortHand(next.hands[winner]);
      next.hands[loser] = sortHand(next.hands[loser]);
    }
    return { state: next, turn: [ctx.players[winner].id] };
  },

  computerMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    const legal = legalCards(state, seat);
    const move = {};
    if (state.trick.cards.length === 0) {
      // Declare the most valuable available marriage, leading its
      // queen; otherwise lead the cheapest plain card.
      const marriages = availableMarriages(state, seat);
      if (marriages.length > 0) {
        let best = marriages[0];
        for (const s of marriages) {
          if (MARRIAGE_VALUE[s] > MARRIAGE_VALUE[best]) best = s;
        }
        move.card = "Q" + best;
        move.declare = true;
        return move;
      }
      const plain = legal.filter(function (c) { return suitOf(c) !== state.trump; });
      move.card = cheapestCard(plain.length > 0 ? plain : legal);
      return move;
    }
    const led = state.trick.cards[0];
    const winning = legal.filter(function (c) { return beats(c, led.card, state.trump); });
    if (winning.length > 0 && (CARD_POINTS[rankOf(led.card)] > 0 || state.stock.length === 0)) {
      move.card = cheapestCard(winning);
      return move;
    }
    move.card = cheapestCard(legal);
    return move;
  },

  randomMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    const legal = legalCards(state, seat);
    if (state.trick.cards.length === 0) {
      const marriages = availableMarriages(state, seat);
      if (marriages.length > 0 && ctx.random() < 0.5) {
        const suit = marriages[Math.floor(ctx.random() * marriages.length)];
        return { card: (ctx.random() < 0.5 ? "K" : "Q") + suit, declare: true };
      }
    }
    return { card: legal[Math.floor(ctx.random() * legal.length)] };
  },

  viewFor(state, playerId, ctx) {
    const seat = playerId === null ? -1 : ctx.players.findIndex(function (p) { return p.id === playerId; });
    return {
      hand: seat >= 0 ? state.hands[seat].slice() : [],
      hand_counts: [state.hands[0].length, state.hands[1].length],
      trump: state.trump,
      declared: state.declared.slice(),
      marriage_points: [state.marriage_points[0], state.marriage_points[1]],
      stock_count: state.stock.length,
      phase: state.phase,
      tricks: [state.tricks[0], state.tricks[1]],
      trick_number: state.trick_number,
      trick: copyTrick(state.trick),
      last_trick: state.last_trick === null ? null : { leader: state.last_trick.leader, cards: state.last_trick.cards.map(function (c) { return { player: c.player, card: c.card }; }), winner: state.last_trick.winner },
      captured_points: [cardPointsOf(state.captured[0]), cardPointsOf(state.captured[1])],
      captured_counts: [state.captured[0].length, state.captured[1].length],
      deal: state.deal,
      dealer: state.dealer,
      scores: [state.scores[0], state.scores[1]],
      last_deal_scores: state.last_deal_scores === null ? null : [state.last_deal_scores[0], state.last_deal_scores[1]],
      winner: state.winner,
      final_scores: state.final_scores === null ? null : [state.final_scores[0], state.final_scores[1]],
      to_move: state.to_move
    };
  }
};

function choicesForTurn(state, seat) {

  const plain = legalCards(state, seat).map(card => ({card}));
  if (state.trick.cards.length) return plain;
  const declarations = availableMarriages(state, seat).flatMap(suit =>
    ['K','Q'].map(rank => ({card:rank+suit,declare:true})));
  return [...plain, ...declarations];
}

{
  const originalViewFor = game.viewFor;
  game.viewFor = function(state, playerId, ctx) {
    const view = originalViewFor.call(this, state, playerId, ctx);
    const seat = ctx.players.findIndex(player => player.id === playerId);
    const active = seat >= 0 && seat === state.to_move && !(state.winner != null || state.phase === "over");
    return {...view, choices: active ? choicesForTurn(state, seat) : []};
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
