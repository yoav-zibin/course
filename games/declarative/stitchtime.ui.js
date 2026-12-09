// Patch geometry and authoritative placement checks are prepended by the builder.
var CELL = 46, QUILT_X = 27, QUILT_Y = 323;
var SEAT_HEX = ['#ffb347', '#3fd6a0'];
var TRACK_Y = 111;

function fill(text, values) {
  return String(text).replace(/\{(\w+)\}/g, function (match, key) {
    return values[key] === undefined ? match : String(values[key]);
  });
}
function trackX(pos) { return 25 + 418 * pos / ST_END; }
function squareName(x, y) { return String.fromCharCode(65 + x) + (y + 1); }

function eachAnchor(p, o, visit) {
  var shape = stShape(p, o);
  for (var y = 0; y + shape.h <= 9; y++) {
    for (var x = 0; x + shape.w <= 9; x++) {
      if (visit(x, y)) return true;
    }
  }
  return false;
}
function canFitPatch(quilt, p) {
  for (var o = 0; o < 8; o++) {
    if (eachAnchor(p, o, function (x, y) { return stFits(quilt, p, o, x, y); })) return true;
  }
  return false;
}

var gameUI = {
  reduce: function (message, local) {
    var m = message.type === 'ui_event' ? message.state_changed : message;
    var event = message.type === 'ui_event' ? message.event : null;
    var S = Object.assign({}, SOURCE_STRINGS, m.strings || {});
    var view = m.view, turn = view.turn;
    var scored = view.phase === 'over';
    var ended = scored || m.status === 'over';
    var acting = !ended && !m.replay && m.status === 'ongoing' && turn >= 0 &&
                 m.acting_for_player_index === turn && view.me === turn;
    var me = view.me >= 0 ? view.me : (turn === 1 ? 1 : 0);
    var ownSeat = acting ? turn : me;
    var colors = [S.amber, S.jade];
    var key = [view.turn_no, turn, ownSeat, acting].join(':');
    if (!local || local.key !== key) local = {key: key, pick: null, o: 0, x: 0, y: 0, rival: false};
    var setLocal = function (patch) { local = Object.assign({}, local, patch); };
    var result = {};
    var quilt = view.quilts[ownSeat];
    var leathering = acting && view.pending[turn] > 0;
    var options = stOptions(view).map(function (p) {
      var def = ST_PATCHES[p];
      var reason = view.buttons[ownSeat] < def.cost ? 'too_costly' :
                   acting && !leathering && !canFitPatch(quilt, p) ? 'no_room' : null;
      return {p: p, def: def, reason: reason};
    });

    if (event && !ended && event.type === 'tap' && event.id === 'rival') setLocal({rival: !local.rival});
    else if (event && acting && !local.rival) {
      var id = event.type === 'drop' ? event.target_id : event.id;
      var tap = event.type === 'tap', match;
      if (leathering) {
        if (tap && (match = /^leather-(\d+)$/.exec(id)) && quilt[Number(match[1])] < 0) {
          result.make_move = {leather: Number(match[1])};
        }
      } else if (tap && (match = /^buy-(\d)$/.exec(id))) {
        var k = Number(match[1]), offer = options[k];
        if (local.pick === k) setLocal({pick: null});
        else if (offer && !offer.reason) {
          var spot = stBest(quilt, offer.p);
          setLocal({pick: k, o: spot.o, x: spot.x, y: spot.y});
        }
      } else if (local.pick === null) {
        if (tap && id === 'advance') result.make_move = {advance: true};
      } else {
        var patch = options[local.pick].p;
        var orient = function (o) {
          var x = local.x, y = local.y, best = null;
          eachAnchor(patch, o, function (xx, yy) {
            var distance = Math.abs(xx - x) + Math.abs(yy - y);
            if ((!best || distance < best.distance) && stFits(quilt, patch, o, xx, yy)) {
              best = {x: xx, y: yy, distance: distance};
            }
            return distance === 0 && best !== null && best.distance === 0;
          });
          var shape = stShape(patch, o);
          setLocal({o: o, x: best ? best.x : Math.min(x, 9 - shape.w), y: best ? best.y : Math.min(y, 9 - shape.h)});
        };
        if ((tap || event.type === 'drop') && (id === 'rot-cw' || id === 'rot-ccw') ||
            event.type === 'rotate' && id === 'mypatch') {
          var delta = id === 'rot-cw' || event.delta > 0 ? 1 : -1;
          orient((local.o >= 4 ? 4 : 0) + (local.o % 4 + delta + 4) % 4);
        } else if ((tap || event.type === 'drop') && id === 'mirror' || event.type === 'flip' && id === 'mypatch') {
          orient((local.o + 4) % 8);
        } else if (tap && (match = /^cell-(\d+)$/.exec(id))) {
          var cell = Number(match[1]), x = cell % 9, y = Math.floor(cell / 9);
          if (stFits(quilt, patch, local.o, x, y)) setLocal({x: x, y: y});
        } else if ((tap || event.type === 'drop') && id === 'place' && stFits(quilt, patch, local.o, local.x, local.y)) {
          result.make_move = {buy: local.pick, o: local.o, x: local.x, y: local.y};
        } else if (tap && id === 'cancel') setLocal({pick: null});
      }
    }

    var pieces = [], targets = [], labels = [], paths = [];
    var shownSeat = local.rival ? 1 - ownSeat : ownSeat;
    var working = acting && !local.rival;
    function label(id, text, x, y, size, color) {
      labels.push({id: id, text: text, x: x, y: y, font_size: size, color: color || '#fff2da'});
    }
    function button(id, board, x, y, width, height, text, color, aria) {
      targets.push({id: id, board: board, position: {x: x, y: y}, color: color, label: text,
                    hit_area: {x: -width / 2, y: -height / 2, width: width, height: height}, aria_label: aria || text});
    }
    function patchCells(prefix, p, o, board, x, y, scale, extra) {
      var shape = stShape(p, o), income = p === 33 ? 0 : ST_PATCHES[p].income;
      shape.cells.forEach(function (c, i) {
        pieces.push(Object.assign({
          id: prefix + '-' + i, type: 'sq', board: board, scale: scale,
          position: {x: x + (c[0] + 0.5) * CELL * scale, y: y + (c[1] + 0.5) * CELL * scale},
          asset: (i < income ? 'b' : 'f') + p, z: 2, actions: [],
          aria_label: p === 33 ? S.leather : fill(S.patch_name, {n: shape.cells.length})
        }, extra));
      });
    }
    paths.push({id: 'track', color: '#5b4a36', width: 9, points: [{x: trackX(0), y: TRACK_Y}, {x: trackX(ST_END), y: TRACK_Y}]});
    ST_INCOME.forEach(function (sp, i) {
      paths.push({id: 'inc-' + i, color: '#ffd23f', width: 4, points: [{x: trackX(sp), y: TRACK_Y - 7}, {x: trackX(sp), y: TRACK_Y + 7}]});
    });
    view.leather.forEach(function (sp, i) {
      paths.push({id: 'lea-' + i, color: '#c38358', width: 6, points: [{x: trackX(sp) - 4, y: TRACK_Y}, {x: trackX(sp) + 4, y: TRACK_Y}]});
    });
    [0, 1].forEach(function (seat) {
      var x = trackX(view.pos[seat]);
      paths.push({id: 'tok-' + seat, color: SEAT_HEX[seat], width: 7,
                  points: [{x: x, y: TRACK_Y}, {x: x, y: TRACK_Y + (seat === 0 ? -17 : 17)}]});
      label('info-' + seat, fill(S.info_line, {name: colors[seat], buttons: view.buttons[seat], income: view.income[seat], pos: view.pos[seat]}) +
            (view.bonus === seat ? ' · ★7' : ''), 17 + seat * 229, 68, 15, SEAT_HEX[seat]);
    });

    var status = ended ? S.early_end :
                 fill(acting ? (leathering ? S.leather_turn : S.your_turn) : S.waiting, {name: colors[turn]});
    var statusColor = !ended ? SEAT_HEX[turn] : undefined;
    if (scored) {
      status = fill(S.wins, {name: colors[view.winner], score: view.scores[view.winner]});
      statusColor = SEAT_HEX[view.winner];
      [0, 1].forEach(function (seat) {
        label('score-' + seat, fill(S.score_line, {name: colors[seat], buttons: view.buttons[seat],
              bonus: view.bonus === seat ? 7 : 0, empty: 2 * stEmpty(view.quilts[seat]), total: view.scores[seat]}),
              27, 160 + seat * 34, 19, SEAT_HEX[seat]);
      });
      label('score-note', view.scores[0] === view.scores[1] ? S.tie_break : S.hint_over, 27, 227, 14);
    }
    label('status', status, 17, 10, 25, statusColor);
    var last = view.last;
    if (!last && acting) label('start', S.hint_pick, 17, 42, 17);
    if (last) {
      var lastText = last.kind === 'advance' ? S.last_advance : last.kind === 'buy' ? S.last_buy : S.last_leather;
      label('last', fill(lastText, {name: colors[last.seat], count: last.gain}), 17, 42, 17, '#d6c4ae');
    }

    if (!ended) {
      options.forEach(function (offer, k) {
        var def = offer.def, p = offer.p, cx = 78 + k * 156, scale = 0.57;
        var shape = stShape(p, 0), o = shape.h > shape.w ? 1 : 0;
        shape = stShape(p, o);
        var available = working && !leathering && !offer.reason;
        var selected = working && local.pick === k;
        if (available) {
          targets.push({id: 'buy-' + k, board: 'market', position: {x: cx, y: 59}, asset: selected ? 'card_on' : 'card',
                        hit_area: {x: -73, y: -54, width: 146, height: 108},
                        aria_label: fill(S.buy_label, {cost: def.cost, time: def.time, income: def.income})});
        }
        var muted = working && !leathering && !!offer.reason;
        patchCells('market-' + p, p, o, 'market', cx - shape.w * CELL * scale / 2,
                   41 - shape.h * CELL * scale / 2, scale, {opacity: muted ? 0.38 : 1});
        label('price-' + k, fill(S.price_line, {cost: def.cost, time: def.time, income: def.income}), cx - 51, 215, 18,
              muted ? '#d4bda6' : undefined);
        if (muted) label('blocked-' + k, S[offer.reason], cx - 56, 238, 14, '#ffb9a9');
      });
      if (working && !leathering && local.pick === null) {
        var gain = Math.min(ST_END, view.pos[1 - turn] + 1) - view.pos[turn];
        button('advance', 'actions', 143, 24, 241, 46, fill(S.advance_button, {count: gain}), '#f5cd78',
               fill(S.advance_label, {count: gain}));
      }
      button('rival', 'actions', 365, 24, 157, 46, local.rival ? S.my_quilt : S.rival_quilt, '#b5d5e6');
      if (!options.length) label('sold-out', S.no_patches, 27, 178, 18);
    }

    var fits = false;
    if (working && local.pick !== null) {
      var pk = options[local.pick].p, shapeSize = stShape(pk, 0).cells.length;
      fits = stFits(quilt, pk, local.o, local.x, local.y);
      patchCells('placed-' + turn + '-' + view.placed[turn].length, pk, local.o, 'quilt', local.x * CELL,
                 local.y * CELL, 1, {z: 4, opacity: fits ? 0.72 : 0.3,
                                     aria_label: fill(fits ? S.ghost_ok : S.ghost_bad, {n: shapeSize})});
      eachAnchor(pk, local.o, function (x, y) {
        if (!stFits(quilt, pk, local.o, x, y)) return;
        targets.push({id: 'cell-' + (y * 9 + x), board: 'quilt', position: {cell: String(y * 9 + x)},
                      asset: x === local.x && y === local.y ? 'anchor_on' : 'anchor',
                      aria_label: fill(S.move_here, {square: squareName(x, y)})});
      });
      pieces.push({id: 'mypatch', type: 'handle', board: 'tools', position: {x: 61, y: 29}, actions: ['rotate', 'flip'],
                   move_targets: [], aria_label: fill(S.your_patch, {n: shapeSize})});
      [['rot-ccw', 'rot_ccw', S.rotate_ccw], ['mirror', 'mirror', S.mirror],
       ['rot-cw', 'rot_cw', S.rotate_cw], ['place', 'place_ok', S.place_label]].forEach(function (action, i) {
        if (action[0] === 'place' && !fits) return;
        targets.push({id: action[0], board: 'tools', position: {x: 142 + 66 * i, y: 29}, asset: action[1],
                      hit_area: {x: -29, y: -27, width: 58, height: 54}, aria_label: action[2]});
      });
      button('cancel', 'tools', 407, 29, 83, 48, S.cancel, '#edb6a4');
    } else if (working && leathering) {
      quilt.forEach(function (c, i) {
        if (c < 0) targets.push({id: 'leather-' + i, board: 'quilt', position: {cell: String(i)}, asset: 'spot',
                                aria_label: fill(S.leather_here, {square: squareName(i % 9, Math.floor(i / 9))})});
      });
    }

    var quiltTitle = fill(S.quilt_of, {name: colors[shownSeat]});
    if (local.rival) quiltTitle = fill(S.viewing_rival, {name: colors[shownSeat]});
    else if (working && leathering) quiltTitle = S.hint_leather;
    else if (working && local.pick !== null) quiltTitle = fits ? S.hint_place : S.hint_blocked;
    label('hint', quiltTitle, QUILT_X, QUILT_Y - 24, 16,
          working && local.pick !== null && !fits ? '#ffb9a9' : SEAT_HEX[shownSeat]);
    pieces.push({id: 'quilt-art', type: 'quiltart', board: 'quilt', position: {x: 207, y: 207}, z: 0,
                 actions: [], aria_label: fill(S.quilt_of, {name: colors[shownSeat]})});
    view.placed[shownSeat].forEach(function (pl, i) {
      patchCells('placed-' + shownSeat + '-' + i, pl.p, pl.o, 'quilt', pl.x * CELL, pl.y * CELL, 1, {z: 1});
    });
    if (last && last.seat === shownSeat && last.kind !== 'advance') {
      var placed = view.placed[shownSeat][view.placed[shownSeat].length - 1];
      if (placed) {
        stShape(placed.p, placed.o).cells.forEach(function (c, i) {
          pieces.push({id: 'last-cell-' + i, board: 'quilt', type: 'sq', asset: 'last_stitch', z: 3, actions: [],
                       position: {x: (placed.x + c[0] + 0.5) * CELL, y: (placed.y + c[1] + 0.5) * CELL}});
        });
      }
    }
    result.scene = {pieces: pieces, targets: targets, labels: labels, paths: paths};
    result.local_state = local;
    return result;
  }
};
