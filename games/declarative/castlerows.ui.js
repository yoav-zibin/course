// Castle Rows presentation. Pure JSON in, JSON scene out. The shared rules are prepended by the
// builder (the scoring is used to show what a move would earn).
//
// Layout (600 x 900): status, hint, epoch and tiles left, each player's gold and castles; the 5 x 6
// board with what every castle would earn if the board were scored now; your tray: your castles,
// your own tile, Draw. Tap a castle (or your tile) in the tray, then an empty square: a preview shows
// it there and what you would earn; confirm with ✓ or the same square again. After Draw, place the
// drawn tile the same way.
var SEAT_HEX = ['#FF5FA2', '#FFD84D', '#5FD4FF', '#C6F432'];
var SEAT_KEYS = ['rose', 'gold', 'sky', 'lime'];
var CELL = 92, BX = 24, BY = 8, TRAY_Y = 640;

function fill(text, values) {
  return String(text).replace(/\{(\w+)\}/g, function (match, key) { return values[key] === undefined ? match : String(values[key]); });
}

var gameUI = {
  reduce: function (message, local) {
    var m = message.type === 'ui_event' ? message.state_changed : message;
    var S = Object.assign({}, SOURCE_STRINGS, m.strings || {});
    var view = m.view, event = message.type === 'ui_event' ? message.event : null;
    var players = m.players || [], n = view.players.length;
    var me = view.my_seat === null ? 0 : view.my_seat;
    var colorName = function (seat) { return S['color_' + SEAT_KEYS[seat]]; };
    var plainName = function (seat) { var p = players[seat]; return p && p.name ? p.name : fill(S.player, {n: seat + 1}); };
    var name = function (seat) {
      var label = fill(S.seat_name, {color: colorName(seat), name: plainName(seat)});
      return seat === m.my_player_index ? fill(S.you, {name: label}) : label;
    };
    var tileText = function (id) { var t = TILES[id]; return t.kind === 'res' ? '+' + t.value : t.kind === 'haz' ? '−' + (-t.value) : ''; };
    var tileName = function (id) {
      var t = TILES[id];
      return t.kind === 'res' ? fill(S.tile_res, {value: t.value}) : t.kind === 'haz' ? fill(S.tile_haz, {value: -t.value}) : S['tile_' + t.kind];
    };
    var where = function (cell) { return fill(S.square, {row: Math.floor(cell / COLS) + 1, col: cell % COLS + 1}); };
    var over = m.status === 'over' || view.over;
    var seat = view.to_move;
    var acting = !over && m.status === 'ongoing' && !m.replay && m.acting_for_player_index === seat && view.my_seat === seat;
    var opts = acting ? view.options : [];
    var has = function (pred) { return opts.some(pred); };
    var key = view.epoch + ':' + seat + ':' + view.phase + ':' + view.stack_count + ':' + JSON.stringify(view.last);
    if (!local || local.key !== key) local = {key: key, sel: null, cell: null};
    var result = {};
    var moveFor = function (sel, cell) {
      if (view.phase === 'place') return {place: cell};
      if (sel === 'own') return {own_tile: cell};
      return {castle: sel, cell: cell};
    };
    if (event && acting && (event.type === 'tap' || event.type === 'drop')) {
      var id = event.type === 'drop' ? event.target_id : event.id, match;
      if (id === 'draw_True' && has(function (o) { return o.draw; })) result.make_move = {draw: true};
      else if (id === 'pass_True' && has(function (o) { return o.pass; })) result.make_move = {pass: true};
      else if ((match = /^pick_castle_(\d)$/.exec(id)) && view.phase === 'act') {
        var r = Number(match[1]);
        local = Object.assign({}, local, {sel: local.sel === r ? null : r, cell: null});
      } else if (id === 'pick_own' && view.phase === 'act') local = Object.assign({}, local, {sel: local.sel === 'own' ? null : 'own', cell: null});
      else if ((match = /^(?:place|own_tile|castle_\d_cell)_(\d+)$/.exec(id))) {
        var c = Number(match[1]);
        if (local.cell === c) result.make_move = moveFor(local.sel, c);
        else local = Object.assign({}, local, {cell: c});
      } else if (id === 'confirm' && local.cell !== null) result.make_move = moveFor(local.sel, local.cell);
    }

    var pieces = [], targets = [], labels = [];
    var at = function (cell) { return {x: BX + (cell % COLS) * CELL + CELL / 2, y: BY + Math.floor(cell / COLS) * CELL + CELL / 2}; };
    var pieceFor = function (x, cell, extra) {
      if (x.castle) {
        return Object.assign({id: 'c-' + cell, type: 'castle' + x.castle.seat, board: 'board', position: at(cell), z: 2, text: '♜' + x.castle.rank, actions: [],
                              aria_label: fill(S.castle_of, {rank: x.castle.rank, name: name(x.castle.seat), where: where(cell)})}, extra || {});
      }
      var t = TILES[x.tile];
      return Object.assign({id: 't-' + cell, type: 'tile_' + t.kind, board: 'board', position: at(cell), z: 2, text: tileText(x.tile), actions: [],
                            aria_label: tileName(x.tile) + ' · ' + where(cell)}, extra || {});
    };
    for (var cell = 0; cell < CELLS; cell++) {
      pieces.push({id: 'sq-' + cell, type: 'square', board: 'board', position: at(cell), z: 0, actions: [], aria_label: where(cell)});
      var x = view.board[cell];
      if (x) pieces.push(pieceFor(x, cell));
    }
    if (view.last && view.last.cell !== undefined) {
      pieces.push({id: 'last', type: 'mark_last', board: 'board', position: at(view.last.cell), z: 3, actions: [], aria_label: S.last_label});
    }
    // ---- choosing a square ----
    var placing = acting && (view.phase === 'place' || local.sel !== null);
    if (placing) {
      var prefix = view.phase === 'place' ? 'place_' : local.sel === 'own' ? 'own_tile_' : 'castle_' + local.sel + '_cell_';
      for (var e = 0; e < CELLS; e++) {
        if (view.board[e]) continue;
        targets.push({id: prefix + e, board: 'board', position: at(e), asset: local.cell === e ? 'ring_on' : 'ring',
                      hit_area: {x: -CELL / 2 + 2, y: -CELL / 2 + 2, width: CELL - 4, height: CELL - 4}, aria_label: fill(S.put_here, {where: where(e)})});
      }
      if (local.cell !== null) {
        var ghost = view.phase === 'place' ? {tile: view.drawn} : local.sel === 'own' ? {tile: view.players[me].own} : {castle: {seat: seat, rank: local.sel}};
        pieces.push(pieceFor(ghost, local.cell, {id: 'ghost', z: 4, opacity: 0.65, aria_label: S.ghost_label}));
      }
    }
    // What everyone would earn if the board were scored now (with the preview, if any).
    var board = view.board;
    if (placing && local.cell !== null) {
      board = view.board.slice();
      board[local.cell] = view.phase === 'place' ? {tile: view.drawn} : local.sel === 'own' ? {tile: view.players[me].own} : {castle: {seat: seat, rank: local.sel}};
    }
    var now = scoreBoard(board, n);
    // At the end the board stays as it was scored: say so, with the scores it gave.
    var finalEpoch = over && view.history.length ? view.history[view.history.length - 1] : null;
    if (finalEpoch) now = finalEpoch.earned;
    labels.push({id: 'now-title', text: finalEpoch ? fill(S.epoch_scored, {epoch: finalEpoch.epoch + 1}) : S.now_title, x: 14, y: 110 + BY + 5 * CELL + 8, font_size: 13, color: '#9AA3B8'});
    now.forEach(function (g, s) {
      var delta = placing && local.cell !== null ? g - view.scores_now[s] : null;
      labels.push({id: 'now-' + s, text: colorName(s) + ' ' + (g >= 0 ? '+' : '') + g + (delta ? ' (' + (delta > 0 ? '+' : '') + delta + ')' : ''),
                   x: 14 + s * 145, y: 110 + BY + 5 * CELL + 26, font_size: 14, color: SEAT_HEX[s]});
    });

    // ---- your tray ----
    if (view.my_seat !== null) {
      var mine = view.players[me];
      labels.push({id: 'tray-title', text: S.tray_title, x: 14, y: TRAY_Y + 4, font_size: 13, color: '#9AA3B8'});
      [1, 2, 3, 4].forEach(function (rank, i) {
        var left = mine.castles[rank], pos = {x: 54 + i * 88, y: 66};
        pieces.push({id: 'tray-c' + rank, type: 'castle' + me, board: 'tray', position: pos, z: 1, text: '♜' + rank, opacity: left ? 1 : 0.3, actions: [],
                     aria_label: fill(S.castles_left, {rank: rank, count: left})});
        labels.push({id: 'tray-n' + rank, text: '×' + left, x: pos.x - 10, y: TRAY_Y + 112, font_size: 14, color: left ? '#EEF0F5' : '#5c6680'});
        if (acting && view.phase === 'act' && left) targets.push({id: 'pick_castle_' + rank, board: 'tray', position: pos, asset: local.sel === rank ? 'ring_on' : 'ring',
                                                                   hit_area: {x: -42, y: -42, width: 84, height: 84}, aria_label: fill(S.pick_castle, {rank: rank})});
      });
      if (mine.own !== null) {
        var opos = {x: 412, y: 66};
        pieces.push(pieceFor({tile: mine.own}, -1, {id: 'tray-own', board: 'tray', position: opos, z: 1, aria_label: fill(S.own_label, {tile: tileName(mine.own)})}));
        labels.push({id: 'own-title', text: S.own_title, x: opos.x - 36, y: TRAY_Y + 112, font_size: 12, color: '#9AA3B8'});
        if (acting && view.phase === 'act') targets.push({id: 'pick_own', board: 'tray', position: opos, asset: local.sel === 'own' ? 'ring_on' : 'ring',
                                                         hit_area: {x: -42, y: -42, width: 84, height: 84}, aria_label: fill(S.pick_own, {tile: tileName(mine.own)})});
      }
    }
    if (view.drawn !== null) {
      var dpos = {x: 530, y: 66};
      pieces.push(pieceFor({tile: view.drawn}, -2, {id: 'drawn', board: 'tray', position: dpos, z: 1, aria_label: fill(S.drawn_label, {tile: tileName(view.drawn)})}));
      labels.push({id: 'drawn-title', text: S.drawn_title, x: dpos.x - 36, y: TRAY_Y + 112, font_size: 12, color: '#FFD84D'});
    }
    if (acting && view.phase === 'act' && has(function (o) { return o.draw; })) {
      targets.push({id: 'draw_True', board: 'tray', position: {x: 530, y: 66}, color: '#ffe08a', label: S.draw_btn, hit_area: {x: -50, y: -40, width: 100, height: 80},
                    aria_label: fill(S.draw_label, {count: view.stack_count})});
    }
    if (acting && has(function (o) { return o.pass; })) {
      targets.push({id: 'pass_True', board: 'tray', position: {x: 300, y: 196}, color: '#e3e6ee', label: S.pass_btn, hit_area: {x: -90, y: -24, width: 180, height: 48}, aria_label: S.pass_btn});
    }
    if (placing && local.cell !== null) {
      targets.push({id: 'confirm', board: 'tray', position: {x: 300, y: 196}, color: '#b9f5a6', label: S.confirm_btn, hit_area: {x: -100, y: -24, width: 200, height: 48},
                    aria_label: S.confirm_label});
    }

    // ---- status, hint, epoch, gold ----
    var status, hint = '';
    if (over) {
      var ws = view.winners || [];
      status = ws.length > 1 ? S.shared_win : ws[0] === m.my_player_index ? S.you_win : fill(S.player_wins, {name: name(ws[0])});
    } else if (acting && view.phase === 'place') {
      status = fill(S.place_drawn, {tile: tileName(view.drawn)});
      hint = local.cell !== null ? S.confirm_hint : S.place_hint;
    } else if (acting) {
      status = S.your_turn;
      hint = local.sel === null ? S.act_hint : local.cell !== null ? S.confirm_hint : S.square_hint;
    } else status = view.my_seat === null ? S.watching : fill(S.waiting, {name: name(seat)});
    var h = view.history.length ? view.history[view.history.length - 1] : null;
    if (!acting && h && view.last === null) hint = fill(S.epoch_result, {epoch: h.epoch + 1, list: h.earned.map(function (g, s) { return colorName(s) + ' ' + (g >= 0 ? '+' : '') + g; }).join(' · ')});
    labels.push({id: 'status', text: status, x: 14, y: 6, font_size: 18, color: over ? '#EEF0F5' : SEAT_HEX[seat]});
    if (hint) labels.push({id: 'hint', text: hint, x: 14, y: 30, font_size: 13, color: '#9AA3B8'});
    labels.push({id: 'meta', text: fill(S.meta, {epoch: view.epoch + 1, epochs: view.epochs, tiles: view.stack_count}), x: 14, y: 50, font_size: 13, color: '#C6F432'});
    view.players.forEach(function (p, s) {
      var who = (s === m.my_player_index ? fill(S.you, {name: colorName(s)}) : colorName(s)) + (s === seat && !over ? ' ◂' : '');
      labels.push({id: 'gold-' + s, text: fill(S.gold_chip, {name: who, gold: p.gold}), x: 10 + (s % 2) * 300, y: 70 + Math.floor(s / 2) * 18, font_size: 13, color: SEAT_HEX[s]});
    });
    result.scene = {pieces: pieces, targets: targets, labels: labels, controls: [], paths: []};
    result.local_state = local;
    return result;
  }
};
