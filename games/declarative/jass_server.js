"use strict";
const VARIANT = "jass";
const DECK = [[0, 6], [0, 7], [0, 8], [0, 9], [0, 10], [0, 11], [0, 12], [0, 13], [0, 14], [1, 6], [1, 7], [1, 8], [1, 9], [1, 10], [1, 11], [1, 12], [1, 13], [1, 14], [2, 6], [2, 7], [2, 8], [2, 9], [2, 10], [2, 11], [2, 12], [2, 13], [2, 14], [3, 6], [3, 7], [3, 8], [3, 9], [3, 10], [3, 11], [3, 12], [3, 13], [3, 14]];
const NP = 4, HANDN = 9, PHASE0 = "pick";

function activeHumans(ctx) { return ctx.players.filter((p) => p.kind === "human" && p.active !== false); }
function settle(winnerId, ctx) {
  const hs = activeHumans(ctx);
  const pot = ctx.pot;
  const out = {};
  if (hs.length === 0) return out;
  if (winnerId && hs.some((p) => p.id === winnerId)) {
    for (const p of hs) out[p.id] = p.id === winnerId ? pot : 0;
    return out;
  }
  const base = Math.floor(pot / hs.length);
  let rem = pot - base * hs.length;
  for (const p of hs) { out[p.id] = base + (rem > 0 ? 1 : 0); if (rem > 0) rem--; }
  return out;
}
function teamSettle(winnerSeats, ctx) {
  const hs = activeHumans(ctx);
  const pot = ctx.pot;
  const out = {};
  if (!winnerSeats) return settle(null, ctx);
  const winners = hs.filter((p) => winnerSeats.includes(ctx.players.indexOf(p)));
  if (winners.length === 0) return settle(null, ctx);
  const base = Math.floor(pot / winners.length);
  let rem = pot - base * winners.length;
  for (const p of hs) {
    if (winnerSeats.includes(ctx.players.indexOf(p))) {
      out[p.id] = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
    } else out[p.id] = 0;
  }
  return out;
}
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) { h = ((h * 31) + s.charCodeAt(i)) >>> 0; } return h; }
function shuffled(n, random) {
  const ids = Array.from({length: n}, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

function effSuit(card, trump) {
  const s = DECK[card][0], r = DECK[card][1];
  if (VARIANT === "schafkopf") return (r === 11 || r === 12 || s === 2) ? "T" : s;
  if (VARIANT === "doppelkopf") return (r === 11 || r === 12 || s === 3) ? "T" : s;
  if (VARIANT === "tarocchi") {
    if (s === 5) return "X";
    if (s === 4) return "T";
    return s;
  }
  return s === trump ? "T" : s;
}
function powerOf(card, trump) {
  const s = DECK[card][0], r = DECK[card][1];
  if (VARIANT === "tarneeb") return r;
  if (VARIANT === "schafkopf") {
    if (r === 12) return 100 + (3 - s);
    if (r === 11) return 90 + (3 - s);
    if (s === 2) return { 14: 80, 10: 79, 13: 78, 9: 77, 8: 76, 7: 75 }[r];
    return { 14: 60, 10: 59, 13: 58, 9: 57, 8: 56, 7: 55 }[r];
  }
  if (VARIANT === "doppelkopf") {
    if (s === 2 && r === 10) return 120;
    if (r === 12) return 110 + (3 - s);
    if (r === 11) return 100 + (3 - s);
    if (s === 3) return { 14: 90, 10: 89, 13: 88, 9: 87 }[r];
    return { 14: 60, 10: 59, 13: 58, 9: 57 }[r];
  }
  if (VARIANT === "jass") {
    if (s === trump) return r === 11 ? 102 : r === 9 ? 101 : 80 + r;
    return r;
  }
  if (VARIANT === "klaberjass") {
    if (s === trump) return { 11: 100, 9: 99, 14: 80, 10: 79, 13: 78, 12: 77, 8: 76, 7: 75 }[r];
    return { 14: 60, 10: 59, 13: 58, 12: 57, 11: 56, 9: 55, 8: 54, 7: 53 }[r];
  }
  if (VARIANT === "tarocchi") {
    if (s === 4) return 100 + r;
    if (s === 5) return -1;
    return r;
  }
  return r;
}
function pointsOf(card, trump) {
  const s = DECK[card][0], r = DECK[card][1];
  if (VARIANT === "schafkopf" || VARIANT === "doppelkopf") return { 14: 11, 10: 10, 13: 4, 12: 3, 11: 2 }[r] || 0;
  if (VARIANT === "jass" || VARIANT === "klaberjass") {
    if (s === trump) return { 11: 20, 9: 14, 14: 11, 10: 10, 13: 4, 12: 3 }[r] || 0;
    return { 14: 11, 10: 10, 13: 4, 12: 3, 11: 2 }[r] || 0;
  }
  if (VARIANT === "tarocchi") {
    if (s === 5) return 10;
    if (s === 4) return (r === 1 || r === 21) ? 10 : 1;
    return { 14: 10, 13: 8, 12: 6, 11: 4 }[r] || 1;
  }
  return 0;
}
function trickWinner(state) {
  const trump = state.trump;
  let led = null;
  for (const t of state.trick) {
    const e = effSuit(t.c, trump);
    if (e !== "X") { led = e; break; }
  }
  let winSeat = state.trick[0].p, winEff = null, winPow = -Infinity;
  for (const t of state.trick) {
    const e = effSuit(t.c, trump);
    if (e === "X") continue;
    const eff = e === "T" ? "T" : (led === "T" ? "T" : led);
    const isCandidate = e === "T" || e === led;
    if (!isCandidate) continue;
    const p = powerOf(t.c, trump);
    if (p > winPow) { winPow = p; winSeat = t.p; winEff = eff; }
  }
  return winSeat;
}
function currentWinning(state) {
  if (state.trick.length === 0) return null;
  return trickWinner({ ...state });
}
function legalMoves(state) {
  if (state.over) return [];
  const seat = state.seat;
  if (state.phase === "auction") {
    const out = [];
    const othersOut = [0, 1, 2, 3].every((s) => s === seat || (state.mask & (1 << s)));
    if (state.bid > 0 || !othersOut) out.push({ bid: 0 });
    for (let b = Math.max(7, state.bid + 1); b <= 13; b++) out.push({ bid: b });
    return out;
  }
  if (state.phase === "pick") return [0, 1, 2, 3].map((s) => ({ trump: s }));
  if (state.phase === "klaber") {
    const upSuit = DECK[state.upcard][0];
    if (state.passes === 0 || state.passes === 1) return [{ accept: true }, { accept: false }];
    if (state.passes === 2) {
      const out = [0, 1, 2, 3].filter((s) => s !== upSuit).map((s) => ({ trump: s }));
      out.push({ accept: false });
      return out;
    }
    return [0, 1, 2, 3].filter((s) => s !== upSuit).map((s) => ({ trump: s }));
  }
  const hand = state.hands[seat];
  if (state.trick.length === 0) return hand.map((c) => ({ card: c }));
  const trump = state.trump;
  const led = (() => {
    for (const t of state.trick) { const e = effSuit(t.c, trump); if (e !== "X") return e; }
    return "X";
  })();
  const follow = hand.filter((c) => effSuit(c, trump) === led);
  if (VARIANT === "jass") {
    if (led === "T") {
      const onlyTrumpJack = follow.length === 1 && DECK[follow[0]][1] === 11;
      return (follow.length && !onlyTrumpJack ? follow : hand).map((card) => ({ card }));
    }
    const winningTrump = Math.max(0, ...state.trick
      .filter(({c}) => DECK[c][0] === trump).map(({c}) => powerOf(c, trump)));
    const onlyTrumps = hand.every((c) => DECK[c][0] === trump);
    return hand.filter((c) => {
      const suit = DECK[c][0];
      if (suit === trump) return onlyTrumps || powerOf(c, trump) > winningTrump;
      return suit === led || follow.length === 0;
    }).map((card) => ({ card }));
  }
  const fool = hand.filter((c) => effSuit(c, trump) === "X");
  if (VARIANT === "klaberjass") {
    const winSeat = currentWinning(state);
    const winCard = state.trick.find((t) => t.p === winSeat).c;
    if (led === "T") {
      const beaters = follow.filter((c) => powerOf(c, trump) > powerOf(winCard, trump));
      if (beaters.length) return beaters.concat(fool).map((c) => ({ card: c }));
      if (follow.length) return follow.concat(fool).map((c) => ({ card: c }));
    }
    if (follow.length) return follow.concat(fool).map((c) => ({ card: c }));
    const trumps = hand.filter((c) => effSuit(c, trump) === "T");
    if (trumps.length) return trumps.concat(fool).map((c) => ({ card: c }));
    return hand.map((c) => ({ card: c }));
  }
  if (follow.length) return follow.concat(fool).map((c) => ({ card: c }));
  return hand.map((c) => ({ card: c }));
}
function teamOf(seat) { return seat % 2; }
function finishHand(state, ctx) {
  const V = VARIANT;
  state.over = true;
  state.phase = "over";
  let winnerSeats = null;
  if (V === "tarneeb") {
    const bt = teamOf(state.bidder);
    const tricks = [state.tricks[0] + state.tricks[2], state.tricks[1] + state.tricks[3]];
    const made = tricks[bt] >= state.bid;
    const wt = made ? bt : 1 - bt;
    winnerSeats = [wt, wt + 2];
  } else if (V === "schafkopf") {
    const pts = [state.scores[0] + state.scores[2], state.scores[1] + state.scores[3]];
    if (pts[0] !== pts[1]) { const wt = pts[0] > pts[1] ? 0 : 1; winnerSeats = [wt, wt + 2]; }
  } else if (V === "doppelkopf") {
    const rePts = state.re.reduce((a, s) => a + state.scores[s], 0);
    const koPts = state.scores.reduce((a, x) => a + x, 0) - rePts;
    if (rePts > koPts) winnerSeats = state.re.slice();
    else winnerSeats = [0, 1, 2, 3].filter((s) => !state.re.includes(s));
  } else if (V === "jass") {
    const pts = [state.scores[0] + state.scores[2], state.scores[1] + state.scores[3]];
    const wt = pts[0] > pts[1] ? 0 : 1;
    winnerSeats = [wt, wt + 2];
  } else if (V === "klaberjass") {
    const maker = state.maker;
    if (state.scores[maker] > state.scores[1 - maker]) winnerSeats = [maker];
    else winnerSeats = [1 - maker];
  } else if (V === "tarocchi") {
    const pts = [state.scores[0] + state.scores[2], state.scores[1] + state.scores[3]];
    if (pts[0] !== pts[1]) { const wt = pts[0] > pts[1] ? 0 : 1; winnerSeats = [wt, wt + 2]; }
  }
  if (winnerSeats) state.winner = winnerSeats[0];
  else state.draw = true;
  const outcome = winnerSeats?.length
    ? {kind: "win", winner_ids: winnerSeats.map(seat => ctx.players[seat].id)}
    : {kind: "draw"};
  return { state, turn: null, payouts: teamSettle(winnerSeats, ctx), outcome };
}

const game = {
  newMatch(ctx) {
    const n = DECK.length;
    const order = shuffled(n, () => ctx.random());
    const hands = [];
    for (let s = 0; s < NP; s++) hands.push([]);
    let cursor = 0;
    let upcard = -1, stock = 0, re = [];
    if (VARIANT === "klaberjass") {
      upcard = order[cursor++];
      for (let k = 0; k < HANDN; k++) for (let s = 0; s < NP; s++) hands[s].push(order[cursor++]);
    } else {
      for (let k = 0; k < HANDN; k++) for (let s = 0; s < NP; s++) hands[s].push(order[cursor++]);
    }
    for (const h of hands) h.sort((a, b) => a - b);
    if (VARIANT === "tarocchi") {
      while (cursor < n) { stock += pointsOf(order[cursor], -1); cursor++; }
    }
    if (VARIANT === "doppelkopf") {
      const qSeats = [];
      hands.forEach((h, s) => { for (const c of h) if (DECK[c][0] === 0 && DECK[c][1] === 12) qSeats.push(s); });
      re = [...new Set(qSeats)];
    }
    const firstSeat = VARIANT === "klaberjass" ? 0 : 1 % NP;
    const state = {
      hands, trick: [], leader: firstSeat, seat: firstSeat,
      phase: PHASE0, trump: -1, bid: 0, bidder: -1, passes: 0, mask: 0,
      maker: -1, scores: new Array(NP).fill(0), tricks: new Array(NP).fill(0),
      stock, re, upcard, winner: null, over: false, draw: false, plies: 0,
    };
    if (PHASE0 === "none") { state.phase = "play"; }
    return { state, turn: [ctx.players[firstSeat].id] };
  },
  applyMove(state, playerId, move, ctx) {
    if (state.over) throw new InvalidMove("the game is over");
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    if (seat !== state.seat) throw new InvalidMove("it is not your turn");
    if (!move || typeof move !== "object") throw new InvalidMove("that move is not allowed");
    const legal = legalMoves(state);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (!legal.some((m) => same(m, move))) throw new InvalidMove("that move is not allowed");
    const st = JSON.parse(JSON.stringify(state));
    st.plies = state.plies + 1;
    if (st.phase === "auction") {
      if (move.bid > 0) { st.bid = move.bid; st.bidder = seat; }
      else st.mask = st.mask | (1 << seat);
      const othersOut = [0, 1, 2, 3].every((s) => s === st.bidder || (st.mask & (1 << s)));
      if (st.bid > 0 && othersOut) {
        st.phase = "pick"; st.seat = st.bidder;
        return { state: st, turn: [ctx.players[st.seat].id] };
      }
      let ns = (seat + 1) % NP;
      let guard = 0;
      while (st.mask & (1 << ns)) { ns = (ns + 1) % NP; guard++; if (guard > 8) break; }
      st.seat = ns;
      return { state: st, turn: [ctx.players[ns].id] };
    }
    if (st.phase === "pick") {
      st.trump = move.trump; st.maker = seat; st.phase = "play";
      st.leader = seat; st.seat = seat;
      return { state: st, turn: [ctx.players[seat].id] };
    }
    if (st.phase === "klaber") {
      const upSuit = DECK[st.upcard][0];
      if (st.passes === 0 || st.passes === 1) {
        if (move.accept) {
          st.trump = upSuit; st.maker = seat; st.phase = "play"; st.leader = 0; st.seat = 0;
        } else { st.passes++; st.seat = 1 - seat; }
        return { state: st, turn: [ctx.players[st.seat].id] };
      }
      if (st.passes === 2) {
        if (typeof move.trump === "number") {
          st.trump = move.trump; st.maker = seat; st.phase = "play"; st.leader = 0; st.seat = 0;
        } else { st.passes++; st.seat = 1 - seat; }
        return { state: st, turn: [ctx.players[st.seat].id] };
      }
      st.trump = move.trump; st.maker = seat; st.phase = "play"; st.leader = 0; st.seat = 0;
      return { state: st, turn: [ctx.players[0].id] };
    }
    // play phase
    const card = move.card;
    st.hands[seat] = st.hands[seat].filter((c) => c !== card);
    st.trick.push({ p: seat, c: card });
    if (st.trick.length < NP) {
      st.seat = (seat + 1) % NP;
      return { state: st, turn: [ctx.players[st.seat].id] };
    }
    const w = trickWinner(st);
    let pts = 0;
    for (const t of st.trick) pts += pointsOf(t.c, st.trump);
    if (VARIANT === "jass" && st.hands.every((h) => h.length === 0)) pts += 5;
    if (VARIANT === "klaberjass" && st.hands.every((h) => h.length === 0)) pts += 10;
    st.scores[w] += pts;
    if (st.stock > 0) { st.scores[w] += st.stock; st.stock = 0; }
    st.tricks[w]++;
    st.last_trick = { cards: st.trick, winner: w, points: pts };
    st.trick = [];
    st.leader = w; st.seat = w;
    if (st.hands.every((h) => h.length === 0)) return finishHand(st, ctx);
    return { state: st, turn: [ctx.players[w].id] };
  },
  computerMove(state, playerId, ctx) {
    const legal = legalMoves(state);
    const seat = state.seat;
    let best = legal[0], bestScore = -Infinity;
    for (const m of legal) {
      let score = hashStr(JSON.stringify(m) + "|" + playerId) % 5;
      if (typeof m.bid === "number") score += m.bid > 0 ? 2 : 3;
      if (typeof m.trump === "number") {
        score += state.hands[seat].filter((c) => DECK[c][0] === m.trump).length * 3;
      }
      if (m.accept) score += 4;
      if (typeof m.card === "number") {
        score += 50 - Math.abs(powerOf(m.card, state.trump));
        if (state.trick.length) {
          const probe = JSON.parse(JSON.stringify(state));
          probe.trick.push({ p: seat, c: m.card });
          if (trickWinner(probe) === seat) score += 30 + pointsOf(m.card, state.trump);
        }
      }
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  },
  randomMove(state, playerId, ctx) {
    const legal = legalMoves(state);
    return legal[Math.floor(ctx.random() * legal.length)];
  },
  viewFor(state, playerId, ctx) {
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    return {
      your_hand: seat >= 0 ? state.hands[seat] : [],
      counts: state.hands.map((h) => h.length),
      trick: state.trick,
      last_trick: state.last_trick ?? null,
      leader: state.leader,
      seat: state.seat,
      phase: state.phase,
      trump: state.trump,
      bid: state.bid,
      bidder: state.bidder,
      maker: state.maker,
      upcard: state.upcard,
      re: state.re,
      scores: state.scores,
      tricks: state.tricks,
      your_seat: seat,
      winner: state.winner,
      winner_name: state.winner === null ? null : ctx.players[state.winner].display_name,
      over: state.over,
      draw: state.draw,
      plies_left: 400 - state.plies,
      options: seat === state.seat ? legalMoves(state) : [],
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
