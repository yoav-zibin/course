"use strict";
// ---- BuildPlay shared kit (prepended to every kit-based game's server code) ----
// A game supplies a spec; defineGame(spec) builds the platform's global `game` object.
//   spec.setup({n, R})            -> initial state object (plain JSON)
//   spec.legal(S, seat)           -> [{move, k?, p?, t?, at?:[panelId, index]}]  (never empty while the seat is to move)
//   spec.apply(S, seat, move, R)  -> mutates S: sets S.cur (next seat or null) and optionally S.over / S.winners / S.last
//   spec.panels(S, viewerSeat)    -> [{id, kind, title?, cols?, items:[{t?, k?, p?, c?, h?}]}]  (viewer-specific: hide secrets here)
//   spec.winners(S)               -> [seats]   (optional; defaults to S.winners)
//   spec.status(S)                -> {k, p}    (optional)
//   spec.ai(S, seat, legal, R)    -> index into legal (optional; default random)
const MSG_OVER = "the game is over";
const MSG_TURN = "it is not your turn";
const MSG_MOVE = "that move is not allowed";
function illegal(message) { throw new InvalidMove(message); }
function clone(x) { return JSON.parse(JSON.stringify(x)); }
function range(n) { const out = []; for (let i = 0; i < n; i++) out.push(i); return out; }
function pick(list, R) { return list[Math.floor(R() * list.length)]; }
function shuffle(list, R) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function sum(list) { let s = 0; for (const x of list) s += x; return s; }
function roll(R, sides) { return 1 + Math.floor(R() * (sides || 6)); }
function maxSeats(scores) {
  const best = Math.max.apply(null, scores);
  const out = [];
  scores.forEach((s, i) => { if (s === best) out.push(i); });
  return out;
}
function minSeats(scores) {
  const best = Math.min.apply(null, scores);
  const out = [];
  scores.forEach((s, i) => { if (s === best) out.push(i); });
  return out;
}
function deck52(R) {
  const cards = [];
  for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) cards.push({ r, s });
  return shuffle(cards, R);
}
const SUITS = ["♠", "♥", "♦", "♣"];
const RANKS = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
function cardText(c) { return RANKS[c.r] + SUITS[c.s]; }
function cardColor(c) { return c.s === 1 || c.s === 2 ? 1 : 0; }

// The pot goes to the human winner(s), split evenly (remainder to the earliest seat). If only
// computers won, it is split among all the humans so a human playing only computers is repaid.
function endPayouts(winners, ctx) {
  const humans = ctx.players.filter((p) => p.kind === "human" && p.active !== false);
  const winning = humans.filter((p) => winners.indexOf(ctx.players.indexOf(p)) >= 0);
  const takers = winning.length > 0 ? winning : humans;
  const payouts = {};
  for (const h of humans) payouts[h.id] = 0;
  if (takers.length === 0) return payouts;
  const share = Math.floor(ctx.pot / takers.length);
  let rest = ctx.pot - share * takers.length;
  for (const t of takers) { payouts[t.id] = share + (rest > 0 ? 1 : 0); if (rest > 0) rest--; }
  return payouts;
}

function defineGame(spec) {
  function finish(S, ctx) {
    S.over = true;
    S.cur = null;
    S.winners = spec.winners ? spec.winners(S) : (S.winners || []);
    const outcome = S.winners.length === 1
      ? {kind: "win", winner_ids: [ctx.players[S.winners[0]].id]}
      : {kind: "draw"};
    return {state: S, turn: null, payouts: endPayouts(S.winners, ctx), outcome};
  }
  function settle(S, ctx) {
    if (S.over || S.cur === null) return finish(S, ctx);
    let tries = 0;
    while (spec.legal(S, S.cur).length === 0) {
      if (++tries > S.n) return finish(S, ctx);
      if (spec.stuck) spec.stuck(S, S.cur); else S.cur = (S.cur + 1) % S.n;
      if (S.over || S.cur === null) return finish(S, ctx);
    }
    return { state: S, turn: [ctx.players[S.cur].id] };
  }
  const game = {
    newMatch(ctx) {
      const R = () => ctx.random();
      const S = spec.setup({ n: ctx.players.length, R });
      S.n = ctx.players.length;
      if (S.cur === undefined) S.cur = 0;
      S.over = false;
      S.winners = [];
      if (S.last === undefined) S.last = null;
      const r = settle(S, ctx);
      return { state: r.state, turn: r.turn };
    },
    applyMove(state, playerId, move, ctx) {
      const seat = ctx.players.findIndex((p) => p.id === playerId);
      if (state.over) illegal(MSG_OVER);
      if (seat < 0 || seat !== state.cur) illegal(MSG_TURN);
      const canon = (x) => x && typeof x === "object" && !Array.isArray(x) ? JSON.stringify(Object.keys(x).sort().map((k) => [k, x[k]])) : JSON.stringify(x);
      const key = canon(move);
      const found = spec.legal(state, seat).find((l) => canon(l.move) === key);
      if (!found) illegal(MSG_MOVE);
      const S = clone(state);
      spec.apply(S, seat, found.move, () => ctx.random());
      return settle(S, ctx);
    },
    viewFor(state, playerId, ctx) {
      const seat = ctx.players.findIndex((p) => p.id === playerId);
      const me = playerId === null || seat < 0 ? null : seat;
      const mine = !state.over && me !== null && me === state.cur;
      return {
        n: state.n,
        cur: state.cur,
        over: state.over,
        winners: state.winners,
        scores: spec.scores ? spec.scores(state) : null,
        last: state.last === undefined ? null : state.last,
        ...spec.presentation(state, me),
        legal: mine ? spec.legal(state, me).map((l) => {
          const o = { move: l.move };
          if (l.k) o.k = l.k;
          if (l.p) o.p = l.p;
          if (l.t !== undefined) o.t = l.t;
          if (l.at) o.at = l.at;
          if (l.from) o.from = l.from;
          return o;
        }) : [],
      };
    },
    computerMove(state, playerId, ctx) {
      const seat = ctx.players.findIndex((p) => p.id === playerId);
      const legal = spec.legal(state, seat);
      const R = () => ctx.random();
      if (spec.ai) { const i = spec.ai(state, seat, legal, R); if (i >= 0 && i < legal.length) return legal[i].move; }
      return pick(legal, R).move;
    },
    randomMove(state, playerId, ctx) {
      const seat = ctx.players.findIndex((p) => p.id === playerId);
      return pick(spec.legal(state, seat), () => ctx.random()).move;
    },
  };
  return game;
}
// ---- end of kit ----

// Card helpers. A card is a code such as "H12" (suit letter + rank, ace = 14) or "n7" for numbered decks.
function dk(ranks, copies) { const out = []; for (let c = 0; c < (copies || 1); c++) for (const s of "SHDC") for (const r of ranks) out.push(s + r); return out; }
function rk(c) { return Number(c.slice(1)); }
function st(c) { return c[0]; }
function sortHand(h) { const o = {S: 0, H: 1, C: 2, D: 3}; return h.sort((a, b) => (o[st(a)] - o[st(b)]) || rk(a) - rk(b)); }
function cardsPanel(id, title, items) { return {id, kind: "cards", title: title ? {k: title} : undefined, items}; }
function faces(list) { return list.map((c) => ({c})); }
// Poker value of exactly cards.length cards (3, 4 or 5): [category, tiebreaks...].
// order lists category names from weakest to strongest for this game.
function pokerValue(cards, order) {
  const n = cards.length, counts = {};
  for (const c of cards) counts[rk(c)] = (counts[rk(c)] || 0) + 1;
  const groups = Object.keys(counts).map(Number).sort((a, b) => counts[b] - counts[a] || b - a);
  const flush = cards.every((c) => st(c) === st(cards[0]));
  let high = 0;
  if (groups.length === n) {
    if (groups[0] - groups[n - 1] === n - 1) high = groups[0];
    else if (groups[0] === 14 && groups[1] === n && groups[1] - groups[n - 1] === n - 2) high = n;
  }
  const top = counts[groups[0]], second = groups.length > 1 ? counts[groups[1]] : 0;
  let name = "high";
  if (high && flush) name = "sf";
  else if (top === 4) name = "quads";
  else if (top === 3 && second === 2) name = "full";
  else if (top === 3) name = "trips";
  else if (flush) name = "flush";
  else if (high) name = "straight";
  else if (top === 2 && second === 2) name = "twopair";
  else if (top === 2) name = "pair";
  return [order.indexOf(name)].concat(high ? [high] : groups);
}

const ANTE = 5;
const HANDS = 5;
const ORDER = ["high", "pair", "twopair", "trips", "straight", "flush", "full", "quads", "sf"];
const PAYS = {sf: 100, quads: 40, full: 10, flush: 6, straight: 4, trips: 3, twopair: 2};

function deal(S, R) {
  const deck = shuffle(dk(range(13).map(i => i + 2)), R);
  S.hole = range(S.n).map(() => sortHand(deck.splice(0, 2)));
  S.board = deck.splice(0, 3);
  S.bets = range(S.n).map(() => 0);
  S.folded = range(S.n).map(() => false);
  S.street = 0;
  S.cur = (S.hand - 1) % S.n;
  S.acted = 0;
}

function handResult(S, seat) {
  const wager = ANTE + S.bets[seat];
  if (S.folded[seat]) return {key: "folded", delta: -wager};
  const [category, rank] = pokerValue(S.hole[seat].concat(S.board), ORDER);
  const name = ORDER[category];
  if (PAYS[name]) return {key: name === "sf" && rank === 14 ? "royal" : name, delta: wager * PAYS[name]};
  if (name === "pair" && rank >= 11) return {key: "high_pair", delta: wager};
  if (name === "pair" && rank >= 6) return {key: "push_pair", delta: 0};
  return {key: "no_payout", delta: -wager};
}

function finishHand(S) {
  const results = range(S.n).map(seat => {
    const {key, delta} = handResult(S, seat);
    S.chips[seat] += delta;
    return {key, delta};
  });
  S.prev = {board: S.board.slice(0, S.street), hole: S.hole, results};
}

const game = defineGame({
  setup({n, R}) {
    const S = {n, chips: range(n).map(() => 200), hand: 1, prev: null, cur: 0};
    deal(S, R);
    return S;
  },
  legal() {
    return [
      {move: {fold: true}, k: "fold"},
      ...[1, 2, 3].map(bet => ({move: {bet}, k: "bet" + bet, p: {n: bet * ANTE}})),
    ];
  },
  apply(S, seat, move, R) {
    if (move.fold) S.folded[seat] = true;
    else S.bets[seat] += move.bet * ANTE;
    S.last = {seat, amount: move.fold ? 0 : move.bet * ANTE};
    S.acted++;
    let next = seat;
    while (S.acted < S.n) {
      next = (next + 1) % S.n;
      if (!S.folded[next]) break;
      S.acted++;
    }
    if (S.acted < S.n) {
      S.cur = next;
      return;
    }
    // A street only reveals a card when at least one player paid to see it.
    if (S.folded.some(folded => !folded)) {
      S.street++;
      if (S.street < S.board.length) {
        S.acted = 0;
        next = (S.hand - 1) % S.n;
        while (S.folded[next]) {
          next = (next + 1) % S.n;
          S.acted++;
        }
        S.cur = next;
        return;
      }
    }
    finishHand(S);
    if (S.hand === HANDS) {
      S.over = true;
      S.cur = null;
      S.winners = maxSeats(S.chips);
      return;
    }
    S.hand++;
    deal(S, R);
  },
  scores: S => S.chips,
  presentation(S, me) {
    const prev = S.prev;
    return {
      round: {hand: S.hand, total: HANDS, ante: ANTE, street: S.street, folded: S.folded,
        wager: me === null ? null : ANTE + S.bets[me]},
      panels: [
        cardsPanel("board", "community", S.board.map((card, i) => ({c: i < S.street ? card : "back"}))),
        ...(me === null ? [] : [cardsPanel("hand", "your_hand", faces(S.hole[me]))]),
      ],
      previous: prev ? {
        deltas: prev.results.map(result => result.delta),
        shown: prev.board,
        own: me === null ? null : {key: prev.results[me].key, cards: prev.hole[me]},
      } : null,
    };
  },
  ai(S, seat, legal) {
    const ranks = S.hole[seat].concat(S.board.slice(0, S.street)).map(rk);
    const pairs = ranks.filter((rank, i) => ranks.indexOf(rank) !== i);
    if (pairs.some(rank => rank >= 6)) return legal.length - 1;
    if (pairs.length || ranks.some(rank => rank >= 12)) return 1;
    return 0;
  },
});
