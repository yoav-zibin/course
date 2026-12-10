
const CFG = {"W": 15, "H": 15, "zone": 3, "budget": 40, "royal": "K", "promotable": ["BI", "BT", "CG", "DE", "EG", "FL", "GB", "HM", "IG", "KN", "KR", "LA", "PA", "PH", "RK", "SG", "SV", "TG", "VM", "WG"]};
const TABLES = {"K": {"steps": [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]}, "QU": {"slides": [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]}, "LN": {"leaps": [[-2, -2], [-2, -1], [-2, 0], [-2, 1], [-2, 2], [-1, -2], [-1, -1], [-1, 0], [-1, 1], [-1, 2], [0, -2], [0, -1], [0, 1], [0, 2], [1, -2], [1, -1], [1, 0], [1, 1], [1, 2], [2, -2], [2, -1], [2, 0], [2, 1], [2, 2]]}, "KR": {"steps": [[-1, -1], [-1, 1], [1, -1], [1, 1]], "leaps": [[-2, 0], [2, 0], [0, -2], [0, 2]]}, "PH": {"steps": [[-1, 0], [1, 0], [0, -1], [0, 1]], "leaps": [[-2, -2], [-2, 2], [2, -2], [2, 2]]}, "DE": {"steps": [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 1]]}, "FL": {"steps": [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]]}, "BT": {"steps": [[-1, -1], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]}, "CG": {"steps": [[-1, -1], [-1, 0], [-1, 1], [1, 0]]}, "IG": {"steps": [[-1, -1], [-1, 0], [-1, 1]]}, "SG": {"steps": [[-1, -1], [-1, 1]]}, "WG": {"steps": [[-1, -1], [-1, 1], [0, -1], [0, 1]]}, "TG": {"steps": [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 1]]}, "EG": {"steps": [[-1, -1], [-1, 1], [1, -1], [1, 0], [1, 1]]}, "GD": {"steps": [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0]]}, "SV": {"steps": [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 1]]}, "KN": {"leaps": [[-2, -1], [-2, 1]]}, "LA": {"slides": [[-1, 0]]}, "PA": {"steps": [[-1, 0]]}, "GB": {"steps": [[-1, 0], [1, 0]]}, "VM": {"slides": [[-1, 0], [1, 0]], "steps": [[0, -1], [0, 1]]}, "HM": {"slides": [[0, -1], [0, 1]], "steps": [[-1, 0], [1, 0]]}, "RK": {"slides": [[-1, 0], [1, 0], [0, -1], [0, 1]]}, "BI": {"slides": [[-1, -1], [-1, 1], [1, -1], [1, 1]]}, "DK": {"slides": [[-1, 0], [1, 0], [0, -1], [0, 1]], "steps": [[-1, -1], [-1, 1], [1, -1], [1, 1]]}, "DH": {"slides": [[-1, -1], [-1, 1], [1, -1], [1, 1]], "steps": [[-1, 0], [1, 0], [0, -1], [0, 1]]}, "CP": {"steps": [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]}, "FB": {"slides": [[-1, 0], [1, 0], [0, -1], [0, 1]], "steps": [[-1, -1], [-1, 1]]}, "FO": {"slides": [[-1, 0], [1, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]]}, "GF": {"steps": [[-1, 0], [1, 0], [0, -1], [0, 1]]}, "EL": {"steps": [[-1, -1], [-1, 1], [1, -1], [1, 1]]}, "CH": {"steps": [[-1, 0]]}, "HN": {"steps": [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0]]}};
const PROMOTE = {"SV": "+SV", "KN": "+KN", "LA": "+LA", "PA": "+PA", "SG": "+SG", "WG": "+WG", "TG": "+TG", "EG": "+EG", "IG": "+IG", "RK": "DK", "BI": "DH", "FL": "BI", "DE": "CP", "KR": "LN", "PH": "QU", "CG": "VM", "VM": "FO", "HM": "FB", "BT": "FB", "GB": "FO", "CH": "HN"};
const DEAD = {"PA": 1, "LA": 1, "KN": 2, "CH": 1};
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
function parseCell(cell) {
  if (!cell) return null;
  const owner = Number(cell[0]);
  let rest = cell.slice(1);
  let prom = false;
  if (rest.startsWith("+")) { prom = true; rest = rest.slice(1); }
  return [owner, rest, prom];
}
function tableFor(ptype, prom) {
  const promoted = prom ? PROMOTE[ptype] : null;
  return TABLES[promoted?.startsWith("+") ? "GD" : (promoted || ptype)];
}
function distFar(row, seat) { return seat === 0 ? row : CFG.H - 1 - row; }
function targets(state, idx) {
  const cells = state.cells;
  const W = CFG.W, H = CFG.H;
  const pc = parseCell(cells[idx]);
  const owner = pc[0], ptype = pc[1], prom = pc[2];
  const table = tableFor(ptype, prom);
  const r = Math.floor(idx / W), c = idx % W;
  const flip = owner === 0 ? 1 : -1;
  const out = [];
  const tryAdd = (nr, nc) => {
    if (nr < 0 || nr >= H || nc < 0 || nc >= W) return;
    const t = cells[nr * W + nc];
    if (!t || parseCell(t)[0] !== owner) out.push(nr * W + nc);
  };
  for (const [dr, dc] of table.steps || []) tryAdd(r + dr * flip, c + dc);
  for (const [dr, dc] of table.leaps || []) tryAdd(r + dr * flip, c + dc);
  for (const [dr, dc] of table.slides || []) {
    let nr = r + dr * flip, nc = c + dc;
    while (nr >= 0 && nr < H && nc >= 0 && nc < W) {
      const t = cells[nr * W + nc];
      if (!t) out.push(nr * W + nc);
      else {
        if (parseCell(t)[0] !== owner) out.push(nr * W + nc);
        break;
      }
      nr += dr * flip;
      nc += dc;
    }
  }
  return out;
}
function legalMoves(state) {
  if (state.over) return [];
  const seat = state.seat;
  const W = CFG.W, H = CFG.H, zone = CFG.zone;
  const moves = [];
  state.cells.forEach((cell, idx) => {
    if (!cell) return;
    const pc = parseCell(cell);
    if (pc[0] !== seat) return;
    const ptype = pc[1], prom = pc[2];
    const r = Math.floor(idx / W);
    const fromZone = distFar(r, seat) < zone;
    for (const to of targets(state, idx)) {
      const tr = Math.floor(to / W);
      const toZone = distFar(tr, seat) < zone;
      if (!prom && CFG.promotable.includes(ptype)) {
        const need = DEAD[ptype] || 0;
        if (distFar(tr, seat) < need) {
          moves.push({ from: idx, to, piece: null, promote: true });
        } else if (fromZone || toZone) {
          moves.push({ from: idx, to, piece: null, promote: false });
          moves.push({ from: idx, to, piece: null, promote: true });
        } else {
          moves.push({ from: idx, to, piece: null, promote: false });
        }
      } else {
        moves.push({ from: idx, to, piece: null, promote: false });
      }
    }
  });
  const hand = state.hands[seat];
  for (const ptype of [...new Set(hand)].sort()) {
    const need = DEAD[ptype] || 0;
    for (let to = 0; to < W * H; to++) {
      if (state.cells[to]) continue;
      const tr = Math.floor(to / W), tc = to % W;
      if (distFar(tr, seat) < need) continue;
      if (ptype === "PA" || ptype === "CH") {
        let blocked = false;
        for (let rr = 0; rr < H; rr++) if (state.cells[rr * W + tc] === String(seat) + ptype) { blocked = true; break; }
        if (blocked) continue;
      }
      moves.push({ from: -1, to, piece: ptype, promote: false });
    }
  }
  return moves;
}
function sameMove(a, b) {
  return a.from === b.from && a.to === b.to && a.piece === b.piece && a.promote === b.promote;
}
const game = {
  newMatch(ctx) {
    return { state: {"cells":["1LA","1KN","1SG","1WG","1IG","1SV","1GD","1K","1GD","1SV","1IG","1WG","1SG","1KN","1LA","","1GB","","1CG","1FL","1BT","1DE","1QU","1DE","1BT","1FL","1CG","","1GB","","1PA","1PA","1PA","1PA","1PA","1PA","1PA","1PA","1PA","1PA","1PA","1PA","1PA","1PA","1PA","1VM","1HM","1RK","1BI","1KR","1TG","","1LN","","1EG","1PH","1BI","1RK","1HM","1VM","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","0VM","0HM","0RK","0BI","0PH","0EG","","0LN","","0TG","0KR","0BI","0RK","0HM","0VM","0PA","0PA","0PA","0PA","0PA","0PA","0PA","0PA","0PA","0PA","0PA","0PA","0PA","0PA","0PA","","0GB","","0CG","0FL","0BT","0DE","0QU","0DE","0BT","0FL","0CG","","0GB","","0LA","0KN","0SG","0WG","0IG","0SV","0GD","0K","0GD","0SV","0IG","0WG","0SG","0KN","0LA"],"hands":[[],[]],"seat":0,"winner":null,"over":false,"draw":false,"plies":0}, turn: [ctx.players[0].id] };
  },
  viewFor(state, playerId, ctx) {
    const yourSeat = ctx.players.findIndex((p) => p.id === playerId);
    return {
      cells: state.cells,
      hands: state.hands,
      seat: state.seat,
      your_seat: yourSeat,
      winner: state.winner,
      winner_name: state.winner === null ? null : ctx.players[state.winner].display_name,
      over: state.over,
      draw: state.draw,
      plies_left: CFG.budget - state.plies,
      ...(state.last_move ? { last_move: state.last_move } : {}),
      options: legalMoves(state)
    };
  },
  applyMove(state, playerId, move, ctx) {
    if (state.over) throw new InvalidMove("the game is over");
    const seat = ctx.players.findIndex((p) => p.id === playerId);
    if (seat !== state.seat) throw new InvalidMove("it is not your turn");
    if (!move || typeof move !== "object" || Array.isArray(move)) throw new InvalidMove("that move is not allowed");
    const legal = legalMoves(state);
    if (!legal.some((m) => sameMove(m, move))) throw new InvalidMove("that move is not allowed");
    const st = JSON.parse(JSON.stringify(state));
    st.plies = state.plies + 1;
    const target = st.cells[move.to];
    st.last_move = { from: move.from, to: move.to, captured: Boolean(target), promote: move.promote };
    let capturedRoyal = false;
    if (move.from === -1) {
      const hi = st.hands[seat].indexOf(move.piece);
      st.hands[seat].splice(hi, 1);
      st.cells[move.to] = String(seat) + move.piece;
    } else {
      const pc = parseCell(st.cells[move.from]);
      const ptype = pc[1], prom = pc[2];
      if (target) {
        // The + prefix keeps the base identity through promotion.
        const [, baseType] = parseCell(target);
        capturedRoyal = baseType === CFG.royal;
        st.hands[seat].push(baseType);
      }
      st.cells[move.from] = "";
      st.cells[move.to] = String(seat) + (prom || move.promote ? "+" : "") + ptype;
    }
    const nxt = 1 - seat;
    st.seat = nxt;
    if (capturedRoyal) {
      st.winner = seat;
      st.over = true;
      return { state: st, turn: null, payouts: settle(ctx.players[seat].id, ctx) };
    }
    if (legalMoves(st).length === 0) {
      st.winner = seat;
      st.over = true;
      return { state: st, turn: null, payouts: settle(ctx.players[seat].id, ctx) };
    }
    if (st.plies >= CFG.budget) {
      st.over = true;
      st.draw = true;
      return { state: st, turn: null, payouts: settle(null, ctx) };
    }
    return { state: st, turn: [ctx.players[nxt].id] };
  },
  computerMove(state, playerId, ctx) {
    const opts = legalMoves(state);
    for (const o of opts) {
      const t = state.cells[o.to];
      if (t && parseCell(t)[1] === CFG.royal) return o;
    }
    for (const o of opts) if (state.cells[o.to]) return o;
    for (const o of opts) if (o.promote) return o;
    return opts[0];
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
