"use strict";

// Sedma server code (v2 Game API).
// The Czech point-trick game Sedma in its basic two-player form, as
// described by Parlett (The Penguin Book of Card Games / The A-Z of Card
// Games), summarised in Wikipedia "Sedma" and on pagat.com (Sedma and
// Zsirozas). Fixed variant used by this package:
//   * 32-card French-suited pack: A, K, Q, J, 10, 9, 8, 7 in each suit.
//     Suits never matter and there is no trump; there is no ranking order
//     between different ranks.
//   * Two players. Each deal: four cards each, the other 24 form a stock.
//     The non-dealer leads the first trick of the deal; the deal
//     alternates (seat 0 deals deal 1, seat 1 deal 2, seat 0 deal 3).
//   * Play: any card may be played to a trick at any time. A trick is won
//     by the LAST player to play a card of the same rank as the card led.
//     Sevens are wild: a seven counts as the rank of the card led. A seven
//     that is led simply counts as a seven, so only another seven beats it.
//   * After each trick the winner draws first, then the loser, each back
//     up to four cards while the stock lasts; the winner leads next.
//   * Scoring: aces and tens are worth 10 points each, and the winner of
//     the last trick of a deal scores 10 more points -- 90 points in every
//     deal. A match is exactly three deals; the higher total wins the
//     match, and an equal total is a draw.
//   * The documented "keep the trick alive" continuation and the
//     partnership four-player game are NOT used.
//   * Settling: this game itself stakes no tokens; if there is a pot, the
//     match winner, if human, takes it; if a computer won, the only human
//     gets the pot back; a draw splits the pot between the humans.
// Each shuffle uses the platform's seeded gameplay RNG.

const DEALS = 3;
const RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7"];
const POINTS = { A: 10, "10": 10 };
const SUITS = ["S", "H", "D", "C"];
const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3 };
const RANK_ORDER = { A: 0, K: 1, Q: 2, J: 3, "10": 4, "9": 5, "8": 6, "7": 7 };

function rankOf(card) {
  return card.length === 3 ? card.slice(0, 2) : card[0];
}
function suitOf(card) {
  return card[card.length - 1];
}
function isCard(card) {
  return typeof card === "string" && card.length >= 2 && card.length <= 3 &&
    Object.prototype.hasOwnProperty.call(RANK_ORDER, rankOf(card)) &&
    Object.prototype.hasOwnProperty.call(SUIT_ORDER, suitOf(card)) &&
    (card.length === 2 || rankOf(card) === "10");
}
function cardPoints(card) {
  return POINTS[rankOf(card)] || 0;
}
function sortHand(hand) {
  return hand.slice().sort(function (a, b) {
    const v = RANK_ORDER[rankOf(a)] - RANK_ORDER[rankOf(b)];
    if (v !== 0) return v;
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
// Deal the deal numbered state.deal_number: the non-dealer (who leads)
// receives cards first, four each, one at a time; the rest is the stock.
function dealInto(state, ctx) {
  const deck = shuffledDeck(() => ctx.random());
  const leader = 1 - state.dealer;
  const hands = [[], []];
  for (let round = 0; round < 4; round++) {
    hands[leader].push(deck[round * 2]);
    hands[state.dealer].push(deck[round * 2 + 1]);
  }
  state.hands = [sortHand(hands[0]), sortHand(hands[1])];
  state.stock = deck.slice(8);
  state.captured = [[], []];
  state.deal_points = [0, 0];
  state.trick = { leader: leader, cards: [] };
  state.trick_number = 0;
  state.to_move = leader;
}
function copyState(state) {
  return {
    hands: [state.hands[0].slice(), state.hands[1].slice()],
    stock: state.stock.slice(),
    dealer: state.dealer,
    deal_number: state.deal_number,
    scores: [state.scores[0], state.scores[1]],
    deal_points: [state.deal_points[0], state.deal_points[1]],
    captured: [state.captured[0].slice(), state.captured[1].slice()],
    phase: state.phase,
    trick: { leader: state.trick.leader, cards: state.trick.cards.map(function (c) { return { player: c.player, card: c.card }; }) },
    trick_number: state.trick_number,
    last_trick: state.last_trick === null ? null : { leader: state.last_trick.leader, cards: state.last_trick.cards.map(function (c) { return { player: c.player, card: c.card }; }), winner: state.last_trick.winner },
    last_deal: state.last_deal === null ? null : { points: [state.last_deal.points[0], state.last_deal.points[1]], winner: state.last_deal.winner },
    winner: state.winner,
    draw: state.draw,
    to_move: state.to_move
  };
}
function settle(state, ctx) {
  if (ctx.pot === 0) return {};
  const humans = ctx.players.filter(function (p) { return p.kind === "human" && p.active !== false; });
  if (humans.length === 0) return {};
  if (state.draw) {
    const payouts = {};
    const share = Math.floor(ctx.pot / humans.length);
    let rest = ctx.pot - share * humans.length;
    for (const h of humans) {
      payouts[h.id] = share + (rest > 0 ? 1 : 0);
      if (rest > 0) rest -= 1;
    }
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
// Does a played card take the trick over the card led? It must equal the
// led rank, or be a seven (wild; a led seven is simply rank seven).
function takesOver(card, ledRank) {
  return rankOf(card) === ledRank || rankOf(card) === "7";
}
// Finish the current deal on a copy of the state whose last trick has
// just been scored: either deal the next deal or end the match.
function endDeal(next, ctx) {
  next.scores[0] += next.deal_points[0];
  next.scores[1] += next.deal_points[1];
  const dw = next.deal_points[0] > next.deal_points[1] ? 0 :
    next.deal_points[1] > next.deal_points[0] ? 1 : -1;
  next.last_deal = { points: [next.deal_points[0], next.deal_points[1]], winner: dw };
  if (next.deal_number >= DEALS) {
    next.phase = "over";
    if (next.scores[0] > next.scores[1]) { next.winner = 0; next.draw = false; }
    else if (next.scores[1] > next.scores[0]) { next.winner = 1; next.draw = false; }
    else { next.winner = null; next.draw = true; }
    return { state: next, turn: null, payouts: settle(next, ctx) };
  }
  next.deal_number += 1;
  next.dealer = (next.deal_number - 1) % 2;
  dealInto(next, ctx);
  return { state: next, turn: [ctx.players[next.to_move].id] };
}
function lowestWorthless(cards) {
  // A card worth no points and not a seven; prefer ranks held safely.
  const plain = cards.filter(function (c) { return cardPoints(c) === 0 && rankOf(c) !== "7"; });
  if (plain.length === 0) return null;
  return plain.slice().sort(function (a, b) {
    const v = RANK_ORDER[rankOf(b)] - RANK_ORDER[rankOf(a)];
    if (v !== 0) return v;
    return SUIT_ORDER[suitOf(a)] - SUIT_ORDER[suitOf(b)];
  })[0];
}

const game = {
  newMatch(ctx) {
    const state = {
      hands: [[], []],
      stock: [],
      dealer: 0,
      deal_number: 1,
      scores: [0, 0],
      deal_points: [0, 0],
      captured: [[], []],
      phase: "play",
      trick: { leader: 1, cards: [] },
      trick_number: 0,
      last_trick: null,
      last_deal: null,
      winner: null,
      draw: false,
      to_move: 1
    };
    dealInto(state, ctx);
    return { state: state, turn: [ctx.players[1].id] };
  },

  applyMove(state, playerId, move, ctx) {
    if (!move || typeof move !== "object" || Array.isArray(move) || typeof move.card !== "string") {
      throw new InvalidMove("send a card");
    }
    if (state.phase === "over") {
      throw new InvalidMove("the game is over");
    }
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    if (seat < 0 || seat !== state.to_move) {
      throw new InvalidMove("it is not your turn");
    }
    if (!isCard(move.card)) {
      throw new InvalidMove("that is not a valid card");
    }
    if (state.hands[seat].indexOf(move.card) < 0) {
      throw new InvalidMove("that card is not in your hand");
    }
    const next = copyState(state);
    next.hands[seat] = next.hands[seat].filter(function (c) { return c !== move.card; });
    if (next.trick.cards.length === 0) next.trick.leader = seat;
    next.trick.cards.push({ player: seat, card: move.card });
    if (next.trick.cards.length === 1) {
      next.to_move = 1 - seat;
      return { state: next, turn: [ctx.players[1 - seat].id] };
    }
    // The trick is complete: the last card matching the led rank (or a
    // seven) wins it. The led card always matches its own rank.
    const ledRank = rankOf(next.trick.cards[0].card);
    let winnerSeat = next.trick.cards[0].player;
    for (const played of next.trick.cards) {
      if (takesOver(played.card, ledRank)) winnerSeat = played.player;
    }
    for (const played of next.trick.cards) {
      next.captured[winnerSeat].push(played.card);
      next.deal_points[winnerSeat] += cardPoints(played.card);
    }
    next.last_trick = { leader: next.trick.leader, cards: next.trick.cards.slice(), winner: winnerSeat };
    next.trick_number += 1;
    if (next.trick_number === 16) {
      // Last trick of the deal: 10 extra points, then the deal ends.
      next.deal_points[winnerSeat] += 10;
      next.trick = { leader: winnerSeat, cards: [] };
      next.to_move = winnerSeat;
      return endDeal(next, ctx);
    }
    // Replenish: winner first, then the loser, back up to four cards.
    for (const s of [winnerSeat, 1 - winnerSeat]) {
      while (next.hands[s].length < 4 && next.stock.length > 0) {
        next.hands[s].push(next.stock.shift());
      }
      next.hands[s] = sortHand(next.hands[s]);
    }
    next.trick = { leader: winnerSeat, cards: [] };
    next.to_move = winnerSeat;
    return { state: next, turn: [ctx.players[winnerSeat].id] };
  },

  computerMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    const hand = state.hands[seat].slice();
    if (state.trick.cards.length === 0) {
      // Leading: shed a worthless card, keep points and sevens in hand.
      const plain = lowestWorthless(hand);
      if (plain !== null) return { card: plain };
      const point = hand.filter(function (c) { return cardPoints(c) > 0; });
      if (point.length > 0) return { card: sortHand(point)[0] };
      return { card: hand[0] };
    }
    const ledCard = state.trick.cards[0].card;
    const ledRank = rankOf(ledCard);
    const tablePoints = state.trick.cards.reduce(function (sum, p) { return sum + cardPoints(p.card); }, 0);
    let currentWinner = state.trick.cards[0].player;
    for (const played of state.trick.cards) {
      if (takesOver(played.card, ledRank)) currentWinner = played.player;
    }
    if (currentWinner === seat) {
      // Already winning: smear a point card onto the trick, else shed junk.
      const points = hand.filter(function (c) { return cardPoints(c) > 0; });
      if (points.length > 0) return { card: sortHand(points)[0] };
      const plain = lowestWorthless(hand);
      if (plain !== null) return { card: plain };
      return { card: hand[0] };
    }
    // Losing: matching cards win the trick. Prefer an equal-rank card
    // over a seven; only spend a seven when the trick holds points.
    const equals = hand.filter(function (c) { return rankOf(c) === ledRank; });
    const sevens = hand.filter(function (c) { return rankOf(c) === "7"; });
    if (equals.length > 0) {
      const plainEqual = equals.filter(function (c) { return cardPoints(c) === 0; });
      if (plainEqual.length > 0) return { card: sortHand(plainEqual)[0] };
      if (tablePoints > 0 || sevens.length === 0) return { card: sortHand(equals)[0] };
      return { card: sevens[0] };
    }
    if (sevens.length > 0 && tablePoints > 0) return { card: sevens[0] };
    const plain = lowestWorthless(hand);
    if (plain !== null) return { card: plain };
    const points = hand.filter(function (c) { return cardPoints(c) > 0; });
    if (points.length > 0) return { card: sortHand(points)[0] };
    return { card: hand[0] };
  },

  randomMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    const hand = state.hands[seat];
    return { card: hand[Math.floor(ctx.random() * hand.length)] };
  },

  viewFor(state, playerId, ctx) {
    const seat = playerId === null ? -1 : ctx.players.findIndex(function (p) { return p.id === playerId; });
    const s = copyState(state);
    return {
      hand: seat >= 0 ? s.hands[seat] : [],
      hand_counts: [state.hands[0].length, state.hands[1].length],
      stock_count: state.stock.length,
      dealer: s.dealer,
      deal_number: s.deal_number,
      scores: s.scores,
      deal_points: s.deal_points,
      captured_counts: [state.captured[0].length, state.captured[1].length],
      phase: s.phase,
      trick: s.trick,
      trick_number: s.trick_number,
      last_trick: s.last_trick,
      last_deal: s.last_deal,
      winner: s.winner,
      draw: s.draw,
      to_move: s.to_move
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
    return {...view, options: active ? state.hands[seat].map(card => ({card})) : []};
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
