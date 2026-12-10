"use strict";

// Cucumber server code (v2 Game API).
// Two-player Cucumber (Danish: Agurk), after the Danish rules on
// pagat.com and Wikipedia. Fixed variant used by this package:
//   * 52-card pack, ranks ace (14) down to 2; suits are irrelevant.
//   * A match is 5 deals. Each deal: 7 cards each, the rest of the pack
//     is set aside unseen; 7 tricks are played.
//   * Seat 0 leads the first trick of deals 1, 3 and 5; seat 1 leads
//     deals 2 and 4. The winner of a trick leads the next trick.
//   * The leader plays any card. Each following player must either play
//     a card whose rank is at least as high as the highest card so far
//     in the trick, or play their lowest card. Exception (the ace rule):
//     once an ace has been played to a trick, no card may beat it —
//     every following player must play their lowest card.
//   * A led ace holds the trick. Otherwise, the highest card wins,
//     and the last of equally high cards takes it.
//   * The first six tricks score nothing. Whoever takes the seventh
//     trick scores penalty points equal to the rank of the card that
//     took it (ace 14, king 13, queen 12, jack 11, spots face value).
//   * After 5 deals the player with the fewest total penalty points
//     wins the match; equal totals are a draw. (The Danish same-rank
//     bonus and the lives / reincarnation rules are not used.)
// Each deal uses the platform’s seeded gameplay random stream.

const RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];
const RANK_VALUE = { A: 14, K: 13, Q: 12, J: 11, "10": 10, "9": 9, "8": 8, "7": 7, "6": 6, "5": 5, "4": 4, "3": 3, "2": 2 };
const SUITS = ["S", "H", "D", "C"];
const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3 };
const DEALS = 5;
const ACE = 14;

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
    const r = RANK_VALUE[rankOf(b)] - RANK_VALUE[rankOf(a)];
    if (r !== 0) return r;
    return SUIT_ORDER[suitOf(a)] - SUIT_ORDER[suitOf(b)];
  });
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
function dealHands(ctx) {
  const deck = shuffledDeck(ctx.random);
  return [sortHand(deck.slice(0, 7)), sortHand(deck.slice(7, 14))];
}
function topRank(state) {
  let top = 0;
  for (const entry of state.trick.cards) {
    const r = RANK_VALUE[rankOf(entry.card)];
    if (r > top) top = r;
  }
  return top;
}
function lowestRank(hand) {
  let low = ACE + 1;
  for (const card of hand) {
    const r = RANK_VALUE[rankOf(card)];
    if (r < low) low = r;
  }
  return low;
}
// The cards a player may legally play. Leading: anything. Following:
// cards at least as high as the highest card so far, plus any card of
// the hand's lowest rank; if an ace is on top, only the lowest rank.
function legalCards(state, seat) {
  const hand = state.hands[seat];
  if (state.trick.cards.length === 0) return hand.slice();
  const top = topRank(state);
  const low = lowestRank(hand);
  if (top === ACE) {
    return hand.filter(function (c) { return RANK_VALUE[rankOf(c)] === low; });
  }
  return hand.filter(function (c) {
    const r = RANK_VALUE[rankOf(c)];
    return r >= top || r === low;
  });
}
function trickWinnerEntry(state) {
  const lead = state.trick.cards[0];
  if (rankOf(lead.card) === "A") return lead;
  let best = null;
  let bestRank = 0;
  for (const entry of state.trick.cards) {
    const r = RANK_VALUE[rankOf(entry.card)];
    if (r >= bestRank) { bestRank = r; best = entry; }
  }
  return best;
}
function lowestOf(cards) {
  return cards.slice().sort(function (a, b) {
    const r = RANK_VALUE[rankOf(a)] - RANK_VALUE[rankOf(b)];
    if (r !== 0) return r;
    return SUIT_ORDER[suitOf(a)] - SUIT_ORDER[suitOf(b)];
  })[0];
}
function copyTrick(trick) {
  return { leader: trick.leader, cards: trick.cards.map(function (c) { return { player: c.player, card: c.card }; }) };
}
function copyLastTrick(last) {
  if (last === null) return null;
  return { leader: last.leader, cards: last.cards.map(function (c) { return { player: c.player, card: c.card }; }), winner: last.winner };
}
function copyState(state) {
  return {
    hands: [state.hands[0].slice(), state.hands[1].slice()],
    deal: state.deal,
    trick_number: state.trick_number,
    trick: copyTrick(state.trick),
    last_trick: copyLastTrick(state.last_trick),
    last_deal: state.last_deal === null ? null : { loser: state.last_deal.loser, points: state.last_deal.points, card: state.last_deal.card },
    scores: [state.scores[0], state.scores[1]],
    winner: state.winner,
    to_move: state.to_move,
    phase: state.phase
  };
}
function settle(state, ctx) {
  // state.winner: 0/1 = that seat wins the match (fewest points), -1 = tie.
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

const game = {
  newMatch(ctx) {
    const state = {
      hands: dealHands(ctx),
      deal: 0,
      trick_number: 0,
      trick: { leader: 0, cards: [] },
      last_trick: null,
      last_deal: null,
      scores: [0, 0],
      winner: null,
      to_move: 0,
      phase: "play"
    };
    return { state: state, turn: [ctx.players[0].id] };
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
      throw new InvalidMove("that is not a valid card");
    }
    const hand = state.hands[seat];
    if (hand.indexOf(move.card) < 0) {
      throw new InvalidMove("that card is not in your hand");
    }
    const legal = legalCards(state, seat);
    if (legal.indexOf(move.card) < 0) {
      if (state.trick.cards.length > 0 && topRank(state) === ACE) {
        throw new InvalidMove("an ace cannot be beaten");
      }
      throw new InvalidMove("you must head the trick or play your lowest card");
    }
    const next = copyState(state);
    next.hands[seat] = next.hands[seat].filter(function (c) { return c !== move.card; });
    next.trick.cards.push({ player: seat, card: move.card });
    if (next.trick.cards.length === 1) {
      next.to_move = 1 - seat;
      return { state: next, turn: [ctx.players[1 - seat].id] };
    }
    const winEntry = trickWinnerEntry(next);
    const winSeat = winEntry.player;
    next.last_trick = { leader: next.trick.leader, cards: next.trick.cards.slice(), winner: winSeat };
    if (next.trick_number === 6) {
      // Last trick of the deal: its winner scores penalty points.
      const points = RANK_VALUE[rankOf(winEntry.card)];
      next.scores[winSeat] += points;
      next.last_deal = { loser: winSeat, points: points, card: winEntry.card };
      if (next.deal === DEALS - 1) {
        next.phase = "over";
        next.winner = next.scores[0] < next.scores[1] ? 0 : next.scores[1] < next.scores[0] ? 1 : -1;
        next.trick = { leader: winSeat, cards: [] };
        return { state: next, turn: null, payouts: settle(next, ctx) };
      }
      next.deal += 1;
      next.hands = dealHands(ctx);
      next.trick_number = 0;
      next.trick = { leader: next.deal % 2, cards: [] };
      next.to_move = next.deal % 2;
      return { state: next, turn: [ctx.players[next.to_move].id] };
    }
    next.trick = { leader: winSeat, cards: [] };
    next.trick_number += 1;
    next.to_move = winSeat;
    return { state: next, turn: [ctx.players[winSeat].id] };
  },

  computerMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    const hand = state.hands[seat];
    const legal = legalCards(state, seat);
    const lastTrick = state.trick_number === 6;
    if (state.trick.cards.length === 0) {
      // Leading: play sharp (highest card) except on the last trick.
      if (lastTrick) return { card: lowestOf(hand) };
      return { card: hand[0] };
    }
    if (lastTrick) return { card: lowestOf(legal) };
    const top = topRank(state);
    const heading = legal.filter(function (c) { return RANK_VALUE[rankOf(c)] >= top; });
    if (heading.length > 0) return { card: lowestOf(heading) };
    return { card: lowestOf(legal) };
  },

  randomMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    const legal = legalCards(state, seat);
    return { card: legal[Math.floor(ctx.random() * legal.length)] };
  },

  viewFor(state, playerId, ctx) {
    const seat = playerId === null ? -1 : ctx.players.findIndex(function (p) { return p.id === playerId; });
    return {
      hand: seat >= 0 ? state.hands[seat].slice() : [],
      hand_counts: [state.hands[0].length, state.hands[1].length],
      deal: state.deal,
      trick_number: state.trick_number,
      trick: copyTrick(state.trick),
      last_trick: copyLastTrick(state.last_trick),
      last_deal: state.last_deal === null ? null : { loser: state.last_deal.loser, points: state.last_deal.points, card: state.last_deal.card },
      scores: [state.scores[0], state.scores[1]],
      winner: state.winner,
      to_move: state.to_move,
      phase: state.phase
    };
  }
};

// Offer only the active viewer's legal choices.
{
  const originalViewFor = game.viewFor;
  game.viewFor = (state, playerId, ctx) => {
    const view = originalViewFor.call(game, state, playerId, ctx);
    const seat = ctx.players.findIndex(player => player.id === playerId);
    const active = seat >= 0 && seat === state.to_move && state.winner == null && state.phase !== 'over';
    return {...view, options: active ? legalCards(state, seat).map(card => ({card})) : []};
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
