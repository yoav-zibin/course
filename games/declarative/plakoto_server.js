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
function roll(R, sides) { return 1 + Math.floor(R() * (sides || 6)); }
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
        status: spec.status && !state.over ? spec.status(state) : null,
        last: state.last === undefined ? null : state.last,
        panels: spec.panels(state, me),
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

function topSeats(scores, low) { const target = (low ? Math.min : Math.max).apply(null, scores); return range(scores.length).filter((i) => scores[i] === target); }

// Plakoto uses opposite directions on the shared board.
// Each player thinks in relative points 0..23; abs() maps them onto the shared board.
function plakotoSpec() {
  const abs = (s, r) => s === 0 ? r : 23 - r;
  const rel = (s, a) => s === 0 ? a : 23 - a;
  const mine = (S, s) => range(24).filter((r) => { const p = S.pt[abs(s, r)]; return p.o === s && p.n > 0; });
  const pinned = (S, s) => range(24).filter((r) => S.pt[abs(s, r)].pin === s);
  function open(S, s, a) {
    const p = S.pt[a];
    if (p.n === 0 || p.o === s) return true;
    return p.n === 1 && p.pin < 0;
  }
  function moves(S, s, die) {
    const own = mine(S, s), out = [];
    const farthest = Math.min(...own, ...pinned(S, s));
    for (const r of own) {
      const to = r + die;
      if (to >= 24) { if (farthest >= 18 && (to === 24 || r === farthest)) out.push({from: r, to: 24}); }
      else if (open(S, s, abs(s, to))) out.push({from: r, to});
    }
    return out;
  }
  function step(S, s, from, to) {
    const a = S.pt[abs(s, from)];
    a.n--;
    if (a.n === 0) { if (a.pin >= 0) { a.o = a.pin; a.n = 1; a.pin = -1; } else a.o = -1; }
    if (to === 24) S.off[s]++;
    else {
      const b = S.pt[abs(s, to)];
      if (b.n > 0 && b.o !== s) { b.pin = b.o; b.o = s; b.n = 1; } else { b.o = s; b.n++; }
    }
  }
  function ending(S, s) {
    if (S.off[s] === 15) return {reason: "bear_off", winners: [s]};
    const starts = [S.pt[abs(0, 0)], S.pt[abs(1, 0)]];
    if (starts[0].pin === 0 && starts[1].pin === 1) {
      return {reason: "both_mothers", winners: [0, 1]};
    }
    for (const seat of [0, 1]) {
      const other = 1 - seat;
      if (starts[other].pin === other && starts[seat].n === 0) {
        return {reason: "mother", winners: [seat]};
      }
    }
    return null;
  }
  function finish(S, result) {
    S.over = true; S.cur = null; S.winners = result.winners; S.reason = result.reason;
  }
  // Search only the current roll. A decisive move may leave dice unused.
  function options(S, s) {
    const memo = new Map();
    function candidates(position, dice) {
      const list = [];
      for (const die of new Set(dice)) {
        const rest = dice.slice();
        rest.splice(rest.indexOf(die), 1);
        for (const m of moves(position, s, die)) {
          const next = {pt: position.pt.map(p => ({...p})), off: position.off.slice()};
          step(next, s, m.from, m.to);
          const depth = !rest.length || ending(next, s) ? dice.length : 1 + reach(next, rest);
          list.push({...m, die, depth});
          if (dice !== S.dice && depth === dice.length) return list;
        }
      }
      return list;
    }
    function reach(position, dice) {
      const key = dice.join("") + ":" + position.pt.map(p => p.o + "," + p.n + "," + p.pin).join(";");
      if (!memo.has(key)) {
        memo.set(key, Math.max(0, ...candidates(position, dice).map(m => m.depth)));
      }
      return memo.get(key);
    }
    const list = candidates(S, S.dice);
    const most = Math.max(0, ...list.map(m => m.depth));
    const best = list.filter(m => m.depth === most);
    const high = Math.max(0, ...best.map(m => m.die));
    return most === 1 ? best.filter(m => m.die === high) : best;
  }
  function roll2(S, R) {
    const a = roll(R), b = roll(R);
    S.rolled = [a, b];
    S.dice = a === b ? [a, a, a, a] : [a, b];
  }
  function advance(S, R) {
    for (let guard = 0; guard < 200; guard++) {
      if (options(S, S.cur).length) return;
      if (S.dice.length && S.last) S.last.blocked = true;
      S.cur = 1 - S.cur;
      roll2(S, R);
    }
    finish(S, {reason: "blocked", winners: topSeats(S.off)});
  }
  return {
    setup({R}) {
      const S = {n: 2, pt: range(24).map(() => ({o: -1, n: 0, pin: -1})), off: [0, 0], played: 0, cur: 0, reason: null};
      for (let s = 0; s < 2; s++) S.pt[abs(s, 0)] = {o: s, n: 15, pin: -1};
      roll2(S, R);
      advance(S, R);
      return S;
    },
    legal(S, seat) {
      return options(S, seat).map((m) => ({move: {from: abs(seat, m.from), die: m.die}, from: ["pts", abs(seat, m.from)], at: ["pts", m.to === 24 ? 24 : abs(seat, m.to)], k: m.to === 24 ? "bear_off" : "move_die", p: {d: m.die}}));
    },
    apply(S, seat, move, R) {
      const from = rel(seat, move.from);
      const m = options(S, seat).find((x) => x.from === from && x.die === move.die);
      const to = m.to === 24 ? 24 : abs(seat, m.to);
      const origin = S.pt[move.from];
      const target = S.pt[to];
      S.last = {
        seat, from: move.from, to, die: move.die, blocked: false,
        released: origin.n === 1 && origin.pin >= 0,
        pinned: !!target && target.n === 1 && target.o === 1 - seat,
      };
      step(S, seat, m.from, m.to);
      S.dice.splice(S.dice.indexOf(m.die), 1);
      S.played++;
      const result = ending(S, seat);
      if (result) { finish(S, result); return; }
      if (S.played >= 700) { finish(S, {reason: "limit", winners: topSeats(S.off)}); return; }
      advance(S, R);
    },
    scores: (S) => S.off,
    panels(S) {
      return [
        {id: "roll", kind: "dice", items: (S.rolled || []).map(d => ({d})), remaining: S.dice},
        {id: "pts", kind: "points", items: S.pt, reason: S.reason || null},
      ];
    },
    ai(S, seat, legal) {
      let best = 0, score = -1e9;
      legal.forEach((l, i) => {
        const from = rel(seat, l.move.from), to = from + l.move.die;
        let v = to >= 24 ? 100 : l.move.die + (23 - from) * 0.1;
        if (to < 24) {
          const b = S.pt[abs(seat, to)];
          if (b.n === 1 && b.o !== seat) v += 30;
          if (b.o === seat && b.n === 1) v += 8;
          if (b.n === 0) v -= 6;
        }
        if (v > score) { score = v; best = i; }
      });
      return best;
    },
  };
}

const game = defineGame(plakotoSpec());
