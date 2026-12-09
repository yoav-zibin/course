"use strict";
// Tonk - two-player rummy-style card game. One hand is one match.
// A card is {rank: 2..14 (11=J, 12=Q, 13=K, 14=A), suit: 0..3 (0 spades, 1 hearts, 2 diamonds, 3 clubs)}.
// Points: ace 1, ranks 2-10 face value, J/Q/K 10. In runs the ace is low (sequence value 1).
// The stock and the discard pile are arrays whose TOP is the END of the array.
// A turn is two phases: draw (stock top or discard top), then play (any number
// of spread/hit sub-moves, ended by a discard or a knock).

function pointsOf(card) { return card.rank === 14 ? 1 : Math.min(card.rank, 10); }
function seqOf(card) { return card.rank === 14 ? 1 : card.rank; }
function handPoints(hand) { return hand.reduce((sum, c) => sum + pointsOf(c), 0); }

// A spread is 3+ cards of one rank (a set), or 3+ cards of one suit in
// consecutive ranks (a run, ace low).
function isSpread(cards) {
  if (cards.length < 3) return false;
  if (cards.every((c) => c.rank === cards[0].rank)) return true;
  const suit = cards[0].suit;
  if (!cards.every((c) => c.suit === suit)) return false;
  const vals = cards.map(seqOf).sort((a, b) => a - b);
  for (let i = 1; i < vals.length; i++) if (vals[i] !== vals[0] + i) return false;
  return true;
}

// Could `card` extend the tabled spread? A set takes the fourth card of its
// rank; a run takes the same suit one rank above its top or below its bottom.
function fitsSpread(card, spread) {
  if (spread.every((c) => c.rank === spread[0].rank)) {
    return card.rank === spread[0].rank && !spread.some((c) => c.suit === card.suit);
  }
  if (card.suit !== spread[0].suit) return false;
  const vals = spread.map(seqOf);
  const v = seqOf(card);
  return v === Math.min(...vals) - 1 || v === Math.max(...vals) + 1;
}

// Deadwood: the points a hand cannot cover with disjoint spreads inside
// itself. Computed exactly by bitmask search (hands here hold at most a
// dozen cards, so this is always fast).
function maxCovered(hand) {
  const n = hand.length;
  const valid = [];
  for (let mask = 0; mask < (1 << n); mask++) {
    let pc = 0;
    for (let m = mask; m; m &= m - 1) pc++;
    if (pc < 3) continue;
    const cards = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) cards.push(hand[i]);
    if (isSpread(cards)) valid.push({ mask, pts: handPoints(cards) });
  }
  const memo = new Map();
  const solve = (mask) => {
    if (mask === 0) return 0;
    const seen = memo.get(mask);
    if (seen !== undefined) return seen;
    const lsb = mask & -mask;
    let best = solve(mask ^ lsb);
    for (const v of valid) {
      if ((v.mask & mask) === v.mask && (v.mask & lsb)) {
        const cand = v.pts + solve(mask ^ v.mask);
        if (cand > best) best = cand;
      }
    }
    memo.set(mask, best);
    return best;
  };
  return solve((1 << n) - 1);
}
function deadwood(hand) { return handPoints(hand) - maxCovered(hand); }

// The largest spread inside a hand (most cards, then most points), as hand
// indices, or null when the hand holds no spread.
function findSpread(hand) {
  const n = hand.length;
  let best = null, bestPts = -1;
  for (let mask = 0; mask < (1 << n); mask++) {
    let pc = 0;
    for (let m = mask; m; m &= m - 1) pc++;
    if (pc < 3 || (best && pc < best.length)) continue;
    const idx = [], cards = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) { idx.push(i); cards.push(hand[i]); }
    if (!isSpread(cards)) continue;
    const pts = handPoints(cards);
    if (!best || pc > best.length || pts > bestPts) { best = idx; bestPts = pts; }
  }
  return best;
}

// Every legal move for `seat` in a live position (single source of legality
// for the random generator; applyMove validates independently).
function legalMoves(state, seat) {
  const out = [];
  const hand = state.hands[seat];
  if (state.phase === "tonk") { out.push({ claim: true }); return out; }
  if (state.phase === "draw") {
    if (state.stock.length > 0) out.push({ draw: "stock" });
    if (state.discard.length > 0) out.push({ draw: "discard" });
    return out;
  }
  const n = hand.length;
  for (let mask = 0; mask < (1 << n); mask++) {
    let pc = 0;
    for (let m = mask; m; m &= m - 1) pc++;
    if (pc < 3) continue;
    const idx = [], cards = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) { idx.push(i); cards.push(hand[i]); }
    if (isSpread(cards)) out.push({ spread: idx });
  }
  state.spreads[seat].forEach((spread, s) => {
    for (let i = 0; i < n; i++) if (fitsSpread(hand[i], spread)) out.push({ hit: { card: i, spread: s } });
  });
  for (let i = 0; i < n; i++) { out.push({ discard: i }); out.push({ knock: i }); }
  return out;
}

// Terminal payouts: a human winner takes the whole pot; if a computer won or
// the match is drawn, the pot is split among the humans (remainder to the
// earliest). At pot 0 there is nothing to distribute.
function payoutsFor(ctx, winnerSeat) {
  if (ctx.pot === 0) return {};
  const humans = ctx.players.filter((p) => p.kind === "human");
  if (winnerSeat !== null && ctx.players[winnerSeat].kind === "human") {
    return { [ctx.players[winnerSeat].id]: ctx.pot };
  }
  const out = {};
  const base = Math.floor(ctx.pot / humans.length);
  let rem = ctx.pot - base * humans.length;
  for (const p of humans) { out[p.id] = base + (rem > 0 ? 1 : 0); if (rem > 0) rem--; }
  return out;
}

const game = {
  newMatch(ctx) {
    const deck = [];
    for (let suit = 0; suit < 4; suit++) for (let rank = 2; rank <= 14; rank++) deck.push({ rank, suit });
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.random() * (i + 1));
      const tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
    }
    const hands = [[], []];
    for (let i = 0; i < 10; i++) hands[i % 2].push(deck[i]);
    const stock = deck.slice(10);
    const discard = [stock.pop()];
    const t0 = handPoints(hands[0]);
    const t1 = handPoints(hands[1]);
    // A tonk: an opening hand worth 49 or 50 points decides the hand at the
    // deal. It ends when the player holding the move claims it.
    const isTonk = t0 >= 49 || t1 >= 49;
    const tonkSeat = !isTonk ? null : t0 === t1 ? null : t0 > t1 ? 0 : 1;
    const firstSeat = isTonk ? (tonkSeat === null ? 0 : tonkSeat) : 0;
    return {
      state: {
        hands, stock, discard,
        spreads: [[], []],
        phase: isTonk ? "tonk" : "draw",
        turnSeat: firstSeat,
        winner: null, draw: false, endKind: null, deadwood: null,
        tonk: isTonk ? { seat: tonkSeat, points: [t0, t1] } : null,
        finalTurns: null, stockEmptied: false, lastAction: null,
      },
      turn: [ctx.players[firstSeat].id],
    };
  },

  applyMove(state, playerId, move, ctx) {
    const KEYS = ["draw", "spread", "hit", "discard", "knock", "claim"];
    if (!move || typeof move !== "object" || Array.isArray(move)) throw new InvalidMove("send a single move");
    const present = KEYS.filter((k) => move[k] !== undefined);
    if (present.length !== 1) throw new InvalidMove("send a single move");
    const kind = present[0];
    if (state.winner !== null || state.draw) throw new InvalidMove("the game is over");
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    if (seat !== state.turnSeat) throw new InvalidMove("not your turn");
    if (state.phase === "tonk" && kind !== "claim") throw new InvalidMove("the hand is already decided");

    const next = JSON.parse(JSON.stringify(state));
    const finish = (winnerSeat, isDraw, endKind, dw) => {
      next.winner = isDraw ? null : winnerSeat;
      next.draw = isDraw;
      next.endKind = endKind;
      next.deadwood = dw;
      return { state: next, turn: null, payouts: payoutsFor(ctx, isDraw ? null : winnerSeat) };
    };
    const stay = () => ({ state: next, turn: [ctx.players[seat].id] });

    if (kind === "claim") {
      if (state.phase !== "tonk" || move.claim !== true) throw new InvalidMove("there is no tonk to claim");
      next.lastAction = { seat, type: "claim", card: null, cards: [] };
      if (next.tonk.seat === null) return finish(null, true, "tonk", null);
      return finish(next.tonk.seat, false, "tonk", null);
    }

    if (kind === "draw") {
      if (move.draw !== "stock" && move.draw !== "discard") throw new InvalidMove("send a single move");
      if (state.phase === "play") throw new InvalidMove("you already drew");
      if (move.draw === "stock") {
        if (next.stock.length === 0) throw new InvalidMove("the stock is empty");
        next.hands[seat].push(next.stock.pop());
        next.lastAction = { seat, type: "draw_stock", card: null, cards: [] };
        // Taking the last stock card starts the final turns: after this
        // turn, each player takes one more full turn, then the showdown.
        if (next.stock.length === 0 && next.finalTurns === null) {
          next.finalTurns = 2;
          next.stockEmptied = true;
        }
      } else {
        if (next.discard.length === 0) throw new InvalidMove("the discard pile is empty");
        const card = next.discard.pop();
        next.hands[seat].push(card);
        next.lastAction = { seat, type: "draw_discard", card, cards: [] };
      }
      next.phase = "play";
      return stay();
    }

    // All remaining moves belong to the play phase.
    if (state.phase !== "play") throw new InvalidMove("draw first");
    const hand = next.hands[seat];

    if (kind === "spread") {
      const idx = move.spread;
      if (!Array.isArray(idx)) throw new InvalidMove("send a single move");
      if (idx.some((i) => !Number.isInteger(i) || i < 0 || i >= hand.length)) {
        throw new InvalidMove("that card is not in your hand");
      }
      const cards = idx.map((i) => hand[i]);
      if (new Set(idx).size !== idx.length || !isSpread(cards)) {
        throw new InvalidMove("those cards do not form a spread");
      }
      [...idx].sort((a, b) => b - a).forEach((i) => hand.splice(i, 1));
      next.spreads[seat].push(cards);
      next.lastAction = { seat, type: "spread", card: null, cards };
      if (hand.length === 0) return finish(seat, false, "out", null);
      return stay();
    }

    if (kind === "hit") {
      const h = move.hit;
      if (!h || typeof h !== "object" || !Number.isInteger(h.card) || !Number.isInteger(h.spread)) {
        throw new InvalidMove("send a single move");
      }
      if (h.card < 0 || h.card >= hand.length) throw new InvalidMove("that card is not in your hand");
      const mine = next.spreads[seat];
      if (h.spread < 0 || h.spread >= mine.length) throw new InvalidMove("that spread is not on the table");
      const card = hand[h.card];
      if (!fitsSpread(card, mine[h.spread])) throw new InvalidMove("that card does not fit the spread");
      hand.splice(h.card, 1);
      mine[h.spread].push(card);
      next.lastAction = { seat, type: "hit", card, cards: [] };
      if (hand.length === 0) return finish(seat, false, "out", null);
      return stay();
    }

    // discard or knock: both put one hand card onto the discard pile.
    const index = move[kind];
    if (!Number.isInteger(index)) throw new InvalidMove("send a single move");
    if (index < 0 || index >= hand.length) throw new InvalidMove("that card is not in your hand");
    const card = hand.splice(index, 1)[0];
    next.discard.push(card);

    if (kind === "knock") {
      next.lastAction = { seat, type: "knock", card, cards: [] };
      const dw = [deadwood(next.hands[0]), deadwood(next.hands[1])];
      if (dw[seat] < dw[1 - seat]) return finish(seat, false, "knock", dw);
      return finish(1 - seat, false, "undercut", dw);
    }

    next.lastAction = { seat, type: "discard", card, cards: [] };
    if (hand.length === 0) return finish(seat, false, "out", null);
    if (next.finalTurns !== null) {
      if (next.stockEmptied) {
        next.stockEmptied = false; // the turn that emptied the stock does not count
      } else {
        next.finalTurns -= 1;
        if (next.finalTurns === 0) {
          const dw = [deadwood(next.hands[0]), deadwood(next.hands[1])];
          if (dw[0] === dw[1]) return finish(null, true, "showdown", dw);
          return finish(dw[0] < dw[1] ? 0 : 1, false, "showdown", dw);
        }
      }
    }
    next.turnSeat = 1 - seat;
    next.phase = "draw";
    return { state: next, turn: [ctx.players[1 - seat].id] };
  },

  computerMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    if (state.phase === "tonk") return { claim: true };
    const hand = state.hands[seat];
    if (state.phase === "draw") {
      const top = state.discard[state.discard.length - 1];
      if (top) {
        const extendsTable = state.spreads[seat].some((sp) => fitsSpread(top, sp));
        let completes = false;
        for (let i = 0; i < hand.length && !completes; i++) {
          for (let j = i + 1; j < hand.length; j++) {
            if (isSpread([hand[i], hand[j], top])) { completes = true; break; }
          }
        }
        if (extendsTable || completes) return { draw: "discard" };
      }
      if (state.stock.length > 0) return { draw: "stock" };
      return { draw: "discard" };
    }
    // Play phase: lay a spread, then hit, then knock on low deadwood,
    // otherwise discard the least useful high card.
    const spreadIdx = findSpread(hand);
    if (spreadIdx) return { spread: spreadIdx };
    for (let s = 0; s < state.spreads[seat].length; s++) {
      for (let i = 0; i < hand.length; i++) {
        if (fitsSpread(hand[i], state.spreads[seat][s])) return { hit: { card: i, spread: s } };
      }
    }
    if (hand.length === 1) return { discard: 0 };
    let best = null;
    for (let i = 0; i < hand.length; i++) {
      const rest = hand.filter((_, j) => j !== i);
      const dw = deadwood(rest);
      const shed = pointsOf(hand[i]);
      if (!best || dw < best.dw || (dw === best.dw && shed > best.shed)) best = { i, dw, shed };
    }
    if (best && best.dw <= 4) return { knock: best.i };
    const baseCover = maxCovered(hand);
    let pick = -1, pickPts = -1;
    for (let i = 0; i < hand.length; i++) {
      const rest = hand.filter((_, j) => j !== i);
      if (maxCovered(rest) === baseCover && pointsOf(hand[i]) > pickPts) { pick = i; pickPts = pointsOf(hand[i]); }
    }
    if (pick < 0) {
      pick = 0;
      for (let i = 1; i < hand.length; i++) if (pointsOf(hand[i]) > pointsOf(hand[pick])) pick = i;
    }
    return { discard: pick };
  },

  randomMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    const moves = legalMoves(state, seat);
    return moves[Math.floor(ctx.random() * moves.length)];
  },

  viewFor(state, playerId, ctx) {
    const idx = playerId === null ? -1 : ctx.players.findIndex((p) => p.id === playerId);
    const seat = idx < 0 ? null : idx;
    const over = state.winner !== null || state.draw;
    const showHands = over || state.phase === "tonk";
    const a = state.lastAction;
    const copy = (c) => ({ rank: c.rank, suit: c.suit });
    return {
      hand: seat === null ? null : state.hands[seat].map(copy),
      counts: [state.hands[0].length, state.hands[1].length],
      top: state.discard.length ? copy(state.discard[state.discard.length - 1]) : null,
      stock: state.stock.length,
      discard: state.discard.length,
      spreads: state.spreads.map((list) => list.map((sp) => sp.map(copy))),
      phase: state.phase,
      winner: state.winner,
      draw: state.draw,
      endKind: state.endKind,
      deadwood: state.deadwood ? [...state.deadwood] : null,
      tonk: state.tonk ? { seat: state.tonk.seat, points: [...state.tonk.points] } : null,
      finalTurns: state.finalTurns,
      reveal: showHands ? state.hands.map((h) => h.map(copy)) : null,
      lastAction: a === null ? null : {
        seat: a.seat, type: a.type,
        card: a.card === null ? null : copy(a.card),
        cards: a.cards.map(copy),
      },
      you: seat,
      turnSeat: over ? null : state.turnSeat,
    };
  },
};

{
  function choicesForTurn(state,seat) {return legalMoves(state,seat);
  }
  const viewFor=game.viewFor;
  game.viewFor=function(state,id,ctx) {
    const v=viewFor.call(this,state,id,ctx);
    const seat=ctx.players.findIndex(p=>p.id===id);
    return {...v,board_options:seat>=0 && (state.winner==null && !state.draw && state.turnSeat===seat) ? choicesForTurn(state,seat) : []};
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
