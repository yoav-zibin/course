// Walled Meadows presentation. Pure JSON in, JSON scene out. The shared rules
// (tiles, placements, features) are prepended by the builder from the server
// file, so highlights and spots use exactly the server's rules.
//
// Layout (600 wide): status and score line; the map, scaled so every tile and
// open square fits, down to 44-unit tiles; a larger map shows a window with
// ◀ ▶ ▲ ▼ arrows in a margin around it (nothing on the map is ever drawn too
// small for a phone); a toolbar with a large preview of the tile in hand, its
// follower spots, and ↺ ✓ ↻ buttons.
// Turn: tap a glowing square (the tile appears there, turned to fit), turn it
// with ↺ ↻ (only turns that fit), tap a spot for a follower or "No follower",
// then ✓.
var PLAYER_KEYS = ['amber', 'jade', 'rose', 'sky', 'violet'];
var PLAYER_HEX = ['#ffb347', '#3fd6a0', '#ff6f91', '#5cc8ff', '#c49bff'];
var MAP = {x: 0, y: 96, width: 600, height: 520};
var TOOLS_Y = 616, PREVIEW = {x: 18, y: 6, size: 196};
var MIN_CELL = 44, WIN_CELL = 48, WIN_MARGIN = 52, FOLLOWER_SCALE = 1.2;

function fill(text, values) {
  return String(text).replace(/\{(\w+)\}/g, function (match, key) { return values[key] === undefined ? match : String(values[key]); });
}
function where(x, y) {
  x -= WM_ORIGIN; y -= WM_ORIGIN;   // relative to the start tile
  return (y ? Math.abs(y) + (y < 0 ? '↑' : '↓') : '') + (x ? Math.abs(x) + (x < 0 ? '←' : '→') : '') || '•';
}
// Board coordinates are in the id, so a move's values name its square.
function cellId(x, y) { return 'cell-' + x + '-' + y; }
// The next turn that fits, stepping one way (dir 1 clockwise, -1 counter).
function nextTurn(r, dir, fits) {
  for (var k = 1; k <= 4; k++) { var r2 = ((r + dir * k) % 4 + 4) % 4; if (fits.indexOf(r2) >= 0) return r2; }
  return r;
}

var gameUI = {
  reduce: function (message, local) {
    var m = message.type === 'ui_event' ? message.state_changed : message;
    var S = Object.assign({}, SOURCE_STRINGS, m.strings || {});
    var view = m.view, event = message.type === 'ui_event' ? message.event : null;
    var players = m.players || [], n = view.scores.length;
    var colorName = function (seat) { return S['color_' + PLAYER_KEYS[seat]]; };
    var name = function (seat) {
      var p = players[seat];
      var label = fill(S.seat_name, {color: colorName(seat), name: p && p.name ? p.name : fill(S.player, {n: seat + 1})});
      // Your own seat says so everywhere it is named.
      return seat === m.my_player_index ? fill(S.you, {name: label}) : label;
    };
    var kindName = function (k) { return S['kind_' + k]; };
    var over = m.status === 'over' || view.phase === 'over';
    var acting = !over && m.status === 'ongoing' && !m.replay && m.acting_for_player_index === view.turn && view.me === view.turn;
    var key = view.turn_no + ':' + view.tiles.length;
    // The map window (wx, wy) is kept across turns; everything else is per turn.
    local = local && local.key === key ? local : {key: key, x: null, y: null, r: 0, f: null, wx: local ? local.wx : null, wy: local ? local.wy : null,
                                                  seen: local ? local.seen : -1};
    var result = {};
    var newLocal = function (patch) { local = Object.assign({}, local, patch); };
    var t = view.current;
    var spots = acting && t !== null ? wmPlacements(view.tiles, t) : [];
    var cells = {}, cellList = [];
    spots.forEach(function (p) {
      var k = wmKey(p.x, p.y);
      if (!cells[k]) { cells[k] = []; cellList.push({x: p.x, y: p.y}); }
      cells[k].push(p.r);
    });
    var chosen = local.x !== null ? cells[wmKey(local.x, local.y)] : null;
    var hand = view.supply[view.turn] > 0;
    var freeNow = function () {
      if (!chosen) return [];
      var tiles = view.tiles.concat([{t: t, r: local.r, x: local.x, y: local.y}]);
      return hand ? wmFreeSpots(tiles, view.followers, tiles.length - 1) : [];
    };
    if (event && acting) {
      var id = event.type === 'drop' ? event.target_id : event.id, match;
      if (event.type === 'tap' && (match = /^cell-(\d+)-(\d+)$/.exec(id))) {
        var cx = Number(match[1]), cy = Number(match[2]), rs = cells[wmKey(cx, cy)];
        if (rs) {
          newLocal({x: cx, y: cy, r: rs.indexOf(local.r) >= 0 ? local.r : rs[0], f: null});
          chosen = rs;
        }
      } else if (chosen && event.type === 'rotate') {
        // Only turns that fit: step to the next one in that direction.
        newLocal({r: nextTurn(local.r, event.delta > 0 ? 1 : -1, chosen), f: null});
      // Button ids name the square and the turn or spot they lead to (e.g. rot-cw-101-99-2).
      } else if (chosen && (event.type === 'tap' || event.type === 'drop') && (match = /^rot-c?cw-(?:\d+-\d+-)?(\d)$/.exec(id))) {
        // The ↺ ↻ buttons are named after the turn they lead to.
        if (chosen.indexOf(Number(match[1])) >= 0) newLocal({r: Number(match[1]), f: null});
      } else if (chosen && (event.type === 'tap' || event.type === 'drop') && (match = /^spot-(?:\d+-\d+-)?(\d)$/.exec(id))) {
        var fk = Number(match[1]);
        if (freeNow().indexOf(fk) >= 0) newLocal({f: local.f === fk ? null : fk});
      } else if (chosen && (event.type === 'tap' || event.type === 'drop') && id === 'no-follower') {
        newLocal({f: null});
      } else if (chosen && (event.type === 'tap' || event.type === 'drop') && (id === 'place' || id === 'place-button')) {
        result.make_move = {x: local.x, y: local.y, r: local.r, f: local.f};
      }
    }
    var pieces = [], targets = [], labels = [], controls = [], paths = [];

    // ---- map: every tile and open square fits, or a window onto it ----
    var xs = view.tiles.map(function (tl) { return tl.x; }), ys = view.tiles.map(function (tl) { return tl.y; });
    var minX = Math.min.apply(null, xs) - 1, maxX = Math.max.apply(null, xs) + 1, minY = Math.min.apply(null, ys) - 1, maxY = Math.max.apply(null, ys) + 1;
    var cols = maxX - minX + 1, rows = maxY - minY + 1;
    var cell = Math.min(112, Math.floor(MAP.width / cols), Math.floor(MAP.height / rows)), ox, oy, win = null;
    if (cell >= MIN_CELL) {
      ox = (MAP.width - cols * cell) / 2 - minX * cell; oy = (MAP.height - rows * cell) / 2 - minY * cell;
    } else {
      cell = WIN_CELL;
      var wc = Math.floor((MAP.width - 2 * WIN_MARGIN) / cell), wr = Math.floor((MAP.height - 2 * WIN_MARGIN) / cell);
      var clampX = function (v) { return Math.max(minX, Math.min(maxX - wc + 1, v)); }, clampY = function (v) { return Math.max(minY, Math.min(maxY - wr + 1, v)); };
      var wx = local.wx === null ? Math.round(WM_ORIGIN - wc / 2) : local.wx, wy = local.wy === null ? Math.round(WM_ORIGIN - wr / 2) : local.wy;
      // A new tile on the map that the window does not show: bring it into view.
      if (view.last && local.seen !== view.turn_no && (view.last.x < wx || view.last.x >= wx + wc || view.last.y < wy || view.last.y >= wy + wr)) {
        wx = view.last.x - Math.floor(wc / 2); wy = view.last.y - Math.floor(wr / 2);
      }
      // The chosen square (perhaps picked from an edge marker) is always shown.
      if (local.x !== null && (local.x < wx || local.x >= wx + wc || local.y < wy || local.y >= wy + wr)) {
        wx = local.x - Math.floor(wc / 2); wy = local.y - Math.floor(wr / 2);
      }
      wx = clampX(wx); wy = clampY(wy);
      if (event && event.type === 'tap' && /^pan-/.test(event.id)) {
        var step = event.id === 'pan-left' ? [-3, 0] : event.id === 'pan-right' ? [3, 0] : event.id === 'pan-up' ? [0, -3] : [0, 3];
        wx = clampX(wx + step[0]); wy = clampY(wy + step[1]);
      }
      newLocal({wx: wx, wy: wy});
      win = {x0: wx, y0: wy, x1: wx + wc - 1, y1: wy + wr - 1};
      ox = (MAP.width - wc * cell) / 2 - wx * cell; oy = (MAP.height - wr * cell) / 2 - wy * cell;
    }
    newLocal({seen: view.turn_no});
    var shows = function (x, y) { return !win || x >= win.x0 && x <= win.x1 && y >= win.y0 && y <= win.y1; };
    var at = function (x, y) { return {x: ox + x * cell + cell / 2, y: oy + y * cell + cell / 2}; };
    var spotAt = function (x, y, a, r) {
      var p = wmTurn(a, r);
      return {x: ox + x * cell + p[0] * cell / 100, y: oy + y * cell + p[1] * cell / 100};
    };
    var tilePiece = function (id, tl, extra) {
      var piece = {id: id, type: 'tile', board: 'map', position: at(tl.x, tl.y), rotation: tl.r * 90, scale: cell / 100,
                   asset: 'tile_' + WM_TYPES[tl.t].n, z: 1, actions: [], aria_label: fill(S.tile_label, {where: where(tl.x, tl.y)})};
      return Object.assign(piece, extra || {});
    };
    view.tiles.forEach(function (tl, i) { if (shows(tl.x, tl.y)) pieces.push(tilePiece('tile-' + i, tl)); });
    var meepleScale = FOLLOWER_SCALE;
    view.followers.forEach(function (fl, i) {
      if (!shows(fl.x, fl.y)) return;
      var tl = view.tiles[wmIndex(view.tiles)[wmKey(fl.x, fl.y)]], f = wmFeatures(tl.t)[fl.f];
      pieces.push({id: 'follower-' + fl.seat + '-' + fl.x + '-' + fl.y, type: 'follower', board: 'map', position: spotAt(fl.x, fl.y, f.a, tl.r),
                   asset: 'follower_' + PLAYER_KEYS[fl.seat], scale: meepleScale, z: 4, actions: [],
                   aria_label: fill(S.follower_of, {name: name(fl.seat), kind: kindName(f.kind)})});
    });
    if (view.last && shows(view.last.x, view.last.y)) {
      pieces.push({id: 'last', type: 'frame', board: 'map', position: at(view.last.x, view.last.y), scale: cell / 100, z: 3, actions: [],
                   asset: 'frame_' + PLAYER_KEYS[view.last.seat], aria_label: fill(S.last_tile, {name: name(view.last.seat)})});
    }
    if (acting) {
      cellList.forEach(function (c) {
        if (local.x === c.x && local.y === c.y || !shows(c.x, c.y)) return;
        targets.push({id: cellId(c.x, c.y), board: 'map', position: at(c.x, c.y), asset: 'open',
                      hit_area: {x: -cell / 2, y: -cell / 2, width: cell, height: cell}, aria_label: fill(S.place_here, {where: where(c.x, c.y)})});
      });
      if (chosen && shows(local.x, local.y)) {
        var ghost = {t: t, r: local.r, x: local.x, y: local.y};
        // The ghost uses the id the placed tile will get, so placing does not jump.
        pieces.push(tilePiece('tile-' + view.tiles.length, ghost, {z: 2, opacity: 0.92}));
        pieces.push({id: 'ghost-frame', type: 'frame', board: 'map', position: at(local.x, local.y), scale: cell / 100, z: 3, actions: [],
                     asset: 'frame_ok', aria_label: S.your_tile_here});
        if (local.f !== null) {
          var gf = wmFeatures(t)[local.f];
          pieces.push({id: 'follower-' + view.turn + '-' + local.x + '-' + local.y, type: 'follower', board: 'map',
                       position: spotAt(local.x, local.y, gf.a, local.r), asset: 'follower_' + PLAYER_KEYS[view.turn], scale: meepleScale,
                       z: 4, opacity: 0.85, actions: [], aria_label: fill(S.follower_of, {name: name(view.turn), kind: kindName(gf.kind)})});
        }
      }
    }

    if (win) {
      var more = {left: win.x0 > minX, right: win.x1 < maxX, up: win.y0 > minY, down: win.y1 < maxY};
      var spotsOut = cellList.filter(function (c) { return !shows(c.x, c.y); }).length;
      [['pan-left', 26, MAP.height / 2, more.left, S.pan_left], ['pan-right', 574, MAP.height / 2, more.right, S.pan_right],
       ['pan-up', 300, 26, more.up, S.pan_up], ['pan-down', 300, MAP.height - 26, more.down, S.pan_down]].forEach(function (a) {
        // The host disables every target once the game is over, so no arrows then.
        if (a[3] && !over) targets.push({id: a[0], board: 'map', position: {x: a[1], y: a[2]}, asset: a[0].replace('-', '_'),
                                hit_area: {x: -24, y: -24, width: 48, height: 48}, aria_label: a[4]});
      });
      // Each open square outside the window gets a marker on that edge of the
      // margin: tapping it picks the square and moves the window there.
      var arrows = [[26, MAP.height / 2], [574, MAP.height / 2], [300, 26], [300, MAP.height - 26]];
      if (acting) cellList.forEach(function (c) {
        if (shows(c.x, c.y)) return;
        var p = at(c.x, c.y), mx = Math.max(20, Math.min(580, p.x)), my = Math.max(20, Math.min(MAP.height - 20, p.y));
        if (mx > 20 && mx < 580 && my > 20 && my < MAP.height - 20) mx = p.x < 300 ? 20 : 580;   // never inside the window
        arrows.forEach(function (a) {
          if (Math.abs(a[0] - mx) < 44 && Math.abs(a[1] - my) < 44) { if (a[1] === MAP.height / 2) my += my <= a[1] ? -48 : 48; else mx += mx <= a[0] ? -48 : 48; }
        });
        targets.push({id: cellId(c.x, c.y), board: 'map', position: {x: mx, y: my}, asset: 'marker',
                      hit_area: {x: -18, y: -18, width: 36, height: 36}, aria_label: fill(S.place_here, {where: where(c.x, c.y)})});
      });
      if (acting && spotsOut) labels.push({id: 'spots-out', text: fill(S.spots_out, {count: spotsOut}), x: 14, y: MAP.y + MAP.height - 22, font_size: 14, color: '#ffe08a'});
    }

    // ---- toolbar: the tile in hand, large, with its follower spots ----
    if (!over && t !== null) {
      var pr = chosen ? local.r : 0, pc = {x: PREVIEW.x + PREVIEW.size / 2, y: PREVIEW.y + PREVIEW.size / 2};
      pieces.push({id: 'hand', type: 'tile', board: 'tools', position: pc, rotation: pr * 90, scale: PREVIEW.size / 100,
                   asset: 'tile_' + WM_TYPES[t].n, z: 1, actions: chosen ? ['rotate'] : [],
                   aria_label: fill(acting ? S.your_tile : S.their_tile, {name: name(view.turn)})});
      if (acting && chosen) {
        var free = freeNow(), feats = wmFeatures(t);
        free.forEach(function (k) {
          var p = wmTurn(feats[k].a, pr), sp = {x: PREVIEW.x + p[0] * PREVIEW.size / 100, y: PREVIEW.y + p[1] * PREVIEW.size / 100};
          targets.push({id: 'spot-' + local.x + '-' + local.y + '-' + k, board: 'tools', position: sp, asset: local.f === k ? 'spot_on' : 'spot',
                        hit_area: {x: -21, y: -21, width: 42, height: 42}, aria_label: fill(S.spot_label, {kind: kindName(feats[k].kind)})});
        });
        if (local.f !== null) {
          var lp = wmTurn(feats[local.f].a, pr);
          pieces.push({id: 'hand-follower', type: 'follower', board: 'tools', position: {x: PREVIEW.x + lp[0] * PREVIEW.size / 100, y: PREVIEW.y + lp[1] * PREVIEW.size / 100},
                       asset: 'follower_' + PLAYER_KEYS[view.turn], z: 3, actions: [], aria_label: S.your_follower});
        }
        targets.push({id: 'rot-ccw-' + local.x + '-' + local.y + '-' + nextTurn(local.r, -1, chosen), board: 'tools', position: {x: 300, y: 52}, asset: 'rot_ccw', hit_area: {x: -36, y: -36, width: 72, height: 72}, aria_label: S.rotate_ccw});
        targets.push({id: 'place', board: 'tools', position: {x: 400, y: 52}, asset: 'place_ok', hit_area: {x: -36, y: -36, width: 72, height: 72}, aria_label: S.place_label});
        targets.push({id: 'rot-cw-' + local.x + '-' + local.y + '-' + nextTurn(local.r, 1, chosen), board: 'tools', position: {x: 500, y: 52}, asset: 'rot_cw', hit_area: {x: -36, y: -36, width: 72, height: 72}, aria_label: S.rotate_cw});
        // Kept left of x 460: the portal's floating menu sits in the bottom-right corner on phones.
        targets.push({id: 'no-follower', board: 'tools', position: {x: 350, y: 138}, color: local.f === null ? '#e9c46a' : '#6b5a3c',
                      label: hand ? S.no_follower : S.none_left, hit_area: {x: -100, y: -26, width: 200, height: 52}, aria_label: hand ? S.no_follower : S.none_left});
        controls.push({id: 'place-button', kind: 'button', label: S.place_label});
      }
    }

    // ---- status, scores ----
    var status, hint = '';
    if (over) {
      status = view.winners.length === 1 ? fill(S.wins, {name: name(view.winners[0]), score: view.scores[view.winners[0]]})
        : fill(S.tie, {names: view.winners.map(colorName).join(' & '), score: view.scores[view.winners[0]]});
      hint = S.hint_over;
    } else if (acting) {
      status = fill(S.your_turn, {name: name(view.turn)});
      hint = !chosen ? S.hint_cell : hand ? S.hint_spot : S.hint_none_left;
    } else status = fill(S.waiting, {name: name(view.turn)});
    if (!hint && view.last && view.last.events.length) {
      var e = view.last.events[0];
      hint = fill(S.scored, {names: e.owners.map(colorName).join(' & '), points: e.points, kind: kindName(e.kind)});
    }
    labels.push({id: 'status', text: status, x: 14, y: 6, font_size: 20,
                 color: over ? (view.winners.length === 1 ? PLAYER_HEX[view.winners[0]] : '#f6efe0') : PLAYER_HEX[view.turn]});
    if (hint) labels.push({id: 'hint', text: hint, x: 14, y: 36, font_size: 15, color: '#ffd98a'});
    var slot = 600 / n;
    for (var seat = 0; seat < n; seat++) {
      var nm = seat === m.my_player_index ? fill(S.you, {name: colorName(seat)}) : colorName(seat);
      labels.push({id: 'score-' + seat, text: fill(S.score_chip, {name: nm, score: view.scores[seat], left: view.supply[seat]}),
                   x: 10 + seat * slot, y: 64, font_size: n > 3 ? 13 : 15, color: PLAYER_HEX[seat]});
    }
    if (!over) labels.push({id: 'deck', text: fill(S.deck_left, {count: view.deck}), x: 240, y: TOOLS_Y + 184, font_size: 14, color: '#c9d4e0'});
    else {
      // End: what each player earned in the final count, by feature.
      for (var s2 = 0; s2 < n; s2++) {
        var sums = {city: 0, road: 0, cloister: 0, field: 0};
        (view.final || []).forEach(function (ev) { if (ev.owners.indexOf(s2) >= 0) sums[ev.kind] += ev.points; });
        labels.push({id: 'final-' + s2, text: fill(S.final_line, {name: name(s2), score: view.scores[s2], city: sums.city, road: sums.road,
                                                                  cloister: sums.cloister, field: sums.field}),
                     x: 14, y: TOOLS_Y + 14 + s2 * 38, font_size: 15, color: PLAYER_HEX[s2]});
      }
    }
    var offered = {};
    targets.forEach(function (tg) { offered[tg.id] = true; });
    pieces.forEach(function (p) {
      // While the tile in hand is selected (host rotate tool), the host only
      // enables listed targets: keep the follower spots and buttons usable.
      if (p.actions && p.actions.indexOf('rotate') >= 0) p.move_targets = targets.map(function (tg) { return tg.id; })
        .filter(function (tg) { return /^rot-/.test(tg) || tg === 'place' || tg === 'no-follower' || /^spot-/.test(tg); });
    });
    result.scene = {pieces: pieces, targets: targets, labels: labels, controls: controls, paths: paths};
    result.local_state = local;
    return result;
  }
};
