// Walled Meadows (based on Carcassonne). 2-5 players lay land tiles to build
// cities, roads, cloisters and meadows, and place followers to score them.
//
// The 72 tiles (24 types A-X, counts and shields) agree in two independent
// sources and the rulebook (see WALLEDMEADOWS.md). Tiles are described in this
// game's own format: the edge of each side (C city, R road, F field), cities
// (sides, shield), roads (sides), meadows (half-edge ports) and cloisters, with
// a follower spot for each feature in tile units (0-100).
//
// Sides: 0 north, 1 east, 2 south, 3 west. Meadow ports: side s has ports 2s
// and 2s+1, in clockwise order (north: west half then east half, and so on).
// A rotation r turns the tile r quarter turns clockwise.

// ---- shared rules (also copied into the presentation by the builder) ----
var WM_TYPES = [
  {n: 'A', count: 2, edges: 'FFRF', cloister: [50, 42], cities: [], roads: [{s: [2], a: [50, 84]}], fields: [{p: [0, 1, 2, 3, 4, 5, 6, 7], a: [18, 18]}]},
  {n: 'B', count: 4, edges: 'FFFF', cloister: [50, 50], cities: [], roads: [], fields: [{p: [0, 1, 2, 3, 4, 5, 6, 7], a: [18, 18]}]},
  {n: 'C', count: 1, edges: 'CCCC', cities: [{s: [0, 1, 2, 3], shield: 1, a: [50, 50]}], roads: [], fields: []},
  {n: 'D', count: 4, edges: 'CRFR', cities: [{s: [0], a: [50, 14]}], roads: [{s: [1, 3], a: [30, 52]}],
   fields: [{p: [2, 7], a: [80, 36]}, {p: [3, 4, 5, 6], a: [50, 80]}]},
  {n: 'E', count: 5, edges: 'CFFF', cities: [{s: [0], a: [50, 14]}], roads: [], fields: [{p: [2, 3, 4, 5, 6, 7], a: [50, 68]}]},
  {n: 'F', count: 2, edges: 'FCFC', cities: [{s: [1, 3], shield: 1, a: [50, 50]}], roads: [], fields: [{p: [0, 1], a: [50, 10]}, {p: [4, 5], a: [50, 90]}]},
  {n: 'G', count: 1, edges: 'FCFC', cities: [{s: [1, 3], a: [50, 50]}], roads: [], fields: [{p: [0, 1], a: [50, 10]}, {p: [4, 5], a: [50, 90]}]},
  {n: 'H', count: 3, edges: 'CFCF', cities: [{s: [0], a: [50, 14]}, {s: [2], a: [50, 86]}], roads: [], fields: [{p: [2, 3, 6, 7], a: [50, 50]}]},
  {n: 'I', count: 2, edges: 'CCFF', cities: [{s: [0], a: [50, 14]}, {s: [1], a: [86, 50]}], roads: [], fields: [{p: [4, 5, 6, 7], a: [34, 66]}]},
  {n: 'J', count: 3, edges: 'CRRF', cities: [{s: [0], a: [50, 14]}], roads: [{s: [1, 2], a: [64, 64]}],
   fields: [{p: [3, 4], a: [88, 88]}, {p: [2, 5, 6, 7], a: [26, 60]}]},
  {n: 'K', count: 3, edges: 'CFRR', cities: [{s: [0], a: [50, 14]}], roads: [{s: [2, 3], a: [36, 64]}],
   fields: [{p: [5, 6], a: [12, 88]}, {p: [2, 3, 4, 7], a: [74, 60]}]},
  {n: 'L', count: 3, edges: 'CRRR', cities: [{s: [0], a: [50, 14]}], roads: [{s: [1], a: [82, 52]}, {s: [2], a: [52, 82]}, {s: [3], a: [18, 52]}],
   fields: [{p: [2, 7], a: [26, 36]}, {p: [3, 4], a: [84, 84]}, {p: [5, 6], a: [16, 84]}]},
  {n: 'M', count: 2, edges: 'CFFC', cities: [{s: [0, 3], shield: 1, a: [22, 22]}], roads: [], fields: [{p: [2, 3, 4, 5], a: [70, 70]}]},
  {n: 'N', count: 3, edges: 'CFFC', cities: [{s: [0, 3], a: [22, 22]}], roads: [], fields: [{p: [2, 3, 4, 5], a: [70, 70]}]},
  {n: 'O', count: 2, edges: 'CRRC', cities: [{s: [0, 3], shield: 1, a: [22, 22]}], roads: [{s: [1, 2], a: [66, 66]}],
   fields: [{p: [3, 4], a: [90, 90]}, {p: [2, 5], a: [48, 54]}]},
  {n: 'P', count: 3, edges: 'CRRC', cities: [{s: [0, 3], a: [22, 22]}], roads: [{s: [1, 2], a: [66, 66]}],
   fields: [{p: [3, 4], a: [90, 90]}, {p: [2, 5], a: [48, 54]}]},
  {n: 'Q', count: 1, edges: 'CCFC', cities: [{s: [0, 1, 3], shield: 1, a: [50, 34]}], roads: [], fields: [{p: [4, 5], a: [50, 88]}]},
  {n: 'R', count: 3, edges: 'CCFC', cities: [{s: [0, 1, 3], a: [50, 34]}], roads: [], fields: [{p: [4, 5], a: [50, 88]}]},
  {n: 'S', count: 2, edges: 'CCRC', cities: [{s: [0, 1, 3], shield: 1, a: [50, 32]}], roads: [{s: [2], a: [50, 86]}],
   fields: [{p: [4], a: [82, 90]}, {p: [5], a: [18, 90]}]},
  {n: 'T', count: 1, edges: 'CCRC', cities: [{s: [0, 1, 3], a: [50, 32]}], roads: [{s: [2], a: [50, 86]}],
   fields: [{p: [4], a: [82, 90]}, {p: [5], a: [18, 90]}]},
  {n: 'U', count: 8, edges: 'RFRF', cities: [], roads: [{s: [0, 2], a: [50, 50]}], fields: [{p: [0, 5, 6, 7], a: [20, 50]}, {p: [1, 2, 3, 4], a: [80, 50]}]},
  {n: 'V', count: 9, edges: 'FFRR', cities: [], roads: [{s: [2, 3], a: [36, 64]}], fields: [{p: [5, 6], a: [12, 88]}, {p: [0, 1, 2, 3, 4, 7], a: [68, 32]}]},
  {n: 'W', count: 4, edges: 'FRRR', cities: [], roads: [{s: [1], a: [82, 52]}, {s: [2], a: [52, 82]}, {s: [3], a: [18, 52]}],
   fields: [{p: [0, 1, 2, 7], a: [50, 22]}, {p: [3, 4], a: [84, 84]}, {p: [5, 6], a: [16, 84]}]},
  {n: 'X', count: 1, edges: 'RRRR', cities: [], roads: [{s: [0], a: [52, 18]}, {s: [1], a: [82, 52]}, {s: [2], a: [48, 82]}, {s: [3], a: [18, 48]}],
   fields: [{p: [7, 0], a: [16, 16]}, {p: [1, 2], a: [84, 16]}, {p: [3, 4], a: [84, 84]}, {p: [5, 6], a: [16, 84]}]}
];
var WM_START = 3;            // the start tile is a D
// The start tile sits at (100, 100), so coordinates in a game stay positive.
var WM_ORIGIN = 100;
var WM_FOLLOWERS = 7;
var WM_DX = [0, 1, 0, -1], WM_DY = [-1, 0, 1, 0];

// Features of a tile type: cities, then roads, then meadows, then the cloister.
// Built once per type (callers must not change them).
var WM_FEATS = [];
function wmFeatures(t) {
  if (WM_FEATS[t]) return WM_FEATS[t];
  var T = WM_TYPES[t], out = WM_FEATS[t] = [];
  T.cities.forEach(function (c) { out.push({kind: 'city', sides: c.s, shield: c.shield || 0, a: c.a}); });
  T.roads.forEach(function (r) { out.push({kind: 'road', sides: r.s, a: r.a}); });
  T.fields.forEach(function (f) { out.push({kind: 'field', ports: f.p, a: f.a}); });
  if (T.cloister) out.push({kind: 'cloister', a: T.cloister});
  return out;
}
function wmEdge(t, r, side) { return WM_TYPES[t].edges[(side - r + 4) % 4]; }
// The feature of a placed tile on a (board) side, or on a meadow port.
var WM_SIDE = [], WM_PORT = [];   // [t * 4 + r] -> feature on each side / port, or -1
function wmLookups(t, r) {
  var k = t * 4 + r;
  if (!WM_SIDE[k]) {
    var fs = wmFeatures(t), sides = [], ports = [], i, j;
    for (i = 0; i < 4; i++) {
      var ls = (i - r + 4) % 4; sides.push(-1);
      for (j = 0; j < fs.length; j++) if (fs[j].sides && fs[j].sides.indexOf(ls) >= 0) sides[i] = j;
    }
    for (i = 0; i < 8; i++) {
      var lp = (i - 2 * r + 16) % 8; ports.push(-1);
      for (j = 0; j < fs.length; j++) if (fs[j].ports && fs[j].ports.indexOf(lp) >= 0) ports[i] = j;
    }
    WM_SIDE[k] = sides; WM_PORT[k] = ports;
  }
  return k;
}
function wmFeatureAtSide(t, r, side) { return WM_SIDE[wmLookups(t, r)][side]; }
function wmFeatureAtPort(t, r, port) { return WM_PORT[wmLookups(t, r)][port]; }
// A follower spot turned with the tile (tile units, 0-100).
function wmTurn(a, r) {
  var x = a[0], y = a[1];
  for (var k = 0; k < r; k++) { var nx = 100 - y; y = x; x = nx; }
  return [x, y];
}
// Meadows touching which cities on the same tile (a meadow port next to a city side).
var WM_TOUCH = [];
function wmTouches(t) {
  if (WM_TOUCH[t]) return WM_TOUCH[t];
  var fs = wmFeatures(t), edges = WM_TYPES[t].edges, out = WM_TOUCH[t] = {};
  fs.forEach(function (f, i) {
    if (f.kind !== 'field') return;
    var near = {};
    f.ports.forEach(function (p) {
      [(p + 7) % 8, (p + 1) % 8].forEach(function (q) {
        var side = Math.floor(q / 2);
        if (edges[side] === 'C') fs.forEach(function (c, j) { if (c.kind === 'city' && c.sides.indexOf(side) >= 0) near[j] = true; });
      });
    });
    out[i] = Object.keys(near).map(Number);
  });
  return out;
}
function wmKey(x, y) { return (x + 200) * 1000 + y + 200; }
function wmIndex(tiles) {
  var at = {};
  tiles.forEach(function (tl, i) { at[wmKey(tl.x, tl.y)] = i; });
  return at;
}
function wmFits(tiles, at, t, r, x, y) {
  if (at[wmKey(x, y)] !== undefined) return false;
  var touching = false;
  for (var s = 0; s < 4; s++) {
    var j = at[wmKey(x + WM_DX[s], y + WM_DY[s])];
    if (j === undefined) continue;
    touching = true;
    if (wmEdge(t, r, s) !== wmEdge(tiles[j].t, tiles[j].r, (s + 2) % 4)) return false;
  }
  return touching;
}
// Every legal (x, y, r) for tile type t.
function wmPlacements(tiles, t) {
  var at = wmIndex(tiles), seen = {}, out = [];
  tiles.forEach(function (tl) {
    for (var s = 0; s < 4; s++) {
      var x = tl.x + WM_DX[s], y = tl.y + WM_DY[s], k = wmKey(x, y);
      if (seen[k] || at[k] !== undefined) continue;
      seen[k] = true;
      for (var r = 0; r < 4; r++) if (wmFits(tiles, at, t, r, x, y)) out.push({x: x, y: y, r: r});
    }
  });
  return out;
}
// Connected features across the board. Node = tile index * 10 + feature index.
// Plain loops and arrays: the computer runs this once per candidate placement.
function wmComponents(tiles, followers) {
  var at = wmIndex(tiles), nt = tiles.length, parent = [], i, k, s;
  var find = function (a) { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (i = 0; i < nt; i++) { var nf = wmFeatures(tiles[i].t).length; for (k = 0; k < nf; k++) parent[i * 10 + k] = i * 10 + k; }
  for (i = 0; i < nt; i++) {
    var tl = tiles[i], ki = wmLookups(tl.t, tl.r);
    for (s = 1; s <= 2; s++) {       // east and south neighbours: each pair once
      var j = at[wmKey(tl.x + WM_DX[s], tl.y + WM_DY[s])];
      if (j === undefined) continue;
      var o = (s + 2) % 4, kj = wmLookups(tiles[j].t, tiles[j].r);
      var a = WM_SIDE[ki][s], b = WM_SIDE[kj][o], ra, rb;
      if (a >= 0 && b >= 0) { ra = find(i * 10 + a); rb = find(j * 10 + b); if (ra !== rb) parent[ra] = rb; }
      for (var h = 0; h < 2; h++) {
        var fa = WM_PORT[ki][2 * s + h], fb = WM_PORT[kj][2 * o + 1 - h];
        if (fa >= 0 && fb >= 0) { ra = find(i * 10 + fa); rb = find(j * 10 + fb); if (ra !== rb) parent[ra] = rb; }
      }
    }
  }
  var byRoot = {}, list = [], byNode = {};
  for (i = 0; i < nt; i++) {
    var t = tiles[i], fs = wmFeatures(t.t);
    for (k = 0; k < fs.length; k++) {
      var f = fs[k], nd = i * 10 + k, root = find(nd), c = byRoot[root];
      if (!c) { c = byRoot[root] = {id: list.length, kind: f.kind, nodes: [], size: 0, last: -1, shields: 0, open: 0, followers: []}; list.push(c); }
      c.nodes.push(nd);
      byNode[nd] = c;
      if (c.last !== i) { c.size++; c.last = i; }
      if (f.shield) c.shields += f.shield;
      if (f.sides) for (var q = 0; q < f.sides.length; q++) {
        var sd = (f.sides[q] + t.r) % 4;
        if (at[wmKey(t.x + WM_DX[sd], t.y + WM_DY[sd])] === undefined) c.open++;
      }
      if (f.kind === 'cloister') {
        var cnt = 0;
        for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) if ((dx || dy) && at[wmKey(t.x + dx, t.y + dy)] !== undefined) cnt++;
        c.neighbours = cnt;
        c.open = 8 - cnt;
      }
    }
  }
  if (followers) for (i = 0; i < followers.length; i++) {
    var fl = followers[i], fc = byNode[at[wmKey(fl.x, fl.y)] * 10 + fl.f];
    if (fc) fc.followers.push(fl.seat);
  }
  return {list: list, byNode: byNode, at: at};
}
// Points a component is worth now (complete, or at the end if not).
function wmWorth(c, done, cityDone) {
  if (c.kind === 'city') return done ? 2 * (c.size + c.shields) : c.size + c.shields;
  if (c.kind === 'road') return c.size;
  if (c.kind === 'cloister') return 1 + c.neighbours;
  return 3 * (cityDone || 0);
}
// Seats with the most followers on a component.
function wmOwners(c) {
  var n = {}, best = 0;
  c.followers.forEach(function (s) { n[s] = (n[s] || 0) + 1; best = Math.max(best, n[s]); });
  return Object.keys(n).filter(function (s) { return n[s] === best; }).map(Number);
}
// Completed cities next to each meadow component.
function wmMeadowCities(tiles, comps) {
  var out = {};
  tiles.forEach(function (tl, i) {
    var touch = wmTouches(tl.t);
    Object.keys(touch).forEach(function (k) {
      var m = comps.byNode[i * 10 + Number(k)];
      touch[k].forEach(function (cj) {
        var city = comps.byNode[i * 10 + cj];
        if (city.open === 0) { out[m.id] = out[m.id] || {}; out[m.id][city.id] = true; }
      });
    });
  });
  return out;
}
// Features of the tile just placed (index i) that can take a follower.
function wmFreeSpots(tiles, followers, i) {
  var comps = wmComponents(tiles, followers), out = [];
  wmFeatures(tiles[i].t).forEach(function (f, k) {
    if (!comps.byNode[i * 10 + k].followers.length) out.push(k);
  });
  return out;
}
// ---- end shared rules ----

function wmSeat(ctx, playerId) {
  for (var i = 0; i < ctx.players.length; i++) if (ctx.players[i].id === playerId) return i;
  return -1;
}
function wmCopy(s) { return JSON.parse(JSON.stringify(s)); }
function wmPayouts(ctx, winners) {
  var humans = ctx.players.filter(function (p) { return p.kind === 'human' && p.active !== false; }), out = {}, pot = ctx.pot || 0;
  if (!humans.length) return out;
  var ids = winners.map(function (w) { return ctx.players[w].id; });
  var paid = humans.filter(function (p) { return ids.indexOf(p.id) >= 0; });
  if (!paid.length) paid = humans;
  var share = Math.floor(pot / paid.length), rest = pot - share * paid.length;
  humans.forEach(function (p) { out[p.id] = 0; });
  paid.forEach(function (p) { out[p.id] = share + (rest > 0 ? 1 : 0); if (rest > 0) rest--; });
  return out;
}
// Score every finished city, road and cloister that has followers; return them.
function wmScoreFinished(s, events) {
  var comps = wmComponents(s.tiles, s.followers), gone = {};
  comps.list.forEach(function (c) {
    if (c.kind === 'field' || c.open > 0 || !c.followers.length) return;
    var pts = wmWorth(c, true);
    wmOwners(c).forEach(function (seat) { s.scores[seat] += pts; });
    events.push({kind: c.kind, points: pts, owners: wmOwners(c), size: c.size});
    c.nodes.forEach(function (nd) { gone[nd] = true; });
  });
  s.followers = s.followers.filter(function (fl) {
    var nd = comps.at[wmKey(fl.x, fl.y)] * 10 + fl.f;
    if (gone[nd]) { s.supply[fl.seat]++; return false; }
    return true;
  });
}
function wmFinalScore(s) {
  var comps = wmComponents(s.tiles, s.followers), meadow = wmMeadowCities(s.tiles, comps), events = [];
  comps.list.forEach(function (c) {
    if (!c.followers.length) return;
    var pts = c.kind === 'field' ? wmWorth(c, false, Object.keys(meadow[c.id] || {}).length) : wmWorth(c, false);
    wmOwners(c).forEach(function (seat) { s.scores[seat] += pts; });
    events.push({kind: c.kind, points: pts, owners: wmOwners(c), size: c.size});
  });
  return events;
}
// Draw the next tile that fits somewhere; tiles that fit nowhere are set aside.
function wmDraw(s) {
  while (s.deck.length) {
    var t = s.deck.pop();
    if (wmPlacements(s.tiles, t).length) { s.current = t; return true; }
    s.discarded.push(t);
  }
  s.current = null;
  return false;
}
function wmFinish(s, ctx) {
  s.phase = 'over';
  s.final = wmFinalScore(s);
  var best = Math.max.apply(null, s.scores);
  s.winners = s.scores.map(function (v, i) { return v === best ? i : -1; }).filter(function (i) { return i >= 0; });
  // The rules make a tie a shared win: every leader is a winner.
  return {state: s, turn: null, payouts: wmPayouts(ctx, s.winners),
          outcome: {kind: 'win', winner_ids: s.winners.map(function (w) { return ctx.players[w].id; })}};
}

const game = {
  newMatch(ctx) {
    var n = ctx.players.length;
    if (n < 2 || n > 5) throw new InvalidMove('two to five players');
    var deck = [];
    WM_TYPES.forEach(function (T, t) { for (var k = 0; k < T.count - (t === WM_START ? 1 : 0); k++) deck.push(t); });
    for (var i = deck.length - 1; i > 0; i--) { var j = Math.floor(ctx.random() * (i + 1)), x = deck[i]; deck[i] = deck[j]; deck[j] = x; }
    var s = {phase: 'play', tiles: [{t: WM_START, r: 0, x: WM_ORIGIN, y: WM_ORIGIN}], followers: [], deck: deck, discarded: [], current: null,
             turn: 0, scores: [], supply: [], last: null, final: null, winners: null, turn_no: 0};
    for (i = 0; i < n; i++) { s.scores.push(0); s.supply.push(WM_FOLLOWERS); }
    wmDraw(s);
    return {state: s, turn: [ctx.players[0].id]};
  },
  applyMove(state, playerId, move, ctx) {
    var seat = wmSeat(ctx, playerId);
    if (seat < 0) throw new InvalidMove('unknown player');
    if (state.phase === 'over') throw new InvalidMove('game over');
    if (state.turn !== seat) throw new InvalidMove('not your turn');
    move = move || {};
    var x = move.x, y = move.y, r = move.r, f = move.f === undefined ? null : move.f;
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(r) || r < 0 || r > 3) throw new InvalidMove('choose a place and a turn for the tile');
    if (x < 0 || x > 200 || y < 0 || y > 200) throw new InvalidMove('the tile does not fit there');
    var s = wmCopy(state);
    if (!wmFits(s.tiles, wmIndex(s.tiles), s.current, r, x, y)) throw new InvalidMove('the tile does not fit there');
    s.tiles.push({t: s.current, r: r, x: x, y: y});
    var i = s.tiles.length - 1;
    if (f !== null) {
      if (!Number.isInteger(f) || f < 0 || f >= wmFeatures(s.current).length) throw new InvalidMove('choose a spot on the tile you placed');
      if (s.supply[seat] < 1) throw new InvalidMove('you have no followers left');
      if (wmFreeSpots(s.tiles, s.followers, i).indexOf(f) < 0) throw new InvalidMove('that feature already has a follower');
      s.followers.push({seat: seat, x: x, y: y, f: f});
      s.supply[seat]--;
    }
    var events = [];
    wmScoreFinished(s, events);
    s.last = {seat: seat, x: x, y: y, t: s.current, r: r, f: f, events: events};
    s.turn_no++;
    s.turn = (seat + 1) % ctx.players.length;
    if (!wmDraw(s)) return wmFinish(s, ctx);
    return {state: s, turn: [ctx.players[s.turn].id]};
  },
  randomMove(state, playerId, ctx) {
    var spots = wmPlacements(state.tiles, state.current), p = spots[Math.floor(ctx.random() * spots.length)];
    var move = {x: p.x, y: p.y, r: p.r, f: null}, seat = wmSeat(ctx, playerId);
    if (state.supply[seat] > 0 && ctx.random() < 0.5) {
      var tiles = state.tiles.concat([{t: state.current, r: p.r, x: p.x, y: p.y}]);
      var free = wmFreeSpots(tiles, state.followers, tiles.length - 1);
      if (free.length) move.f = free[Math.floor(ctx.random() * free.length)];
    }
    return move;
  },
  computerMove(state, playerId, ctx) {
    return wmChoose(state, wmSeat(ctx, playerId), ctx);
  },
  viewFor(state, playerId, ctx) {
    // Everything is public except the order of the face-down deck.
    var v = wmCopy(state);
    v.deck = state.deck.length;
    v.me = playerId === null || playerId === undefined ? -1 : wmSeat(ctx, playerId);
    // The portal's result line reads one winner seat, or -1 for a shared win.
    v.winner = state.winners ? (state.winners.length === 1 ? state.winners[0] : -1) : null;
    return v;
  }
};

// ---- Computer player -------------------------------------------------------
// One ply: every place, turn and follower choice is scored by the points it
// earns now plus an estimate of what open features are worth to each seat.
function wmEstimate(c, cityDone, late) {
  if (c.kind === 'city') return (c.size + c.shields) * (c.open <= 1 ? 1.8 : c.open <= 3 ? 1.4 : 1.1);
  if (c.kind === 'road') return c.size * (c.open <= 1 ? 1 : 0.85);
  if (c.kind === 'cloister') return 1 + c.neighbours + c.open * (late ? 0.3 : 0.7);
  return 3 * (cityDone || 0) + (late ? 0 : 0.6);
}
function wmChoose(state, seat, ctx) {
  var n = state.scores.length, late = state.deck.length < 12, spots = wmPlacements(state.tiles, state.current);
  var hand = state.supply[seat] > 0, best = null;
  spots.forEach(function (p) {
    var tiles = state.tiles.concat([{t: state.current, r: p.r, x: p.x, y: p.y}]), i = tiles.length - 1;
    var comps = wmComponents(tiles, state.followers), meadow = wmMeadowCities(tiles, comps);
    // Points scored now (finished features) and the worth of open ones, per seat.
    var gain = [], est = [], o;
    for (o = 0; o < n; o++) { gain.push(0); est.push(0); }
    comps.list.forEach(function (c) {
      if (!c.followers.length) return;
      var owners = wmOwners(c);
      if (c.kind !== 'field' && c.open === 0) owners.forEach(function (w) { gain[w] += wmWorth(c, true); });
      else { var v = wmEstimate(c, Object.keys(meadow[c.id] || {}).length, late); owners.forEach(function (w) { est[w] += v; }); }
    });
    var score = function (g, e, left) {
      var other = 0, otherEst = 0;
      for (var q = 0; q < n; q++) if (q !== seat) { other = Math.max(other, g[q]); otherEst = Math.max(otherEst, e[q]); }
      // Followers in hand are worth keeping until late in the game.
      return g[seat] - 0.7 * other + e[seat] - 0.7 * otherEst + left * (late ? 0.3 : 2.2) + ctx.random() * 0.05;
    };
    var consider = function (f, value) { if (!best || value > best.value) best = {value: value, move: {x: p.x, y: p.y, r: p.r, f: f}}; };
    consider(null, score(gain, est, state.supply[seat]));
    if (!hand) return;
    wmFeatures(state.current).forEach(function (feat, k) {
      var c = comps.byNode[i * 10 + k];
      if (c.followers.length) return;
      var g = gain.slice(), e = est.slice();
      if (c.kind !== 'field' && c.open === 0) g[seat] += wmWorth(c, true);   // scores at once; the follower comes back
      else e[seat] += wmEstimate(c, Object.keys(meadow[c.id] || {}).length, late);
      var back = c.kind !== 'field' && c.open === 0 ? 1 : 0;
      consider(k, score(g, e, state.supply[seat] - 1 + back));
    });
  });
  return best.move;
}
