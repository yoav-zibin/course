"use strict";
// Three Thirteen (declarative edition), for 2 to 6 players.
// Rules: en.wikipedia.org/wiki/Three_thirteen (the class sheet's link). Two 52-card decks without
// jokers. Eleven rounds: round 1 deals 3 cards each, round 11 deals 13; the wild rank is the
// number of cards dealt (threes in round 1 ... jacks, queens, kings in rounds 9-11). A turn: draw
// the top card of the stock or of the discard pile, then discard one card. A set is three or more
// cards of one rank, or a run of three or more of one suit in sequence; wild cards stand for any
// card, any number of them, even a set of wild cards only. A player whose remaining cards all form
// sets after the discard goes out; every other player then gets one last turn. Cards not in sets
// score their value (ace 1, number cards their number, J 11, Q 12, K 13). Lowest total after
// eleven rounds wins; ties share the win.
// Choices where the page is silent or gives variants: the base rules (ace low only, no jokers, no
// bonus for going out); the game arranges every hand into the sets that leave the fewest points,
// so going out is detected automatically when a player discards; 2 to 6 players (two decks cannot
// deal 13 cards to more); when the stock runs out the discard pile except its top card is
// shuffled into a new stock, and if there is still nothing to draw the round ends.
// ---- shared rules
const RANKS = "A23456789TJQK", SUITS = "SHDC", ROUNDS = 11;
const rankOf = (c) => RANKS.indexOf(c[0]) + 1;      // ace 1 ... king 13
const suitOf = (c) => c[1];
const dealSize = (round) => round + 3;               // 3 ... 13
const wildRank = (round) => dealSize(round);         // 3 ... 13 (J Q K)
const isWild = (c, round) => rankOf(c) === wildRank(round);
const cardPoints = (c) => rankOf(c);

function ttShuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function newDeck() {
  const cards = [];
  for (let d = 0; d < 2; d++) for (const s of SUITS) for (const r of RANKS) cards.push(r + s);
  return cards;
}
function sortHand(hand, round) {
  const key = (c) => (isWild(c, round) ? 100 : 0) + SUITS.indexOf(suitOf(c)) * 20 + rankOf(c);
  return [...hand].sort((a, b) => key(a) - key(b));
}

/** Can these naturals plus [wilds] wild cards form one set? */
function isSet(naturals, wilds) {
  const n = naturals.length + wilds;
  if (n < 3) return false;
  if (!naturals.length) return true;
  if (naturals.every((c) => c[0] === naturals[0][0])) return true;
  if (!naturals.every((c) => suitOf(c) === suitOf(naturals[0]))) return false;
  const ranks = naturals.map(rankOf).sort((a, b) => a - b);
  for (let i = 1; i < ranks.length; i++) if (ranks[i] === ranks[i - 1]) return false;
  const gaps = ranks[ranks.length - 1] - ranks[0] + 1 - ranks.length;
  return gaps <= wilds;
}

/**
 * The arrangement of [hand] that leaves the fewest points: {sets: [[cards]], deadwood: [cards], points}.
 * Exhaustive over the naturals with memo; wild cards are spread over the sets at the end.
 */
function bestArrangement(hand, round) {
  const wilds = hand.filter((c) => isWild(c, round));
  const naturals = sortHand(hand.filter((c) => !isWild(c, round)), round);
  const memo = new Map();
  // Returns the best {points, groups:[[indexes]], dead:[indexes], used} for naturals[from..] with w wilds free.
  function solve(mask, w) {
    const key = mask + ":" + w;
    if (memo.has(key)) return memo.get(key);
    let first = -1;
    for (let i = 0; i < naturals.length; i++) if (!(mask & (1 << i))) { first = i; break; }
    if (first < 0) { const r = { points: 0, groups: [], dead: [], wildsLeft: w }; memo.set(key, r); return r; }
    // Option 1: the first free card is deadwood.
    const rest = solve(mask | (1 << first), w);
    let best = { points: rest.points + cardPoints(naturals[first]), groups: rest.groups, dead: [first, ...rest.dead], wildsLeft: rest.wildsLeft };
    // Option 2: a set containing the first free card (same rank, or a run of its suit).
    const c = naturals[first];
    const candidates = [];
    for (let i = first + 1; i < naturals.length; i++) {
      if (mask & (1 << i)) continue;
      const d = naturals[i];
      if (d[0] === c[0] || suitOf(d) === suitOf(c)) candidates.push(i);
    }
    const limit = Math.min(candidates.length, 12);
    for (let sub = 0; sub < (1 << limit); sub++) {
      const members = [first];
      for (let k = 0; k < limit; k++) if (sub & (1 << k)) members.push(candidates[k]);
      const cards = members.map((i) => naturals[i]);
      for (let use = 0; use <= w; use++) {
        if (!isSet(cards, use)) continue;
        let m2 = mask;
        for (const i of members) m2 |= 1 << i;
        const r = solve(m2, w - use);
        if (r.points < best.points) best = { points: r.points, groups: [{ members, wilds: use }, ...r.groups], dead: r.dead, wildsLeft: r.wildsLeft };
        break; // the fewest wilds that make this set; spare wilds are added at the end
      }
    }
    memo.set(key, best);
    return best;
  }
  const r = solve(0, wilds.length);
  const sets = r.groups.map((g) => g.members.map((i) => naturals[i]));
  let w = 0;
  r.groups.forEach((g, k) => { for (let j = 0; j < g.wilds; j++) sets[k].push(wilds[w++]); });
  // Spare wild cards join a set (any set can take more), or make a set of their own if there are
  // three; one or two spare wilds with no set to join are deadwood.
  const spare = wilds.slice(w);
  const deadwood = r.dead.map((i) => naturals[i]);
  if (spare.length && sets.length) sets[0].push(...spare);
  else if (spare.length >= 3) sets.push(spare);
  else deadwood.push(...spare);
  return { sets, deadwood, points: deadwood.reduce((s, c2) => s + cardPoints(c2), 0) };
}

function ttDeal(state, round, rng) {
  const n = state.hands.length;
  const deck = ttShuffle(newDeck(), rng);
  const size = dealSize(round);
  const hands = [];
  for (let i = 0; i < n; i++) hands.push(sortHand(deck.slice(i * size, (i + 1) * size), round));
  const discard = [deck[n * size]];
  const stock = deck.slice(n * size + 1);
  const dealer = round % n;
  return { ...state, round, hands, stock, discard, to_move: (dealer + 1) % n, phase: "draw", out: null, last_turns: 0, last: null };
}

function ttEndRound(state, rng) {
  const scores = state.hands.map((h) => bestArrangement(h, state.round).points);
  const totals = state.totals.map((t, i) => t + scores[i]);
  const history = state.history.concat([{ round: state.round, out: state.out, scores,
    hands: state.hands.map((h) => bestArrangement(h, state.round)) }]);
  const next = { ...state, totals, history };
  if (state.round + 1 >= ROUNDS) {
    const best = Math.min(...totals);
    return { ...next, phase: "over", over: true, winners: totals.map((_, i) => i).filter((i) => totals[i] === best) };
  }
  return ttDeal(next, state.round + 1, rng);
}

function ttApply(state, seat, move, rng) {
  if (state.over) throw new InvalidMove("the game is over");
  if (seat !== state.to_move) throw new InvalidMove("it is not your turn");
  const hand = state.hands[seat];
  const setHand = (h) => state.hands.map((x, i) => (i === seat ? sortHand(h, state.round) : x));
  if (move.draw !== undefined) {
    if (state.phase !== "draw") throw new InvalidMove("you have already drawn");
    if (move.draw === "discard") {
      if (!state.discard.length) throw new InvalidMove("the discard pile is empty");
      const card = state.discard[state.discard.length - 1];
      return { ...state, hands: setHand(hand.concat([card])), discard: state.discard.slice(0, -1), phase: "discard",
               taken: card, last: { seat, kind: "take", card } };
    }
    let stock = state.stock, discard = state.discard;
    if (!stock.length) {
      stock = ttShuffle(discard.slice(0, -1), rng);
      discard = discard.slice(-1);
      if (!stock.length) return ttEndRound({ ...state, last: { seat, kind: "stuck" } }, rng);
    }
    return { ...state, hands: setHand(hand.concat([stock[0]])), stock: stock.slice(1), discard, phase: "discard",
             taken: null, last: { seat, kind: "draw" } };
  }
  if (state.phase !== "discard") throw new InvalidMove("draw a card first");
  const k = hand.indexOf(move.discard);
  if (k < 0) throw new InvalidMove("you do not have that card");
  const left = hand.filter((_, i) => i !== k);
  const n = state.hands.length;
  let next = { ...state, hands: setHand(left), discard: state.discard.concat([move.discard]), taken: null,
               last: { seat, kind: "discard", card: move.discard } };
  if (state.out === null) {
    if (bestArrangement(left, state.round).points === 0) {
      next = { ...next, out: seat, last_turns: 0, last: { seat, kind: "out", card: move.discard } };
    }
  } else {
    next = { ...next, last_turns: state.last_turns + 1 };
  }
  if (next.out !== null && next.last_turns >= n - 1) return ttEndRound({ ...next, phase: "draw" }, rng);
  return { ...next, to_move: (seat + 1) % n, phase: "draw" };
}

/** A sensible player: take the discard only when it joins a set and lowers the score; throw away
 *  the highest-scoring card that is in no set (or, with everything in sets, the card that lets it go out). */
function ttChoose(state, seat) {
  const hand = state.hands[seat], round = state.round;
  if (state.phase === "draw") {
    const top = state.discard[state.discard.length - 1];
    if (!top || isWild(top, round)) return { draw: top ? "discard" : "stock" };
    const now = bestArrangement(hand, round);
    const withTop = bestArrangement(hand.concat([top]), round);
    const inSet = withTop.sets.some((set) => set.includes(top));
    return { draw: inSet && withTop.points < now.points + cardPoints(top) ? "discard" : "stock" };
  }
  const best = bestArrangement(hand, round);
  const spare = best.deadwood.filter((c) => !isWild(c, round) && (c !== state.taken || best.deadwood.length === 1));
  if (spare.length) {
    const pick = spare.reduce((a, b) => (cardPoints(b) > cardPoints(a) || (cardPoints(b) === cardPoints(a) && b < a) ? b : a));
    return { discard: pick };
  }
  // Everything is in sets (or only wilds are left over): find a card whose discard keeps the rest in sets.
  let fallback = null;
  for (const c of [...new Set(hand)]) {
    const left = hand.slice(); left.splice(left.indexOf(c), 1);
    if (bestArrangement(left, round).points === 0 && !isWild(c, round)) return { discard: c };
    if (fallback === null || cardPoints(c) > cardPoints(fallback)) fallback = c;
  }
  return { discard: best.deadwood.length ? best.deadwood[0] : fallback };
}
// ---- end shared rules ----

function ttSeat(ctx, playerId) { return ctx.players.findIndex((p) => p.id === playerId); }

function ttPayouts(winners, ctx) {
  const humans = ctx.players.filter((p) => p.kind === "human");
  if (!humans.length) return {};
  const out = Object.fromEntries(humans.map((h) => [h.id, 0]));
  const takers = winners.map((i) => ctx.players[i]).filter((p) => p.kind === "human");
  const pool = takers.length ? takers : humans;
  const share = Math.floor(ctx.pot / pool.length);
  pool.forEach((p, i) => { out[p.id] = share + (i < ctx.pot - share * pool.length ? 1 : 0); });
  return out;
}

const CARD = /^[A23456789TJQK][SHDC]$/;
function ttValidate(move) {
  const keys = move && typeof move === "object" && !Array.isArray(move) ? Object.keys(move) : [];
  const ok = keys.length === 1 && ((keys[0] === "draw" && (move.draw === "stock" || move.draw === "discard")) ||
    (keys[0] === "discard" && typeof move.discard === "string" && CARD.test(move.discard)));
  if (!ok) throw new InvalidMove("send a draw or a discard");
}

const game = {
  newMatch(ctx) {
    const n = ctx.players.length;
    if (n < 2 || n > 6) throw new InvalidMove("two to six players");
    const base = { round: 0, hands: Array.from({ length: n }, () => []), stock: [], discard: [], to_move: 0, phase: "draw",
                   out: null, last_turns: 0, taken: null, totals: Array(n).fill(0), history: [], last: null, over: false, winners: null };
    const state = ttDeal(base, 0, () => ctx.random());
    return { state, turn: [ctx.players[state.to_move].id] };
  },

  applyMove(state, playerId, move, ctx) {
    ttValidate(move);
    const seat = ttSeat(ctx, playerId);
    if (seat < 0) throw new InvalidMove("unknown player");
    const next = ttApply(state, seat, move, () => ctx.random());
    if (next.over) {
      return { state: next, turn: null, payouts: ttPayouts(next.winners, ctx),
               outcome: { kind: "win", winner_ids: next.winners.map((s) => ctx.players[s].id) } };
    }
    return { state: next, turn: [ctx.players[next.to_move].id] };
  },

  computerMove(state, playerId, ctx) { return ttChoose(state, ttSeat(ctx, playerId)); },

  randomMove(state, playerId, ctx) {
    const seat = ttSeat(ctx, playerId), hand = state.hands[seat];
    if (state.phase === "draw") return { draw: state.discard.length && ctx.random() < 0.3 ? "discard" : "stock" };
    if (ctx.random() < 0.7) return ttChoose(state, seat);
    return { discard: hand[Math.floor(ctx.random() * hand.length)] };
  },

  viewFor(state, playerId, ctx) {
    const seat = playerId === null ? -1 : ttSeat(ctx, playerId);
    const mine = seat >= 0 ? state.hands[seat] : null;
    return {
      round: state.round, rounds: ROUNDS, dealt: dealSize(state.round), wild: RANKS[wildRank(state.round) - 1],
      to_move: state.to_move, phase: state.phase, out: state.out, last_turns: state.last_turns,
      // Hands and the stock are secret; your own hand comes with its best arrangement.
      my_hand: mine, my_best: mine ? bestArrangement(mine, state.round) : null,
      hand_counts: state.hands.map((h) => h.length), stock_count: state.stock.length,
      discard_top: state.discard.length ? state.discard[state.discard.length - 1] : null,
      taken: seat === state.to_move ? state.taken : null,
      totals: state.totals, history: state.history, last: state.last, over: state.over, winners: state.winners,
      my_seat: seat >= 0 ? seat : null,
    };
  },
};
