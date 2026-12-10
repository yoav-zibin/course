// Flipside Lords presentation. Pure JSON in, JSON scene out. The shared rules
// (tiles, flLegal, flInDanger) are prepended by the builder from the server
// file, so highlights are exactly the server's legal moves.
//
// Setup: choose a square for your Lord and two for your Footmen, then confirm.
// Play: tap one of your tiles to see where it can
// go (green: move, red: strike, blue: command), tap a highlight to act; or
// press "Draw a troop" and tap a square beside your Lord. Select a tile and
// use the host's flip tool (or F) to look at its other side.
var CELL = 90;
var SEAT_KEYS = ['light', 'dark'];
var COLS = 'ABCDEF';

function fill(text, values) {
  return String(text).replace(/\{(\w+)\}/g, function (match, key) { return values[key] === undefined ? match : String(values[key]); });
}
// Squares are named from the viewer's side: A1 is the bottom-left for seat 0.
function sqName(sq, me) {
  var c = sq % 6, r = Math.floor(sq / 6);
  if (me === 1) { c = 5 - c; r = 5 - r; }
  return COLS[c] + (6 - r);
}

var gameUI = {
  reduce: function (message, local) {
    var m = message.type === 'ui_event' ? message.state_changed : message;
    var S = Object.assign({}, SOURCE_STRINGS, m.strings || {});
    var view = m.view, event = message.type === 'ui_event' ? message.event : null;
    var players = m.players || [];
    var colorName = function (seat) { return seat === 0 ? S.light : S.dark; };
    var name = function (seat, compact) {
      var p = players[seat];
      var display = p && p.name ? p.name : fill(S.player, {n: seat + 1});
      var chars = Array.from(display);
      if (compact && chars.length > 22) display = chars.slice(0, 21).join('') + '…';
      var label = fill(S.seat_name, {color: colorName(seat), name: display});
      return seat === m.my_player_index ? fill(S.you, {name: label}) : label;
    };
    var unit = function (t) { return S['unit_' + t]; };
    var over = m.status === 'over' || view.phase === 'over';
    var acting = !over && m.status === 'ongoing' && !m.replay && view.cur !== null && m.acting_for_player_index === view.cur && view.me === view.cur;
    var me = view.me >= 0 ? view.me : 0;
    // The board is drawn from the viewer's side: seat 1 sees it turned around.
    var flipView = me === 1;
    var pos = function (sq) {
      var c = sq % 6, r = Math.floor(sq / 6);
      if (flipView) { c = 5 - c; r = 5 - r; }
      return {x: c * CELL + CELL / 2, y: r * CELL + CELL / 2};
    };
    var key = view.phase + ':' + view.turn_no + ':' + view.cur;
    local = local && local.key === key ? local : {key: key, sel: null, via: null, drawing: false, peek: null, duke: null, feet: []};
    var result = {};
    var newLocal = function (patch) { local = Object.assign({}, local, patch); };
    var legal = acting && view.phase === 'play' ? flLegal(view.board, view.cur, view.bags[view.cur].length) : [];
    var canDraw = legal.some(function (a) { return a.action === 'place'; });
    var strip = function (a) { var o = {action: a.action, to: a.to}; if (a.from !== undefined) o.from = a.from; if (a.via !== undefined) o.via = a.via; return o; };
    if (event && acting) {
      var id = event.type === 'drop' ? event.target_id : event.id, match;
      if (view.phase === 'setup') {
        if (event.type === 'tap' && local.duke === null && (match = /^lord-(\d+)$/.exec(id)) && flHome(view.cur).includes(Number(match[1]))) {
          newLocal({duke: Number(match[1]), feet: []});
        } else if (event.type === 'tap' && local.duke !== null && (match = /^foot-(\d+)$/.exec(id))) {
          var q = Number(match[1]), feet = local.feet.indexOf(q) >= 0 ? local.feet.filter(function (x) { return x !== q; }) : local.feet.concat([q]);
          if (feet.length <= 2 && !view.board[q] && flFootmanSquares(local.duke).includes(q)) newLocal({feet: feet});
        } else if (event.type === 'tap' && id === 'confirm-setup' && local.duke !== null && local.feet.length === 2) {
          result.make_move = {duke: local.duke, footmen: local.feet};
        } else if (event.type === 'tap' && id === 'restart') newLocal({duke: null, feet: []});
      } else {
        if ((match = /^tile-(\d+)$/.exec(event.id || '')) && event.type === 'flip') {
          var fq = Number(match[1]);
          var sqFlip = view.board.findIndex(function (t) { return t && t.id === fq && t.o === view.cur; });
          if (sqFlip >= 0) newLocal({peek: local.peek === sqFlip ? null : sqFlip, sel: sqFlip, via: null, drawing: false});
        } else if (event.type === 'tap' && (match = /^tile-(\d+)$/.exec(id))) {
          var tid = Number(match[1]), at = -1;
          view.board.forEach(function (t, i) { if (t && t.id === tid) at = i; });
          if (at >= 0 && view.board[at].o === view.cur) newLocal({sel: local.sel === at && local.via === null ? null : at, via: null, drawing: false, peek: null});
        } else if (event.type === 'tap' && id === 'draw' && canDraw) newLocal({drawing: !local.drawing, sel: null, via: null, peek: null});
        else if (event.type === 'tap' && id === 'cancel') newLocal({sel: null, via: null, drawing: false, peek: null});
        else if ((event.type === 'tap' || event.type === 'drop') && (match = /^(go|strike|cmdto|place)-(\d+)$/.exec(id))) {
          var to = Number(match[2]), kind = match[1];
          var pick = legal.filter(function (a) {
            if (kind === 'place') return local.drawing && a.action === 'place' && a.to === to;
            if (local.drawing || local.peek !== null) return false;
            if (a.from !== local.sel || a.to !== to) return false;
            if (kind === 'go') return local.via === null && a.action === 'move';
            if (kind === 'strike') return local.via === null && a.action === 'strike';
            return a.action === 'command' && a.via === local.via;
          })[0];
          if (pick) result.make_move = strip(pick);
        } else if ((event.type === 'tap' || event.type === 'drop') && local.peek === null && local.via === null &&
                   (match = /^cmdfrom-(\d+)$/.exec(id)) &&
                   legal.some(function (a) { return a.action === 'command' && a.from === local.sel && a.via === Number(match[1]); })) {
          newLocal({via: Number(match[1])});
        }
      }
    }
    var pieces = [], targets = [], labels = [], controls = [], paths = [];
    pieces.push({id: 'field', type: 'field', board: 'board', position: {x: 270, y: 270}, z: 0, actions: [], aria_label: S.board_name});
    var lastText = '';
    if (view.last && view.last.to !== undefined && view.last.kind !== 'setup') {
      var last = view.last;
      [last.from, last.via, last.to].forEach(function (sq, i) {
        if (sq === null || sq === undefined) return;
        pieces.push({id: 'last-' + i, type: 'mark', board: 'board', position: pos(sq), asset: 'last_' + SEAT_KEYS[last.seat], z: 3, actions: [],
                     aria_label: fill(i === 2 ? S.last_to : S.last_from, {square: sqName(sq, me)})});
      });
      lastText = fill(S['last_' + last.kind], {
        color: colorName(last.seat), from: last.from === null ? '' : sqName(last.via ?? last.from, me),
        to: sqName(last.to, me), unit: unit(last.drawn)
      });
      if (last.captured) lastText += ' · ' + fill(S.last_capture, {unit: unit(last.captured)});
    }
    var myTurnPlay = acting && view.phase === 'play';
    view.board.forEach(function (t, sq) {
      if (!t) return;
      var side = local.peek === sq ? 1 - t.s : t.s, mine = myTurnPlay && t.o === view.cur;
      var hasMoves = mine && legal.some(function (a) { return a.from === sq; });
      var piece = {id: 'tile-' + t.id, type: mine && !hasMoves && local.sel !== sq ? 'troop_idle' : 'troop', board: 'board', position: pos(sq),
                   asset: t.t + '_' + side + '_' + SEAT_KEYS[t.o], rotation: (t.o === me ? 0 : 180), z: 2, actions: [],
                   aria_label: fill(S.tile_at, {name: name(t.o), unit: unit(t.t), side: side ? S.side_back : S.side_front, square: sqName(sq, me)})};
      if (mine) {
        piece.actions = ['tap', 'flip'];
        if (local.sel === sq) piece.selected = true;
      }
      if (local.peek === sq) piece.opacity = 0.85;
      pieces.push(piece);
    });
    var hint = '', warning = '', status;
    if (acting && view.phase === 'setup') {
      var home = flHome(view.cur);
      if (local.duke === null) {
        home.forEach(function (sq) { targets.push({id: 'lord-' + sq, board: 'board', position: pos(sq), asset: 'pick', hit_area: {x: -45, y: -45, width: 90, height: 90}, aria_label: fill(S.lord_here, {square: sqName(sq, me)})}); });
        hint = S.hint_lord;
      } else {
        pieces.push({id: 'ghost-lord', type: 'troop', board: 'board', position: pos(local.duke), asset: 'duke_0_' + SEAT_KEYS[view.cur], z: 3, opacity: 0.75, actions: [], aria_label: S.your_lord});
        flFootmanSquares(local.duke).filter(function (q) { return !view.board[q]; }).forEach(function (sq) {
          var placed = local.feet.includes(sq);
          if (placed) pieces.push({id: 'ghost-foot-' + sq, type: 'troop', board: 'board', position: pos(sq), asset: 'footman_0_' + SEAT_KEYS[view.cur], z: 3, opacity: 0.85, actions: [], aria_label: S.your_footman});
          if (placed || local.feet.length < 2) targets.push({id: 'foot-' + sq, board: 'board', position: pos(sq), asset: 'pick', hit_area: {x: -45, y: -45, width: 90, height: 90}, aria_label: fill(placed ? S.remove_footman : S.footman_here, {square: sqName(sq, me)})});
        });
        controls.push({id: 'confirm-setup', kind: 'button', label: S.confirm_setup, disabled: local.feet.length !== 2});
        controls.push({id: 'restart', kind: 'button', label: S.move_lord});
        hint = local.feet.length === 2 ? S.hint_confirm : fill(S.hint_footmen, {count: local.feet.length});
      }
    } else if (myTurnPlay) {
      if (local.drawing) {
        legal.filter(function (a) { return a.action === 'place'; }).forEach(function (a) {
          targets.push({id: 'place-' + a.to, board: 'board', position: pos(a.to), asset: 'place', hit_area: {x: -45, y: -45, width: 90, height: 90}, aria_label: fill(S.place_here, {square: sqName(a.to, me)})});
        });
        hint = S.hint_place;
      } else if (local.sel !== null && local.peek === null) {
        var mineActs = legal.filter(function (a) { return a.from === local.sel; });
        if (local.via === null) {
          mineActs.forEach(function (a) {
            if (a.action === 'move') targets.push({id: 'go-' + a.to, board: 'board', position: pos(a.to), asset: view.board[a.to] ? 'take' : 'go',
                                                   hit_area: {x: -45, y: -45, width: 90, height: 90}, aria_label: fill(view.board[a.to] ? S.take_on : S.move_to, {square: sqName(a.to, me)})});
            if (a.action === 'strike') targets.push({id: 'strike-' + a.to, board: 'board', position: pos(a.to), asset: 'strike',
                                                     hit_area: {x: -45, y: -45, width: 90, height: 90}, aria_label: fill(S.strike_at, {square: sqName(a.to, me)})});
          });
          var vias = {};
          mineActs.forEach(function (a) { if (a.action === 'command') vias[a.via] = true; });
          Object.keys(vias).forEach(function (v) {
            var vq = Number(v);
            targets.push({id: 'cmdfrom-' + vq, board: 'board', position: pos(vq), asset: 'cmd', hit_area: {x: -45, y: -45, width: 90, height: 90},
                          aria_label: fill(S.command_from, {unit: unit(view.board[vq].t), square: sqName(vq, me)})});
          });
          hint = mineActs.length ? S.hint_targets : S.hint_none;
        } else {
          mineActs.filter(function (a) { return a.action === 'command' && a.via === local.via; }).forEach(function (a) {
            targets.push({id: 'cmdto-' + a.to, board: 'board', position: pos(a.to), asset: 'cmd', hit_area: {x: -45, y: -45, width: 90, height: 90},
                          aria_label: fill(S.command_to, {square: sqName(a.to, me)})});
          });
          hint = S.hint_command;
        }
      } else if (local.peek !== null) hint = S.hint_peek;
      else hint = canDraw ? S.hint_pick : S.hint_move_only;
      if (local.drawing || local.sel !== null) controls.push({id: 'cancel', kind: 'button', label: S.cancel});
      if (canDraw && !local.drawing) controls.push({id: 'draw', kind: 'button', label: fill(S.draw_button, {count: view.bags[view.cur].length})});
    }
    // Status.
    if (over) {
      status = view.winner === null ? S.match_ended : view.winner === -1 ? S.draw_result : fill(S.wins, {name: name(view.winner, true)});
      if (view.reason === 'trapped' && view.winner >= 0) {
        var lost = flDuke(view.board, 1 - view.winner);
        if (lost >= 0) pieces.push({id: 'danger', type: 'mark', board: 'board', position: pos(lost), asset: 'danger', z: 4, actions: [], aria_label: S.reason_trapped});
      }
      hint = view.reason ? S['reason_' + view.reason] : '';
    } else if (m.status === 'waiting_for_players') status = S.waiting_start;
    else if (view.phase === 'setup') status = fill(S.waiting_setup, {name: name(view.cur, true)});
    else {
      status = fill(acting ? S.your_turn : S.waiting, {name: name(view.cur, true)});
      if (flInDanger(view.board, view.cur)) {
        warning = acting ? S.lord_danger : fill(S.lord_danger_other, {name: name(view.cur, true)});
        var dq = flDuke(view.board, view.cur);
        if (dq >= 0) pieces.push({id: 'danger', type: 'mark', board: 'board', position: pos(dq), asset: 'danger', z: 4, actions: [], aria_label: S.lord_danger});
      }
    }
    labels.push({id: 'status', text: status, x: 14, y: 6, font_size: 22, color: over && view.winner >= 0 ? (view.winner === 0 ? '#f6e3b4' : '#d8b48a') : '#f6efe0'});
    if (hint) labels.push({id: 'hint', text: hint, x: 14, y: 38, font_size: 20, color: '#ffd98a'});
    if (warning) labels.push({id: 'warning', text: warning, x: 14, y: 65, font_size: 20, color: '#ff9d8a'});
    if (lastText) labels.push({id: 'last-action', text: lastText, x: 14, y: warning ? 92 : 65, font_size: 19, color: '#f6efe0'});
    // Bags and captures, from the viewer's side.
    [me, 1 - me].forEach(function (seat, i) {
      labels.push({id: 'bag-' + seat, text: fill(S.bag_line, {name: colorName(seat), count: view.bags[seat].length, captured: view.captured[seat].length}),
                   x: 14 + i * 300, y: 731, font_size: 18, color: seat === 0 ? '#f6e3b4' : '#d8b48a'});
    });
    // The selected tile's name and side, so its grid can be read in words.
    var focus = local.peek !== null ? local.peek : local.sel;
    if (focus !== null && view.board[focus]) {
      var ft = view.board[focus], fside = local.peek !== null ? 1 - ft.s : ft.s;
      labels.push({id: 'focus', text: fill(S.focus_line, {unit: unit(ft.t), side: fside ? S.side_back : S.side_front}) + (local.peek !== null ? ' · ' + S.peeking : ''),
                   x: 14, y: 705, font_size: 18, color: '#c9d4e0'});
    }
    pieces.forEach(function (p) {
      if (p.selected && p.actions.length) {
        var dests = targets.filter(function (t) { return /^(go|strike|cmdfrom)-/.test(t.id); }).map(function (t) { return t.id; });
        if (dests.length) { p.actions.push('move'); p.move_targets = dests; }
      }
    });
    result.scene = {pieces: pieces, targets: targets, labels: labels, controls: controls, paths: paths};
    result.local_state = local;
    return result;
  }
};
