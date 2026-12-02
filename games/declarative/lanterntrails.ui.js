// Lantern Trails presentation. Pure JSON in, JSON scene out. The shared
// geometry (tiles, gates, ltPlace) is prepended by the builder from the
// server file, so the preview uses exactly the server's rules.
//
// Start: tap a square on the edge, then pick one of its gates in the tray.
// Play: pick a tile in the tray, turn it (↺ ↻ buttons, host tools, R /
// Shift+R), watch the glowing route preview on the board, then tap the
// glowing square (or drag the tile there, or press "Place tile").
var CELL = 90;
var BOARD_TOP = 170;
var PLAYER_KEYS = ['amber', 'jade', 'rose', 'sky', 'violet', 'lime', 'coral', 'pearl'];
var PLAYER_HEX = ['#ffb347', '#3fd6a0', '#ff6f91', '#5cc8ff', '#b18cff', '#c6f432', '#ff8a5c', '#efe9dc'];
var COLUMNS = 'ABCDEF';
var POINT_XY = [[30, 0], [60, 0], [90, 30], [90, 60], [60, 90], [30, 90], [0, 60], [0, 30]];
var OUTWARD = [[0, -1], [0, -1], [1, 0], [1, 0], [0, 1], [0, 1], [-1, 0], [-1, 0]];

function fill(text, values) {
  return String(text).replace(/\{(\w+)\}/g, function (match, key) { return values[key] === undefined ? match : String(values[key]); });
}
function squareName(sq) { return COLUMNS[sq % 6] + (Math.floor(sq / 6) + 1); }
function squareCenter(sq) { return {x: (sq % 6) * CELL + CELL / 2, y: Math.floor(sq / 6) * CELL + CELL / 2}; }
function onPerimeter(sq, point) {
  var r = Math.floor(sq / 6) + LT_STEP[point][0], c = sq % 6 + LT_STEP[point][1];
  return r < 0 || r > 5 || c < 0 || c > 5;
}
// Board coordinates of a lantern standing at position pos; lanterns on the
// outer edge stand a little outside the board, in the frame.
function lanternXY(pos) {
  var sq = Math.floor(pos / 8), p = pos % 8, base = POINT_XY[p];
  var x = (sq % 6) * CELL + base[0], y = Math.floor(sq / 6) * CELL + base[1];
  // Edge lanterns stand just outside the board, but never beyond the game
  // area (that would widen the page on a phone).
  if (onPerimeter(sq, p)) { x += OUTWARD[p][0] * 6; y += OUTWARD[p][1] * 6; }
  return {x: x, y: y};
}
function channelMidpoint(square, entry, exit) {
  var start = POINT_XY[entry], end = POINT_XY[exit];
  var d = (entry >> 1) === (exit >> 1) ? 22 : 34;
  // Midpoint of the same cubic curve drawn in the tile artwork.
  return {x: square % 6 * CELL + (start[0] + end[0]) / 2 - 0.375 * d * (OUTWARD[entry][0] + OUTWARD[exit][0]),
          y: Math.floor(square / 6) * CELL + (start[1] + end[1]) / 2 - 0.375 * d * (OUTWARD[entry][1] + OUTWARD[exit][1])};
}
// A channel's picture: one of eight shape classes, turned k quarter turns
// (the builder draws only the classes; pieces rotate them into place).
function pairShape(a, b) {
  var best = null;
  for (var k = 0; k < 4; k++) {
    var x = ((a - 2 * k) % 8 + 8) % 8, y = ((b - 2 * k) % 8 + 8) % 8;
    if (x > y) { var t = x; x = y; y = t; }
    if (best === null || x < best.x || (x === best.x && y < best.y)) best = {x: x, y: y, k: k};
  }
  return {key: '' + best.x + best.y, rotation: best.k * 90};
}
// The segments a lantern's trail covers: from its gate along the tiles to
// where it stands now. Each segment is [square, entry point, exit point].
function trailOf(board, gatePos, at) {
  var sq = Math.floor(gatePos / 8), point = gatePos % 8, out = [];
  for (var guard = 0; guard < 160; guard++) {
    if (sq * 8 + point === at || !board[sq]) break;
    var t = board[sq], exit = LT_TURNED[t[0]][t[1]][point];
    out.push([sq, point, exit]);
    if (sq * 8 + exit === at) break;
    var r = Math.floor(sq / 6) + LT_STEP[exit][0], c = sq % 6 + LT_STEP[exit][1];
    if (r < 0 || r > 5 || c < 0 || c > 5) break;
    sq = r * 6 + c; point = LT_ACROSS[exit];
  }
  return out;
}
// The same rule as the server: walking off the edge is allowed only when
// every tile and turn in the hand does it.
function optionsFor(view, seat) {
  var square = Math.floor(view.markers[seat].at / 8), all = [], safe = 0;
  (view.hand || []).forEach(function (tile) {
    for (var k = 0; k < 4; k++) {
      var r = ltPlace(view.board, view.markers, square, tile, k);
      var ok = r.markers[seat].out !== 'edge';
      if (ok) safe++;
      all.push({tile: tile, rotation: k, result: r, ok: ok});
    }
  });
  all.forEach(function (o) { o.legal = o.ok || safe === 0; });
  return {all: all, forced: safe === 0, square: square};
}
function gatesOfSquare(sq) {
  var out = [];
  for (var g = 0; g < 48; g++) if (Math.floor(ltGatePos(g) / 8) === sq) out.push(g);
  return out;
}
function gateFree(view, gate) {
  return view.gates.indexOf(gate) === -1;
}
function firstPlacement(options, seat) {
  return options.all.find(function (o) { return o.result.markers[seat].out === null; }) ||
    options.all.find(function (o) { return o.legal; });
}

var gameUI = {
  reduce: function (message, local) {
    var m = message.type === 'ui_event' ? message.state_changed : message;
    var S = Object.assign({}, SOURCE_STRINGS, m.strings || {});
    var view = m.view, event = message.type === 'ui_event' ? message.event : null;
    var players = m.players || [], n = view.markers.length;
    var colorName = function (seat) { return S['color_' + PLAYER_KEYS[seat]]; };
    var name = function (seat) {
      var p = players[seat];
      var label = fill(S.seat_name, {color: colorName(seat), name: p && p.name ? p.name : fill(S.player, {n: seat + 1})});
      // Your own seat says so everywhere it is named.
      return seat === m.my_player_index ? fill(S.you, {name: label}) : label;
    };
    var over = m.status === 'over' || view.phase === 'over';
    var acting = !over && m.status === 'ongoing' && view.cur !== null && m.acting_for_player_index === view.cur && !m.replay && view.me === view.cur;
    var key = view.phase + ':' + view.turn_no + ':' + view.cur + ':' + (view.hand || []).join(',');
    // Keep the chosen tile and its turn for this exact position, even across
    // a refresh message where the host briefly reports no acting seat.
    local = local && local.key === key ? local : {key: key, square: null, sel: null, turns: {}};
    var result = {}, hand = view.hand || [];
    var newLocal = function (patch) { local = Object.assign({}, local, patch); };
    var options = acting && view.phase === 'play' ? optionsFor(view, view.cur) : null;
    if (options && local.sel === null && hand.length) {
      var first = firstPlacement(options, view.cur);
      var turns = {};
      turns[first.tile] = first.rotation * 90;
      newLocal({sel: hand.indexOf(first.tile), turns: turns});
    }
    var selTile = local.sel === null ? null : hand[local.sel];
    var turnsOf = function (tile) { return local.turns[tile] || 0; };
    var quarter = function (deg) { return ((Math.round(deg / 90) % 4) + 4) % 4; };
    var chosen = function () {
      if (!options || selTile === null) return null;
      var k = quarter(turnsOf(selTile));
      return options.all.filter(function (o) { return o.tile === selTile && o.rotation === k; })[0];
    };
    var turnTile = function (tile, delta) {
      var turns = Object.assign({}, local.turns); turns[tile] = (turns[tile] || 0) + delta;
      newLocal({turns: turns, sel: hand.indexOf(tile)});
    };
    var place = function () {
      var o = chosen();
      if (o && o.legal) result.make_move = {tile: o.tile, rotation: o.rotation};
    };
    if (event && acting) {
      var match, id = event.type === 'drop' ? event.target_id : event.id;
      if (view.phase === 'start') {
        if (event.type === 'tap' && (match = /^edge-(\d+)$/.exec(event.id))) {
          var square = Number(match[1]);
          if (gatesOfSquare(square).some(function (g) { return gateFree(view, g); })) newLocal({square: square});
        } else if (event.type === 'tap' && local.square !== null && (match = /^gate-(\d+)$/.exec(event.id))) {
          var gate = Number(match[1]);
          if (gatesOfSquare(local.square).indexOf(gate) !== -1 && gateFree(view, gate)) result.make_move = {gate: gate};
        }
      } else if (view.phase === 'play') {
        match = /^hand-(\d+)$/.exec(event.id || event.piece_id || '');
        var heldTile = match ? Number(match[1]) : null;
        if (event.type === 'tap' && hand.indexOf(heldTile) !== -1) newLocal({sel: hand.indexOf(heldTile)});
        else if (event.type === 'rotate' && hand.indexOf(heldTile) !== -1) turnTile(heldTile, event.delta > 0 ? 90 : -90);
        else if (event.type === 'tap' && (id === 'rot-cw' || id === 'rot-ccw') && selTile !== null) turnTile(selTile, id === 'rot-cw' ? 90 : -90);
        else if (event.type === 'tap' && (id === 'place' || id === 'place-button')) place();
        else if (event.type === 'drop' && id === 'place' && heldTile === selTile) place();
      }
      selTile = local.sel === null ? null : hand[local.sel];
    }
    var pieces = [], targets = [], labels = [], controls = [];
    // Frame, river slabs and gate marks are one big picture.
    pieces.push({id: 'river', type: 'river', board: 'frame', position: {x: 300, y: 300}, z: 0, actions: [], aria_label: S.board_name});
    view.board.forEach(function (t, sq) {
      if (!t) return;
      pieces.push({id: 'tile-' + sq, type: 'tile', board: 'board', position: squareCenter(sq), asset: 'tile_' + t[0],
                   rotation: t[1] * 90, z: 1, actions: [], aria_label: fill(S.tile_at, {square: squareName(sq)})});
    });
    if (view.last && view.last.kind === 'tile') {
      pieces.push({id: 'last-glow', type: 'glow', board: 'board', position: squareCenter(view.last.square), z: 1.5,
                   actions: [], aria_label: fill(S.last_tile, {name: name(view.last.seat), square: squareName(view.last.square)})});
    }
    // Trails in each lantern's colour.
    view.markers.forEach(function (mk, seat) {
      if (!mk || view.gates[seat] === null) return;
      trailOf(view.board, ltGatePos(view.gates[seat]), mk.at).forEach(function (seg, i) {
        var shape = pairShape(seg[1], seg[2]);
        pieces.push({id: 'trail-' + seat + '-' + i, type: 'trail', board: 'board', position: squareCenter(seg[0]),
                     asset: 'trail_' + PLAYER_KEYS[seat] + '_' + shape.key, rotation: shape.rotation, z: 2 + seat * 0.01,
                     opacity: mk.out ? 0.45 : 1, actions: []});
      });
    });
    var winners = view.winners || [];
    view.markers.forEach(function (mk, seat) {
      if (!mk) return;
      var piece = {id: 'lantern-' + seat, type: 'lantern', board: 'board', position: lanternXY(mk.at), asset: 'lantern_' + PLAYER_KEYS[seat],
                   z: mk.out ? 3 : 4, actions: [], opacity: mk.out ? 0.5 : 1,
                   aria_label: fill(mk.out ? S.lantern_out : S.lantern_at, {name: name(seat), square: squareName(Math.floor(mk.at / 8))})};
      if (mk.out) piece.text = '✕';
      pieces.push(piece);
      if (winners.indexOf(seat) >= 0) {
        var ringAt = lanternXY(mk.at);
        ringAt = {x: Math.min(Math.max(ringAt.x, 8), 532), y: ringAt.y};
        pieces.push({id: 'win-' + seat, type: 'ring', board: 'board', position: ringAt, z: 5, actions: [],
                     aria_label: fill(S.winner_lantern, {name: name(seat)})});
      }
    });
    // Roster: one lantern per player with tiles in hand and the Dragon.
    for (var seat = 0; seat < n; seat++) {
      var x = 40 + seat * 70, mk = view.markers[seat], outNow = mk && mk.out;
      pieces.push({id: 'roster-' + seat, type: 'badge', board: 'hud', position: {x: x, y: 110}, asset: 'lantern_' + PLAYER_KEYS[seat],
                   z: 1, actions: [], opacity: outNow ? 0.35 : 1,
                   aria_label: fill(outNow ? S.roster_out : S.roster, {name: name(seat), count: view.hand_counts[seat]}) + (view.dragon === seat ? ' · ' + S.dragon : '')});
      labels.push({id: 'count-' + seat, text: outNow ? '✕' : String(view.hand_counts[seat]) + (view.dragon === seat ? '🐉' : ''),
                   x: x + 26, y: 100, font_size: 17, color: PLAYER_HEX[seat]});
      if (view.cur === seat && !over) pieces.push({id: 'roster-ring', type: 'ring', board: 'hud', position: {x: x, y: 110}, z: 2, actions: [], aria_label: fill(S.turn_of, {name: name(seat)})});
    }
    var hint = '';
    if (acting && view.phase === 'start') {
      for (var sq = 0; sq < 36; sq++) {
        var row = Math.floor(sq / 6), col = sq % 6;
        if (row > 0 && row < 5 && col > 0 && col < 5) continue;
        var free = gatesOfSquare(sq).some(function (g) { return gateFree(view, g); });
        if (!free) continue;
        targets.push({id: 'edge-' + sq, board: 'board', position: {cell: String(sq)}, asset: local.square === sq ? 'pick_on' : 'pick',
                      aria_label: fill(S.start_square, {square: squareName(sq)})});
      }
      if (local.square !== null) {
        var gates = gatesOfSquare(local.square).filter(function (g) { return gateFree(view, g); });
        // Pickers sit on the empty middle of the board (big enough to tap on
        // a phone), each showing which side of the square its gate is on.
        var spacing = 124, x0 = 270 - (gates.length - 1) * spacing / 2;
        gates.forEach(function (g, i) {
          var p = ltGatePos(g) % 8, at = {x: x0 + i * spacing, y: 270};
          pieces.push({id: 'gatepick-' + g, type: 'gatepick', board: 'board', position: at, asset: 'gatepick_' + (p & 1),
                       rotation: (p >> 1) * 90, z: 6, actions: []});
          targets.push({id: 'gate-' + g, board: 'board', position: at, asset: 'frame',
                        hit_area: {x: -56, y: -56, width: 112, height: 112}, aria_label: fill(S.gate_label, {square: squareName(local.square), side: S['side_' + p]})});
          pieces.push({id: 'ghost-gate-' + g, type: 'lantern', board: 'board', position: lanternXY(ltGatePos(g)), asset: 'lantern_' + PLAYER_KEYS[view.cur],
                       opacity: 0.6, z: 4, actions: [], text: String(i + 1), aria_label: fill(S.gate_label, {square: squareName(local.square), side: S['side_' + p]})});
          // Above the picker, not on it (text on top would swallow the tap).
          labels.push({id: 'gate-num-' + i, text: String(i + 1), x: 30 + at.x - 6, y: BOARD_TOP + at.y - 80, font_size: 22, color: '#fff1c4'});
        });
        hint = fill(S.hint_gate, {square: squareName(local.square)});
      } else hint = S.hint_square;
    }
    // The tray: tiles in hand (only the viewer's own).
    var tileXs = [178, 300, 422];
    var o = chosen();
    hand.forEach(function (tile, i) {
      var mine = acting && view.phase === 'play', selected = mine && tile === selTile;
      var piece = {id: 'hand-' + tile, type: 'hand_tile', board: 'tray', position: {x: tileXs[i], y: 77}, asset: 'tile_' + tile,
                   rotation: turnsOf(tile), z: 2, selected: selected, actions: mine ? ['tap', 'rotate'] : [],
                   aria_label: fill(S.hand_tile, {n: i + 1})};
      if (selected && o.legal) {
        piece.actions.push('move');
        piece.move_targets = ['place'];
      }
      pieces.push(piece);
    });
    if (o) {
      var sqr = options.square, me = view.cur;
      var ghost = {id: 'ghost', type: 'tile', board: 'board', position: squareCenter(sqr), asset: 'tile_' + o.tile,
                   rotation: turnsOf(o.tile), z: 3, opacity: o.ok ? 0.92 : 0.6, actions: [], aria_label: fill(S.ghost, {square: squareName(sqr)})};
      pieces.push(ghost);
      // Route preview: the selected tile's effect on my lantern.
      var mine2 = o.result.markers[me], route = trailOf(o.result.board, view.markers[me].at, mine2.at);
      route.forEach(function (seg, i) {
        // A fresh id per shape, so a re-turned tile redraws its route instead
        // of spinning the old one.
        var shape2 = pairShape(seg[1], seg[2]);
        pieces.push({id: 'route-' + i + '-' + seg[0] + '-' + seg[1] + seg[2], type: 'trail', board: 'board', position: squareCenter(seg[0]),
                     asset: 'route_ok_' + shape2.key, rotation: shape2.rotation, z: 3.5, opacity: mine2.out ? 0.58 : 1, actions: []});
      });
      // Mark any preview that eliminates the acting lantern, even if legal.
      if (mine2.out) pieces.push({id: 'ghost-x', type: 'danger', board: 'board', position: squareCenter(sqr), text: '✕', z: 3.6, actions: []});
      var knocked = [];
      o.result.markers.forEach(function (mk4, s4) { if (s4 !== me && mk4 && mk4.out && !view.markers[s4].out) knocked.push(colorName(s4)); });
      if (!o.ok) hint = options.forced ? S.hint_forced : S.hint_bad;
      else if (mine2.out === 'collision') hint = S.hint_collide;
      else if (knocked.length) hint = fill(S.hint_knock, {names: knocked.join(', ')});
      else hint = S.hint_play;
      targets.push({id: 'rot-ccw', board: 'tray', position: {x: 54, y: 77}, asset: 'rot_ccw', hit_area: {x: -46, y: -46, width: 92, height: 92}, aria_label: S.rotate_ccw});
      targets.push({id: 'rot-cw', board: 'tray', position: {x: 546, y: 77}, asset: 'rot_cw', hit_area: {x: -46, y: -46, width: 92, height: 92}, aria_label: S.rotate_cw});
      if (o.legal) targets.push({id: 'place', board: 'board', position: {cell: String(sqr)}, asset: 'place_frame', aria_label: fill(S.place_here, {square: squareName(sqr)})});
      controls.push({id: 'place-button', kind: 'button', label: S.place_button, disabled: !o.legal});
    }
    var status;
    if (over) {
      status = winners.length === 1 ? fill(S.wins, {name: name(winners[0])})
        : fill(S.tie, {names: winners.map(function (w) { return colorName(w); }).join(' & ')});
      if (winners.length > 1) hint = view.markers.every(function (marker) { return marker.out; }) ? S.tie_eliminated : S.tie_survivors;
    } else if (view.phase === 'start') status = acting ? fill(S.start_turn, {name: name(view.cur)}) : fill(S.waiting_gate, {name: name(view.cur)});
    else status = acting ? fill(S.play_turn, {name: name(view.cur)}) : fill(S.waiting, {name: name(view.cur)});
    if (!acting && !over && view.me >= 0 && view.markers[view.me] && view.markers[view.me].out) hint = S.you_out;
    labels.push({id: 'status', text: status, x: 16, y: 8, font_size: 21, color: over && winners.length === 1 ? PLAYER_HEX[winners[0]] : '#f6efe0'});
    if (hint) labels.push({id: 'hint', text: hint, x: 16, y: 36, font_size: 18, color: o && o.result.markers[view.cur].out ? '#ff9ea9' : '#ffd98a'});
    if (view.last) {
      var last = view.last;
      var lastSquare = last.kind === 'gate' ? Math.floor(ltGatePos(last.gate) / 8) : last.square;
      var summary = fill(last.kind === 'gate' ? S.last_gate : S.last_tile, {name: colorName(last.seat), square: squareName(lastSquare)});
      if (last.kind === 'tile') {
        var out = last.moved.filter(function (move) { return view.markers[move.seat].out; })
          .map(function (move) { return colorName(move.seat); });
        if (out.length) summary = fill(S.last_out, {names: out.join(', ')});
      }
      labels.push({id: 'last', text: summary, x: 16, y: 61, font_size: 16, color: '#b9d0e0'});
    }
    labels.push({id: 'pile', text: fill(S.pile, {count: view.pile}), x: 16, y: 869, font_size: 15, color: '#9fb7c9'});
    result.scene = {pieces: pieces, targets: targets, labels: labels, controls: controls, paths: []};
    // Keep the placed choice until the new position arrives (the key then
    // changes), so the board does not flash another tile while the move is sent.
    result.local_state = local;
    return result;
  },
  getLastMoveAnimations: function (view) {
    if (!view.last || view.last.kind !== 'tile') return [];
    return view.last.moved.filter(function (move) { return move.steps.length > 1; }).map(function (move) {
      var points = [lanternXY(move.steps[0])];
      for (var i = 1; i < move.steps.length; i++) {
        var previous = move.steps[i - 1], square = Math.floor(previous / 8), tile = view.board[square];
        var entry = previous % 8, exit = LT_TURNED[tile[0]][tile[1]][entry];
        points.push(channelMidpoint(square, entry, exit), lanternXY(move.steps[i]));
      }
      var stride = Math.max(1, Math.ceil((points.length - 1) / 63));
      var path = points.filter(function (_, i) { return i % stride === 0 || i === points.length - 1; });
      return {piece_id: 'lantern-' + move.seat, duration_ms: Math.min(2400, 700 + 180 * (move.steps.length - 1)),
              path: path.map(function (position) { return {board: 'board', position: position}; })};
    });
  }
};
