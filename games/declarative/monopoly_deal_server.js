const BUDGET = 300;
const DECK_SIZE = 52;
const NEED = [2, 2, 3, 3, 3, 3, 4, 4];
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) { h = ((h * 31) + s.charCodeAt(i)) >>> 0; } return h; }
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
function shuffled(n, seedText, secureRandom) {
  let seed = hashStr(seedText);
  const ids = [];
  for (let i = 0; i < n; i++) ids.push(i);
  const next = () => {
    seed = (seed + 0x6D2B79F5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= (t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor((secureRandom ?? next)() * (i + 1));
    const tmp = ids[i]; ids[i] = ids[j]; ids[j] = tmp;
  }
  return ids;
}
function deckOf(ctx, random) {
  const base = [];
  [2, 2, 4, 4, 4, 4, 5, 5].forEach((count, c) => { for (let k = 0; k < count; k++) base.push(c); });
  [[11, 3], [12, 3], [13, 2], [14, 2], [15, 2], [20, 6], [21, 4]].forEach(([code, count]) => { for (let k = 0; k < count; k++) base.push(code); });
  const perm = shuffled(DECK_SIZE, ctx.players.map((p) => p.id).join("|"), random);
  return perm.map((i) => base[i]);
}
function drawForTurn(state, deck) {
  const next = Math.min(deck.length, state.ptr + 2);
  state.hands[state.seat].push(...deck.slice(state.ptr, next));
  state.ptr = next;
}
function setsOf(table) {
  let n = 0;
  for (let c = 0; c < 8; c++) if (table.filter((x) => x === c).length >= NEED[c]) n++;
  return n;
}
function legalMoves(state) {
  if (state.over) return [];
  const seat = state.seat;
  const hand = state.hands[seat];
  const moves = [{ card: -1, target: -1, take: -1 }];
  hand.forEach((code, i) => {
    if (code === 21) {
      state.tables.forEach((table, target) => {
        if (target === seat) return;
        const colors = new Set();
        table.forEach((color, take) => {
          if (colors.has(color)) return;
          colors.add(color);
          moves.push({ card: i, target, take });
        });
      });
    } else {
      moves.push({ card: i, target: -1, take: -1 });
    }
  });
  return moves;
}
function sameMove(a, b) { return a.card === b.card && a.target === b.target && a.take === b.take; }
function finishScore(st, ctx) {
  const sets = st.tables.map(setsOf);
  const top = Math.max(...sets);
  let cands = sets.map((v, i) => (v === top ? i : -1)).filter((i) => i >= 0);
  if (cands.length > 1) {
    const sums = cands.map((i) => st.banks[i].reduce((a, b) => a + b, 0));
    const best = Math.max(...sums);
    cands = cands.filter((c, i) => sums[i] === best);
  }
  st.over = true;
  if (cands.length > 1) {
    st.draw = true;
    return { state: st, turn: null, payouts: settle(null, ctx) };
  }
  st.winner = cands[0];
  return { state: st, turn: null, payouts: settle(ctx.players[cands[0]].id, ctx) };
}
const game = {
  newMatch(ctx) {
    const deck = deckOf(ctx, ctx.random);
    const state = {
      hidden_deck: deck,
      hands: ctx.players.map((_, i) => deck.slice(i * 5, i * 5 + 5)),
      tables: ctx.players.map(() => []),
      banks: ctx.players.map(() => []),
      ptr: ctx.players.length * 5,
      seat: 0,
      winner: null,
      over: false,
      draw: false,
      plies: 0,
      last_play: null
    };
    drawForTurn(state, deck);
    return { state, turn: [ctx.players[0].id] };
  },
  viewFor(state, playerId, ctx) {
    const yourSeat = ctx.players.findIndex((p) => p.id === playerId);
    return {
      hand: yourSeat >= 0 ? state.hands[yourSeat] : [],
      tables: state.tables, banks: state.banks,
      sets: state.tables.map(setsOf),
      sizes: state.hands.map((h) => h.length),
      seat: state.seat, your_seat: yourSeat,
      winner: state.winner,
      winner_name: state.winner === null ? null : ctx.players[state.winner].display_name,
      over: state.over, draw: state.draw,
      plies_left: BUDGET - state.plies,
      deck_left: DECK_SIZE - state.ptr,
      last_play: state.last_play ?? null,
      options: yourSeat === state.seat ? legalMoves(state) : []
    };
  },
  applyMove(state, playerId, move, ctx) {
    if (state.over) throw new InvalidMove("the game is over");
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    if (seat !== state.seat) throw new InvalidMove("it is not your turn");
    if (!move || typeof move !== "object" || Array.isArray(move)) throw new InvalidMove("that move is not allowed");
    if (!legalMoves(state).some((m) => sameMove(m, move))) throw new InvalidMove("that move is not allowed");
    const st = JSON.parse(JSON.stringify(state));
    st.plies = state.plies + 1;
    const hand = st.hands[seat];
    const code = move.card < 0 ? -1 : hand[move.card];
    const lastPlay = { seat, card: code, target: move.target, property: null, rent: 0 };
    st.last_play = lastPlay;
    if (move.card >= 0) {
      hand.splice(move.card, 1);
      if (code < 8) st.tables[seat].push(code);
      else if (code >= 11 && code <= 15) st.banks[seat].push(code - 10);
      else if (code === 20) {
        ctx.players.forEach((p, s) => {
          if (s === seat) return;
          let owed = 2;
          while (owed > 0 && st.banks[s].length) {
            const smallest = Math.min(...st.banks[s]);
            st.banks[s].splice(st.banks[s].indexOf(smallest), 1);
            st.banks[seat].push(smallest);
            owed -= smallest;
            lastPlay.rent += smallest;
          }
        });
      } else if (code === 21) {
        const prop = st.tables[move.target].splice(move.take, 1)[0];
        st.tables[seat].push(prop);
        lastPlay.property = prop;
      }
    }
    if (setsOf(st.tables[seat]) >= 3) {
      st.winner = seat;
      st.over = true;
      return { state: st, turn: null, payouts: settle(ctx.players[seat].id, ctx) };
    }
    if (st.ptr === DECK_SIZE || st.plies >= BUDGET) return finishScore(st, ctx);
    st.seat = (seat + 1) % ctx.players.length;
    drawForTurn(st, state.hidden_deck ?? deckOf(ctx));
    return { state: st, turn: [ctx.players[st.seat].id] };
  },
  computerMove(state, playerId, ctx) {
    const opts = legalMoves(state);
    const hand = state.hands[state.seat];
    const prop = opts.find((m) => m.card >= 0 && hand[m.card] < 8);
    return prop || opts.find((move) => move.target >= 0) || opts[opts.length - 1];
  },
  randomMove(state, playerId, ctx) {
    const opts = legalMoves(state);
    return opts[Math.floor(ctx.random() * opts.length)];
  }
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
