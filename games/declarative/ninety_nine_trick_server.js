"use strict";

// Ninety-Nine server code (v2 Game API).
// David Parlett's exact-bid trick-taking game for 3 players (1967;
// rules as revised 1990, per Parlett's own description on pagat.com).
// Fixed variant used by this package:
//   * 36-card pack (ranks 6..A, aces high). 12 cards each, no joker.
//   * Bid code: the suits of the three bid cards are worth
//     diamonds 0, spades 1, hearts 2, clubs 3; the bid is their sum (0-9).
//   * Bidding is sequential (eldest first, then clockwise), one seat at
//     a time, because the platform requires exactly one seat in the turn
//     set in single-player modes; bids stay secret, so the order leaks
//     nothing. Premium bids (declare/reveal) are not used.
//   * Trumps: the first deal is played at no trump. Each later deal's
//     trump suit is set by how many players made their bid in the
//     previous deal: 3 -> clubs, 2 -> hearts, 1 -> spades, 0 -> diamonds.
//   * Play: eldest leads; follow suit if able; the highest trump, else
//     the highest card of the led suit, takes the trick; the winner
//     leads the next trick. 9 tricks per deal.
//   * Scoring per deal: 1 point per trick won, plus a bonus for making
//     the bid exactly: 30 if you alone made it, 20 each if two made it,
//     10 each if all three made it. At the end of a deal all bids are
//     revealed in the deal summary.
//   * A match is exactly 3 deals; the dealer rotates one seat per deal
//     (deal 1 dealer is seat 0). Highest total score wins; ties share
//     the win. Settling: the pot goes to the human winners (split
//     equally, remainder to the earliest); if no human won, the pot is
//     split between the humans (their stakes back).
// The host seeds ctx.random() for each deal so it can be replayed.

const RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7", "6"];
const RANK_VALUE = { A: 14, K: 13, Q: 12, J: 11, "10": 10, "9": 9, "8": 8, "7": 7, "6": 6 };
const SUITS = ["S", "H", "D", "C"];
const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3 };
const BID_VALUE = { D: 0, S: 1, H: 2, C: 3 };
const CARD_VALUE = { A: 0.9, K: 0.6, Q: 0.35, J: 0.18, "10": 0.1, "9": 0.06, "8": 0.04, "7": 0.02, "6": 0.01 };
const DEALS = 3;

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
function hashIds(ids, pot) {
  let h = 2166136261 >>> 0;
  const s = ids.join("|") + "|" + String(pot);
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
function bidOf(cards) {
  let total = 0;
  for (const card of cards) total += BID_VALUE[suitOf(card)];
  return total;
}
function trumpFor(madeCount) {
  if (madeCount === 3) return "C";
  if (madeCount === 2) return "H";
  if (madeCount === 1) return "S";
  return "D";
}
function dealHands(ctx) {
  const deck = shuffledDeck(ctx.random);
  return [sortHand(deck.slice(0, 12)), sortHand(deck.slice(12, 24)), sortHand(deck.slice(24, 36))];
}
function openingState(ctx, deal, dealer, trump, scores, lastDeal) {
  return {
    deal: deal,
    dealer: dealer,
    phase: "bid",
    trump: trump,
    hands: dealHands(ctx),
    bid_cards: [[], [], []],
    bids: [null, null, null],
    tricks: [0, 0, 0],
    trick_number: 0,
    trick: { leader: (dealer + 1) % 3, cards: [] },
    last_trick: null,
    scores: scores.slice(),
    last_deal: lastDeal,
    winner: null,
    to_move: (dealer + 1) % 3
  };
}
function legalCards(state, seat) {
  const hand = state.hands[seat];
  if (state.trick.cards.length === 0) return hand.slice();
  const ledSuit = suitOf(state.trick.cards[0].card);
  const follow = hand.filter(function (c) { return suitOf(c) === ledSuit; });
  return follow.length > 0 ? follow : hand.slice();
}
function trickWinner(state) {
  const cards = state.trick.cards;
  let best = cards[0];
  for (let i = 1; i < cards.length; i++) {
    const c = cards[i];
    const cTrump = state.trump !== null && suitOf(c.card) === state.trump;
    const bTrump = state.trump !== null && suitOf(best.card) === state.trump;
    if (cTrump && !bTrump) { best = c; continue; }
    if (cTrump === bTrump && suitOf(c.card) === suitOf(best.card) &&
        RANK_VALUE[rankOf(c.card)] > RANK_VALUE[rankOf(best.card)]) best = c;
  }
  return best.player;
}
function lowestCard(cards) {
  return cards.slice().sort(function (a, b) {
    const r = RANK_VALUE[rankOf(a)] - RANK_VALUE[rankOf(b)];
    if (r !== 0) return r;
    return SUIT_ORDER[suitOf(a)] - SUIT_ORDER[suitOf(b)];
  })[0];
}
function highestCard(cards) {
  return cards.slice().sort(function (a, b) {
    const r = RANK_VALUE[rankOf(b)] - RANK_VALUE[rankOf(a)];
    if (r !== 0) return r;
    return SUIT_ORDER[suitOf(a)] - SUIT_ORDER[suitOf(b)];
  })[0];
}
function copyState(state) {
  return {
    deal: state.deal,
    dealer: state.dealer,
    phase: state.phase,
    trump: state.trump,
    hands: state.hands.map(function (h) { return h.slice(); }),
    bid_cards: state.bid_cards.map(function (h) { return h.slice(); }),
    bids: state.bids.slice(),
    tricks: state.tricks.slice(),
    trick_number: state.trick_number,
    trick: { leader: state.trick.leader, cards: state.trick.cards.map(function (c) { return { player: c.player, card: c.card }; }) },
    last_trick: state.last_trick === null ? null : {
      leader: state.last_trick.leader,
      cards: state.last_trick.cards.map(function (c) { return { player: c.player, card: c.card }; }),
      winner: state.last_trick.winner
    },
    scores: state.scores.slice(),
    last_deal: state.last_deal === null ? null : {
      trump: state.last_deal.trump,
      bids: state.last_deal.bids.slice(),
      tricks: state.last_deal.tricks.slice(),
      made: state.last_deal.made.slice(),
      points: state.last_deal.points.slice()
    },
    winner: state.winner,
    to_move: state.to_move
  };
}
function winnersOf(scores) {
  const best = Math.max(scores[0], scores[1], scores[2]);
  const out = [];
  for (let i = 0; i < 3; i++) if (scores[i] === best) out.push(i);
  return out;
}
function settle(state, ctx) {
  if (ctx.pot === 0) return {};
  const humans = ctx.players.filter(function (p) { return p.kind === "human"; });
  if (humans.length === 0) return {};
  const winners = winnersOf(state.scores);
  let payees = humans.filter(function (p) {
    return winners.indexOf(ctx.players.indexOf(p)) >= 0;
  });
  if (payees.length === 0) payees = humans;
  const share = Math.floor(ctx.pot / payees.length);
  const payouts = {};
  payees.forEach(function (p, i) {
    payouts[p.id] = share + (i === 0 ? ctx.pot - share * payees.length : 0);
  });
  return payouts;
}
function scoreDeal(state) {
  const made = state.bids.map(function (b, i) { return b === state.tricks[i]; });
  const madeCount = made.filter(Boolean).length;
  const bonus = madeCount === 1 ? 30 : madeCount === 2 ? 20 : madeCount === 3 ? 10 : 0;
  const points = state.tricks.map(function (t, i) { return t + (made[i] ? bonus : 0); });
  return {
    summary: { trump: state.trump, bids: state.bids.slice(), tricks: state.tricks.slice(), made: made, points: points },
    madeCount: madeCount,
    points: points
  };
}
function handStrength(cards, trump) {
  let total = 0;
  for (const card of cards) {
    total += CARD_VALUE[rankOf(card)];
    if (trump !== null && suitOf(card) === trump) total += 0.15;
  }
  return Math.min(total, 9);
}
function chooseBid(hand, trump) {
  let best = null;
  for (let a = 0; a < 10; a++) {
    for (let b = a + 1; b < 11; b++) {
      for (let c = b + 1; c < 12; c++) {
        const discard = [hand[a], hand[b], hand[c]];
        const rest = hand.filter(function (_, i) { return i !== a && i !== b && i !== c; });
        const strength = handStrength(rest, trump);
        const diff = Math.abs(strength - bidOf(discard));
        const key = discard.slice().sort().join(",");
        if (best === null || diff < best.diff - 1e-9 ||
            (Math.abs(diff - best.diff) <= 1e-9 &&
             (strength > best.strength + 1e-9 ||
              (Math.abs(strength - best.strength) <= 1e-9 && key < best.key)))) {
          best = { discard: discard, diff: diff, strength: strength, key: key };
        }
      }
    }
  }
  return best.discard;
}

const game = {
  newMatch(ctx) {
    const state = openingState(ctx, 1, 0, null, [0, 0, 0], null);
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
    if (state.phase === "bid") {
      if (!Array.isArray(move.bid) || move.bid.length !== 3) {
        throw new InvalidMove("send a bid of three cards");
      }
      for (const card of move.bid) {
        if (!isCard(card)) throw new InvalidMove("that is not a valid card");
      }
      if (move.bid[0] === move.bid[1] || move.bid[0] === move.bid[2] || move.bid[1] === move.bid[2]) {
        throw new InvalidMove("your bid cards must be different");
      }
      const hand = state.hands[seat];
      for (const card of move.bid) {
        if (hand.indexOf(card) < 0) throw new InvalidMove("that card is not in your hand");
      }
      const next = copyState(state);
      next.hands[seat] = hand.filter(function (c) { return move.bid.indexOf(c) < 0; });
      next.bid_cards[seat] = move.bid.slice();
      next.bids[seat] = bidOf(move.bid);
      if (next.bids.every(function (b) { return b !== null; })) {
        next.phase = "play";
        next.to_move = (next.dealer + 1) % 3;
        next.trick = { leader: next.to_move, cards: [] };
      } else {
        next.to_move = (seat + 1) % 3;
      }
      return { state: next, turn: [ctx.players[next.to_move].id] };
    }
    // Phase "play": a card move.
    if (typeof move.card !== "string" || !isCard(move.card)) {
      throw new InvalidMove("that is not a valid card");
    }
    const hand = state.hands[seat];
    if (hand.indexOf(move.card) < 0) {
      throw new InvalidMove("that card is not in your hand");
    }
    const legal = legalCards(state, seat);
    if (legal.indexOf(move.card) < 0) {
      throw new InvalidMove("you must follow suit");
    }
    const next = copyState(state);
    next.hands[seat] = next.hands[seat].filter(function (c) { return c !== move.card; });
    next.trick.cards.push({ player: seat, card: move.card });
    if (next.trick.cards.length < 3) {
      next.to_move = (seat + 1) % 3;
      return { state: next, turn: [ctx.players[next.to_move].id] };
    }
    const winner = trickWinner(next);
    next.last_trick = { leader: next.trick.leader, cards: next.trick.cards.slice(), winner: winner };
    next.trick = { leader: winner, cards: [] };
    next.tricks[winner] += 1;
    next.trick_number += 1;
    next.to_move = winner;
    if (next.trick_number < 9) {
      return { state: next, turn: [ctx.players[winner].id] };
    }
    // The deal is over: score it.
    const scored = scoreDeal(next);
    next.scores = next.scores.map(function (s, i) { return s + scored.points[i]; });
    if (next.deal === DEALS) {
      next.phase = "over";
      next.last_deal = scored.summary;
      const winners = winnersOf(next.scores);
      next.winner = winners.length === 1 ? winners[0] : -1;
      return { state: next, turn: null, payouts: settle(next, ctx) };
    }
    const fresh = openingState(ctx, next.deal + 1, (next.dealer + 1) % 3,
      trumpFor(scored.madeCount), next.scores, scored.summary);
    fresh.last_trick = next.last_trick;
    return { state: fresh, turn: [ctx.players[fresh.to_move].id] };
  },

  computerMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    if (state.phase === "bid") {
      return { bid: chooseBid(state.hands[seat], state.trump) };
    }
    const legal = legalCards(state, seat);
    const need = state.tricks[seat] < state.bids[seat];
    if (state.trick.cards.length === 0) {
      return { card: need ? highestCard(legal) : lowestCard(legal) };
    }
    const winning = legal.filter(function (c) {
      const cTrump = state.trump !== null && suitOf(c) === state.trump;
      // A card wins (so far) if it beats the best card already played.
      let best = state.trick.cards[0];
      for (const played of state.trick.cards) {
        const pTrump = state.trump !== null && suitOf(played.card) === state.trump;
        const bTrump0 = state.trump !== null && suitOf(best.card) === state.trump;
        if (pTrump && !bTrump0) best = played;
        else if (pTrump === bTrump0 && suitOf(played.card) === suitOf(best.card) &&
                 RANK_VALUE[rankOf(played.card)] > RANK_VALUE[rankOf(best.card)]) best = played;
      }
      const bTrump = state.trump !== null && suitOf(best.card) === state.trump;
      if (cTrump && !bTrump) return true;
      return cTrump === bTrump && suitOf(c) === suitOf(best.card) &&
        RANK_VALUE[rankOf(c)] > RANK_VALUE[rankOf(best.card)];
    });
    if (need && winning.length > 0) return { card: lowestCard(winning) };
    if (!need) {
      const losing = legal.filter(function (c) { return winning.indexOf(c) < 0; });
      if (losing.length > 0) return { card: lowestCard(losing) };
    }
    return { card: lowestCard(legal) };
  },

  randomMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    if (state.phase === "bid") {
      const hand = state.hands[seat].slice();
      const bid = [];
      for (let k = 0; k < 3; k++) {
        const i = Math.floor(ctx.random() * hand.length);
        bid.push(hand[i]);
        hand.splice(i, 1);
      }
      return { bid: bid };
    }
    const legal = legalCards(state, seat);
    return { card: legal[Math.floor(ctx.random() * legal.length)] };
  },

  viewFor(state, playerId, ctx) {
    const seat = playerId === null ? -1 : ctx.players.findIndex(function (p) { return p.id === playerId; });
    return {
      hand: seat >= 0 ? state.hands[seat].slice() : [],
      bid_cards: seat >= 0 ? state.bid_cards[seat].slice() : [],
      bid: seat >= 0 ? state.bids[seat] : null,
      bids_placed: state.bids.map(function (b) { return b !== null; }),
      hand_counts: state.hands.map(function (h) { return h.length; }),
      trump: state.trump,
      deal: state.deal,
      dealer: state.dealer,
      phase: state.phase,
      tricks: state.tricks.slice(),
      trick_number: state.trick_number,
      trick: { leader: state.trick.leader, cards: state.trick.cards.map(function (c) { return { player: c.player, card: c.card }; }) },
      last_trick: state.last_trick === null ? null : {
        leader: state.last_trick.leader,
        cards: state.last_trick.cards.map(function (c) { return { player: c.player, card: c.card }; }),
        winner: state.last_trick.winner
      },
      scores: state.scores.slice(),
      last_deal: state.last_deal === null ? null : {
        trump: state.last_deal.trump,
        bids: state.last_deal.bids.slice(),
        tricks: state.last_deal.tricks.slice(),
        made: state.last_deal.made.slice(),
        points: state.last_deal.points.slice()
      },
      winner: state.winner,
      to_move: state.to_move
    };
  }
};

{
  function choicesForTurn(state,seat) {
  return state.phase==="bid" ? [] : legalCards(state,seat).map(card=>({card}));
  }
  function bounds(key,min,max,same_suit=false) {return {key,min,max,same_suit};}
  function selectionForTurn(state,seat) {return state.phase==="bid" ? bounds("bid",3,3) : null;
  }
  const viewFor=game.viewFor;
  game.viewFor=function(state,id,ctx) {
    const view=viewFor.call(this,state,id,ctx);
    const seat=ctx.players.findIndex(p=>p.id===id);
    const acting=seat>=0 && (state.phase!=="over" && state.to_move===seat);
    const available=acting ? choicesForTurn(state,seat) : [];
    return {...view,choices:available,selection:acting ? selectionForTurn(state,seat) : null};
  };
}

// Report the game's outcome independently of its token settlement.
{
  function matchOutcomeFromRules(state, ctx) {
    return {kind: 'win', winner_ids: winnersOf(state.scores).map(seat => ctx.players[seat].id)};
  }
  const applyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {
    const result = applyMove.call(this, state, playerId, move, ctx);
    if (result.turn !== null || result.outcome !== undefined) return result;
    return { ...result, outcome: matchOutcomeFromRules(result.state, ctx) };
  };
}
