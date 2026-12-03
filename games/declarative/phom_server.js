"use strict";

// Phom (Phỏm / Tá Lả) server code (v2 Game API).
// The Vietnamese rummy game, in the northern form summarised on
// vinagames.com/phom.php (the English-language rules summary of the game
// also described on Wikipedia "Phom").
// Fixed variant used by this package:
//   * 2 players, one single deal is the whole match. 52-card pack.
//   * A phom is 3 or more cards of the same rank, or 3 or more cards of
//     the same suit in consecutive order (ace low only: A-2-3 is a run,
//     Q-K-A is not).
//   * Seat 0 deals and receives 10 cards; seat 1 receives 9. The dealer
//     moves first and simply discards one card (no draw on turn one).
//   * On later turns the player to move first TAKES a card: either EAT
//     the previous player's discard — allowed only to complete exactly
//     one phom together with 2 or more cards from the hand; the eaten
//     card stays face up in front of its new owner while held — or DRAW
//     the top card of the stock. After taking, the player discards one
//     card, which becomes the discard the next player may eat.
//   * Every eaten card must remain in a separate phom. The player may
//     rearrange phoms as long as every eaten card is still covered.
//   * The deal lasts exactly 4 rounds: each player discards 4 times.
//     In the last round, before discarding, a player must SHOW all the
//     phoms in their hand (the shown phoms are laid face up and locked;
//     the rest of the hand is junk). A player whose shown phoms leave no
//     junk at all has ù.
//   * Ù: as soon as a player's whole hand (after taking a card, after
//     discarding, or on showing in the last round) can be arranged into
//     phoms, that player wins the deal at once — "ù".
//   * If nobody has ù after both players have discarded 4 times, the
//     deal is scored: leftover (junk) cards count A=1, 2-10 face value,
//     J=11, Q=12, K=13. A player with no phom at all (móm) always loses
//     to a player with a phom; otherwise the lower junk total wins; on
//     an exact tie, the player who made the last discard of the deal
//     loses (the documented tie-break).
//   * Not implemented (documented simplifications): betting and the
//     monetary penalty payments of the table game, and gửi (laying a
//     card off on another player's phom in the last round) — the deal
//     is scored as above instead. The stock (33 cards) can never run
//     out: at most 8 cards are taken in a deal.
//   * Settling: this game itself stakes no tokens; if there is a pot,
//     the winner, if human, takes it; if the winner is a computer, the
//     pot is split equally among the humans (remainder to the earliest).
// Every shuffle is derived deterministically from the player ids and
// the pot (FNV-1a hash + splitmix-style PRNG), never from ctx.random(),
// so every function is fully verifiable.

const ROUNDS = 4;
const POINTS = { A: 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9, "10": 10, J: 11, Q: 12, K: 13 };
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const SUITS = ["S", "H", "D", "C"];
const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3 };

function rankOf(card) {
  return card.length === 3 ? card.slice(0, 2) : card[0];
}
function suitOf(card) {
  return card[card.length - 1];
}
function pointsOf(card) {
  return POINTS[rankOf(card)];
}
function sortHand(hand) {
  return hand.slice().sort(function (a, b) {
    const v = POINTS[rankOf(a)] - POINTS[rankOf(b)];
    if (v !== 0) return v;
    return SUIT_ORDER[suitOf(a)] - SUIT_ORDER[suitOf(b)];
  });
}
function hashText(s) {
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

// A phom: 3+ cards, all of one rank, or all of one suit with consecutive
// ranks (ace low only — Q-K-A is not a run because the points 12,13,1
// are not consecutive).
function isPhom(cards) {
  if (!Array.isArray(cards) || cards.length < 3) return false;
  const r0 = rankOf(cards[0]);
  if (cards.every(function (c) { return rankOf(c) === r0; })) return true;
  const s0 = suitOf(cards[0]);
  if (!cards.every(function (c) { return suitOf(c) === s0; })) return false;
  const pts = cards.map(pointsOf).sort(function (a, b) { return a - b; });
  for (let i = 1; i < pts.length; i++) {
    if (pts[i] !== pts[i - 1] + 1) return false;
  }
  return true;
}
function eatenCount(cards, eaten) {
  let n = 0;
  for (const c of cards) if (eaten.indexOf(c) >= 0) n++;
  return n;
}
// A phom is usable by a player only if at most one of its cards was
// taken by eating.
function isUsablePhom(cards, eaten) {
  return isPhom(cards) && eatenCount(cards, eaten) <= 1;
}
// All subsets (as card arrays) of hand of size >= 3 that are usable
// phoms, generated structurally: every set (3+ cards of one rank,
// every sub-combination) and every window of a same-suit consecutive
// streak. Cards are unique, so index bitmasks identify the subsets.
function phomSubsets(hand, eaten) {
  const out = [];
  function pushMask(mask) {
    const cards = [];
    for (let i = 0; i < hand.length; i++) if (mask & (1 << i)) cards.push(hand[i]);
    if (eatenCount(cards, eaten) <= 1) out.push({ mask: mask, cards: cards });
  }
  // Sets: group indices by rank.
  const byRank = {};
  hand.forEach(function (c, i) {
    const r = rankOf(c);
    if (!byRank[r]) byRank[r] = [];
    byRank[r].push(i);
  });
  for (const r of Object.keys(byRank)) {
    const idx = byRank[r];
    if (idx.length < 3) continue;
    for (let m = 0; m < (1 << idx.length); m++) {
      let bits = 0;
      for (let j = 0; j < idx.length; j++) if (m & (1 << j)) bits++;
      if (bits < 3) continue;
      let mask = 0;
      for (let j = 0; j < idx.length; j++) if (m & (1 << j)) mask |= (1 << idx[j]);
      pushMask(mask);
    }
  }
  // Runs: per suit, the maximal consecutive streaks of present ranks;
  // every window of length >= 3 inside a streak is a phom.
  const bySuit = {};
  hand.forEach(function (c, i) {
    const s = suitOf(c);
    if (!bySuit[s]) bySuit[s] = [];
    bySuit[s].push({ p: pointsOf(c), i: i });
  });
  for (const s of Object.keys(bySuit)) {
    const arr = bySuit[s].slice().sort(function (a, b) { return a.p - b.p; });
    let start = 0;
    for (let k = 1; k <= arr.length; k++) {
      if (k === arr.length || arr[k].p !== arr[k - 1].p + 1) {
        const streak = arr.slice(start, k);
        for (let a = 0; a < streak.length; a++) {
          let mask = 0;
          for (let b = a; b < streak.length; b++) {
            mask |= (1 << streak[b].i);
            if (b - a + 1 >= 3) pushMask(mask);
          }
        }
        start = k;
      }
    }
  }
  return out;
}
// Best arrangement of a hand: minimise leftover (junk) points, then
// maximise the number of cards covered by phoms. Returns
// { junk, junkCards, groups } with groups an array of card arrays.
// Hands have at most 10 cards, so a bitmask DP is trivially fast.
function arrange(hand, eaten) {
  const n = hand.length;
  const subs = phomSubsets(hand, eaten);
  const memo = {};
  function solve(mask) {
    if (mask === 0) return { junk: 0, covered: 0, groups: [] };
    if (mask in memo) return memo[mask];
    // Only cards taken from the stock or dealt initially can be junk.
    let low = 0;
    while (!(mask & (1 << low))) low++;
    let best = null;
    if (!eaten.includes(hand[low])) {
      const rest = solve(mask ^ (1 << low));
      if (rest) best = { junk: rest.junk + pointsOf(hand[low]), covered: rest.covered, groups: rest.groups };
    }
    for (const s of subs) {
      if ((s.mask & mask) === s.mask && (s.mask & (1 << low))) {
        const r = solve(mask ^ s.mask);
        if (!r) continue;
        const cand = { junk: r.junk, covered: r.covered + s.cards.length, groups: [s.cards].concat(r.groups) };
        if (!best || cand.junk < best.junk || (cand.junk === best.junk && cand.covered > best.covered)) best = cand;
      }
    }
    memo[mask] = best;
    return best;
  }
  const full = (1 << n) - 1;
  if (!eaten.every(card => hand.includes(card))) return null;
  const res = solve(full);
  if (!res) return null;
  const coveredSet = {};
  for (const g of res.groups) for (const c of g) coveredSet[c] = true;
  return {
    junk: res.junk,
    junkCards: hand.filter(function (c) { return !coveredSet[c]; }),
    groups: res.groups.map(function (g) { return sortHand(g); })
  };
}
function canArrangeAll(hand, eaten) {
  if (hand.length === 0) return false;
  const a = arrange(hand, eaten);
  return a !== null && a.junkCards.length === 0 && a.groups.length > 0;
}
function copyState(state) {
  return {
    hands: [state.hands[0].slice(), state.hands[1].slice()],
    stock: state.stock.slice(),
    discard_top: state.discard_top,
    discard_from: state.discard_from,
    eaten: [state.eaten[0].slice(), state.eaten[1].slice()],
    discards_made: [state.discards_made[0], state.discards_made[1]],
    round: state.round,
    phase: state.phase,
    shown: [
      state.shown[0].map(function (g) { return g.slice(); }),
      state.shown[1].map(function (g) { return g.slice(); })
    ],
    last_discard: state.last_discard === null ? null :
      { player: state.last_discard.player, card: state.last_discard.card },
    winner: state.winner,
    win_reason: state.win_reason,
    junk: state.junk === null ? null : state.junk.slice(),
    mom: state.mom === null ? null : state.mom.slice(),
    to_move: state.to_move
  };
}
function settle(state, ctx) {
  if (ctx.pot === 0) return {};
  const humans = ctx.players.filter(function (p) { return p.kind === "human"; });
  if (humans.length === 0) return {};
  const winnerPlayer = ctx.players[state.winner];
  if (winnerPlayer && winnerPlayer.kind === "human") {
    const payouts = {};
    payouts[winnerPlayer.id] = ctx.pot;
    return payouts;
  }
  const payouts = {};
  const share = Math.floor(ctx.pot / humans.length);
  let remainder = ctx.pot - share * humans.length;
  for (const h of humans) {
    payouts[h.id] = share + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder--;
  }
  return payouts;
}
function endMatch(next, ctx, winner, reason) {
  next.phase = "over";
  next.winner = winner;
  next.win_reason = reason;
  if (reason === "showdown") {
    // By the time a deal is scored, both players have shown in the
    // last round: their hands hold only junk, and the shown phoms are
    // locked. So the junk total is exactly the hand's points, and a
    // player is móm exactly when they showed no phom.
    const js = [];
    const ms = [];
    for (let s = 0; s < 2; s++) {
      js.push(next.hands[s].reduce(function (a, c) { return a + pointsOf(c); }, 0));
      ms.push(next.shown[s].length === 0);
    }
    next.junk = js;
    next.mom = ms;
  }
  return { state: next, turn: null, payouts: settle(next, ctx) };
}
// Showdown winner: a player with a phom beats a móm player; otherwise
// the lower junk total wins; an exact tie goes against the player who
// made the last discard of the deal.
function showdownWinner(state) {
  const js = state.junk, ms = state.mom;
  if (ms[0] !== ms[1]) return ms[0] ? 1 : 0;
  if (js[0] !== js[1]) return js[0] < js[1] ? 0 : 1;
  return 1 - state.last_discard.player;
}
// After a take (draw or eat): ù with a full hand wins at once; else the
// turn moves to the show phase in the last round, else to discarding.
function afterTake(next, ctx, seat) {
  if (canArrangeAll(next.hands[seat], next.eaten[seat])) {
    return endMatch(next, ctx, seat, "u");
  }
  next.phase = next.discards_made[seat] === ROUNDS - 1 ? "show" : "discard";
  next.to_move = seat;
  return { state: next, turn: [ctx.players[seat].id] };
}
// Multiset-subset check: every card in `cards` is held, counting copies.
function holdsAll(hand, cards) {
  const pool = hand.slice();
  for (const c of cards) {
    const i = pool.indexOf(c);
    if (i < 0) return false;
    pool.splice(i, 1);
  }
  return true;
}
function removeCards(hand, cards) {
  const out = hand.slice();
  for (const c of cards) {
    const i = out.indexOf(c);
    if (i >= 0) out.splice(i, 1);
  }
  return out;
}

const KEEP_EATEN = "keep each eaten card in a separate phom";

function canDiscard(state, seat, card) {
  return state.eaten[seat].length === 0 || state.shown[seat].length > 0 ||
    arrange(removeCards(state.hands[seat], [card]), state.eaten[seat]) !== null;
}

function eatOptions(state, seat) {
  const top = state.discard_top;
  if (top === null) return [];
  const hand = state.hands[seat].concat(top);
  const eaten = state.eaten[seat].concat(top);
  return phomSubsets(hand, eaten).filter(({cards}) => cards.includes(top))
    .map(({cards}) => cards.filter(card => card !== top))
    .filter(cards => canKeepEarlierPhoms(state, seat, cards))
    .map(cards => ({action: "eat", cards}));
}

function canKeepEarlierPhoms(state, seat, cards) {
  return state.eaten[seat].length === 0 ||
    arrange(removeCards(state.hands[seat], cards), state.eaten[seat]) !== null;
}

const game = {
  newMatch(ctx) {
    const deck = shuffledDeck(ctx.random);
    const state = {
      hands: [sortHand(deck.slice(0, 10)), sortHand(deck.slice(10, 19))],
      stock: deck.slice(19),
      discard_top: null,
      discard_from: null,
      eaten: [[], []],
      discards_made: [0, 0],
      round: 1,
      phase: "discard",
      shown: [[], []],
      last_discard: null,
      winner: null,
      win_reason: null,
      junk: null,
      mom: null,
      to_move: 0
    };
    return { state: state, turn: [ctx.players[0].id] };
  },

  applyMove(state, playerId, move, ctx) {
    if (!move || typeof move !== "object" || Array.isArray(move)) {
      throw new InvalidMove("send a move");
    }
    const hasCard = typeof move.card === "string";
    const hasAction = typeof move.action === "string";
    if (hasCard === hasAction) {
      throw new InvalidMove("send a move");
    }
    // The move must have exactly the keys of one of the four shapes
    // (the move schema forbids additional properties).
    const keys = Object.keys(move).sort().join(",");
    const shapeOk = hasCard ? keys === "card"
      : move.action === "draw" ? keys === "action"
      : move.action === "eat" ? keys === "action,cards"
      : move.action === "show" ? keys === "action,phoms"
      : false;
    if (!shapeOk) {
      throw new InvalidMove("send a move");
    }
    if (state.phase === "over") {
      throw new InvalidMove("the game is over");
    }
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    if (seat < 0 || seat !== state.to_move) {
      throw new InvalidMove("it is not your turn");
    }

    if (hasCard) {
      // Discarding one card ends the turn.
      if (state.phase === "take") throw new InvalidMove("you must take a card first");
      if (state.phase === "show") throw new InvalidMove("you must show your phoms first");
      const hand = state.hands[seat];
      if (hand.indexOf(move.card) < 0) {
        throw new InvalidMove("that card is not in your hand");
      }
      if (!canDiscard(state, seat, move.card)) throw new InvalidMove(KEEP_EATEN);
      const next = copyState(state);
      next.hands[seat] = removeCards(next.hands[seat], [move.card]);
      next.discard_top = move.card;
      next.discard_from = seat;
      next.last_discard = { player: seat, card: move.card };
      next.discards_made[seat] += 1;
      // Ù after discarding: with shown phoms on the table, ù means no
      // junk is left in hand; before the last round (nothing shown),
      // the whole remaining hand must arrange into phoms.
      const uAfterDiscard = next.shown[seat].length > 0
        ? next.hands[seat].length === 0
        : canArrangeAll(next.hands[seat], next.eaten[seat]);
      if (uAfterDiscard) {
        return endMatch(next, ctx, seat, "u");
      }
      if (next.discards_made[0] === ROUNDS && next.discards_made[1] === ROUNDS) {
        const pre = endMatch(next, ctx, 0, "showdown");
        pre.state.winner = showdownWinner(pre.state);
        pre.payouts = settle(pre.state, ctx);
        return pre;
      }
      const other = 1 - seat;
      next.to_move = other;
      next.phase = "take";
      next.round = next.discards_made[other] + 1;
      return { state: next, turn: [ctx.players[other].id] };
    }

    if (move.action === "draw") {
      if (state.phase !== "take") throw new InvalidMove("you cannot take a card now");
      const next = copyState(state);
      const card = next.stock[next.stock.length - 1];
      next.stock = next.stock.slice(0, next.stock.length - 1);
      next.hands[seat] = sortHand(next.hands[seat].concat([card]));
      next.discard_top = null;
      next.discard_from = null;
      return afterTake(next, ctx, seat);
    }

    if (move.action === "eat") {
      if (state.phase !== "take") throw new InvalidMove("you cannot take a card now");
      if (state.discard_top === null) throw new InvalidMove("there is no discard to eat");
      if (!Array.isArray(move.cards) || move.cards.some(function (c) { return typeof c !== "string"; })) {
        throw new InvalidMove("send a move");
      }
      const hand = state.hands[seat];
      if (!holdsAll(hand, move.cards)) {
        throw new InvalidMove("those cards are not in your hand");
      }
      const group = move.cards.concat([state.discard_top]);
      if (!isPhom(group)) {
        throw new InvalidMove("those cards do not make a phom with the discard");
      }
      if (eatenCount(move.cards, state.eaten[seat]) > 0) {
        throw new InvalidMove("a phom may contain only one eaten card");
      }
      if (!canKeepEarlierPhoms(state, seat, move.cards)) throw new InvalidMove(KEEP_EATEN);
      const next = copyState(state);
      const top = next.discard_top;
      next.hands[seat] = sortHand(next.hands[seat].concat([top]));
      next.eaten[seat] = next.eaten[seat].concat([top]);
      next.discard_top = null;
      next.discard_from = null;
      return afterTake(next, ctx, seat);
    }

    if (move.action === "show") {
      if (state.phase === "take") throw new InvalidMove("you must take a card first");
      if (state.phase !== "show") throw new InvalidMove("you cannot show phoms now");
      if (!Array.isArray(move.phoms) ||
          move.phoms.some(function (g) { return !Array.isArray(g) || g.some(function (c) { return typeof c !== "string"; }); })) {
        throw new InvalidMove("send a move");
      }
      const hand = state.hands[seat];
      const flat = move.phoms.reduce(function (a, g) { return a.concat(g); }, []);
      if (!holdsAll(hand, flat)) {
        throw new InvalidMove("those cards are not in your hand");
      }
      for (const g of move.phoms) {
        if (!isPhom(g)) throw new InvalidMove("that is not a phom");
        if (eatenCount(g, state.eaten[seat]) > 1) {
          throw new InvalidMove("a phom may contain only one eaten card");
        }
      }
      if (!state.eaten[seat].every(card => flat.includes(card))) throw new InvalidMove(KEEP_EATEN);
      const rest = removeCards(hand, flat);
      // All phoms must be shown: the leftover hand may hold no phom.
      if (phomSubsets(rest, state.eaten[seat]).length > 0) {
        throw new InvalidMove("you must show all of your phoms");
      }
      const next = copyState(state);
      next.shown[seat] = move.phoms.map(function (g) { return sortHand(g); });
      next.hands[seat] = sortHand(rest);
      if (rest.length === 0) {
        return endMatch(next, ctx, seat, "u");
      }
      next.phase = "discard";
      next.to_move = seat;
      return { state: next, turn: [ctx.players[seat].id] };
    }

    throw new InvalidMove("that action is not allowed");
  },

  computerMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    const hand = state.hands[seat];
    if (state.phase === "take") {
      return eatOptions(state, seat)[0] ?? { action: "draw" };
    }
    if (state.phase === "show") {
      return { action: "show", phoms: arrange(hand, state.eaten[seat]).groups };
    }
    if (state.shown[seat].length > 0) {
      return { card: hand.reduce((highest, card) => pointsOf(card) > pointsOf(highest) ? card : highest) };
    }
    // Discard: shed the highest-point junk card; if the whole hand is
    // phoms (only possible before an ù check elsewhere), break the
    // largest phom's highest card.
    const a = arrange(hand, state.eaten[seat]);
    if (a.junkCards.length > 0) {
      const sorted = a.junkCards.slice().sort(function (x, y) { return pointsOf(y) - pointsOf(x); });
      return { card: sorted[0] };
    }
    let biggest = a.groups[0];
    for (const g of a.groups) if (g.length > biggest.length) biggest = g;
    const sorted = biggest.slice().sort(function (x, y) { return pointsOf(y) - pointsOf(x); });
    return { card: sorted[0] };
  },

  randomMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    const hand = state.hands[seat];
    if (state.phase === "take") {
      if (state.discard_top !== null && ctx.random() < 0.5) {
        const options = eatOptions(state, seat);
        if (options.length > 0) return options[Math.floor(ctx.random() * options.length)];
      }
      return { action: "draw" };
    }
    if (state.phase === "show") {
      return { action: "show", phoms: arrange(hand, state.eaten[seat]).groups };
    }
    const options = hand.filter(card => canDiscard(state, seat, card));
    return { card: options[Math.floor(ctx.random() * options.length)] };
  },

  viewFor(state, playerId, ctx) {
    const seat = playerId === null ? -1 : ctx.players.findIndex(function (p) { return p.id === playerId; });
    const s = copyState(state);
    return {
      hand: seat >= 0 ? s.hands[seat] : [],
      hand_counts: [state.hands[0].length, state.hands[1].length],
      stock_count: state.stock.length,
      discard_top: s.discard_top,
      discard_from: s.discard_from,
      eaten: s.eaten,
      discards_made: s.discards_made,
      round: s.round,
      phase: s.phase,
      shown: s.shown,
      last_discard: s.last_discard,
      winner: s.winner,
      win_reason: s.win_reason,
      junk: s.junk,
      mom: s.mom,
      to_move: s.to_move,
      dealer: 0
    };
  }
};

{
  function choicesForTurn(state,seat) {
    const hand=state.hands[seat], eaten=state.eaten[seat];
    if(state.phase==="take") {
      return [{action:"draw"}, ...eatOptions(state, seat)];
    }
    if(state.phase==="show") {
      const options=[{action:"show",phoms:arrange(hand,eaten).groups}];
      const seen=new Set(options.map(o=>JSON.stringify(o.phoms)));
      const candidates=phomSubsets(hand,eaten);
      function include(start,taken,groups) {
        if(candidates.every(c=>c.mask&taken)) {
          if (!eaten.every(card => groups.some(group => group.includes(card)))) return;
          const key=JSON.stringify(groups);
          if(!seen.has(key)){seen.add(key);options.push({action:"show",phoms:groups});}
          return;
        }
        for(let i=start;i<candidates.length;i++) {
          const choice=candidates[i];
          if(!(choice.mask&taken)) include(i+1,taken|choice.mask,[...groups,choice.cards]);
        }
      }
      include(0,0,[]);
      return options;
    }
    return hand.filter(card => canDiscard(state, seat, card)).map(card=>({card}));
  }
  const viewFor=game.viewFor;
  game.viewFor=function(state,id,ctx) {
    const v=viewFor.call(this,state,id,ctx);
    const seat=ctx.players.findIndex(p=>p.id===id);
    return {...v,board_options:seat>=0 && (state.phase!=="over" && state.to_move===seat) ? choicesForTurn(state,seat) : []};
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
