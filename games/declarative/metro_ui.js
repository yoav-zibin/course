const SOURCE_STRINGS = {"tap_stack_draw": "Tap the tile stack to draw a tile.", "place_or_stack_hint": "Tap a highlighted square, or tap the tile stack to draw.", "pile_draw_label": "Draw tile · {count}", "cancel_button": "Cancel", "blocked_draw": "Draw blocked. Place your held tile.", "clear_square": "Clear selected square", "confirm_hint": "Confirm this square or tap it again to clear.", "draw_btn": "Draw tile", "draw_hint": "Place the drawn tile on a highlighted square.", "drawn": "Draw", "drawn_tile": "Drawn tile", "final_scores": "Final scores above", "held_label": "Held tile", "hint_wait": "Waiting for the current player.", "hub_key": "Gold hub ×2", "left": "A player left the match.", "need_draw": "Draw a tile to continue.", "pass_btn": "Pass", "pass_hint": "No legal placement. Pass your turn.", "pile_label": "Stock: {count}", "place_btn": "Build here", "place_hint": "Tap a highlighted square or draw a tile.", "server_adjacent": "The tile must sit next to a station or another tile.", "server_already_drew": "You already drew this turn.", "server_build_square": "You can only build on an empty building square.", "server_can_place": "You still have a tile that can be placed.", "server_center_rule": "Next to the central station, the tile must continue an existing track.", "server_match_over": "The match is over", "server_no_held": "You have no tile to place.", "server_not_your_turn": "Not your turn", "server_one_tile": "That would complete a line through only this tile.", "server_pile_empty": "The draw pile is empty.", "spectating": "Watching the current player.", "square_label": "Build at {square}", "station_label": "Station {number}", "their_turn": "{name} is building", "they_won": "{name} wins", "title": "Metro", "you_won": "You won!", "your_turn": "Your turn"};

function thContext(message) {
  const s = message.type === "ui_event" ? message.state_changed : message;
  const view = s.view || s.state || {};
  const strings = Object.assign({}, SOURCE_STRINGS, s.strings || {});
  const T = function (key, subs) {
    return String(strings[key] || key).replace(/\{(\w+)\}/g, function (_, k) {
      return subs && subs[k] !== undefined ? String(subs[k]) : "";
    });
  };
  const nameOf = function (seat) {
    const ps = s.players || [];
    for (let i = 0; i < ps.length; i++) if (ps[i].player_index === seat) return ps[i].name;
    return "Player " + (seat + 1);
  };
  const idOf = function (seat) {
    const ps = s.players || [];
    for (let i = 0; i < ps.length; i++) if (ps[i].player_index === seat) return ps[i].player_id;
    return null;
  };
  const seatOfId = function (id) {
    const ps = s.players || [];
    for (let i = 0; i < ps.length; i++) if (ps[i].player_id === id) return ps[i].player_index;
    return null;
  };
  return { s: s, view: view, T: T, nameOf: nameOf, idOf: idOf, seatOfId: seatOfId };
}

const PATTERNS = ["54761032", "23016745", "10325476", "32107654", "53617024", "64321705", "75462130", "46570213", "25076143", "36705412", "10643725", "63517204", "47320651", "72156340", "35402176"];
function pairAt(pat, port){ return PATTERNS[pat].charCodeAt(port) - 48; }
function sideOf(port){ return (port / 2) | 0; }
function neighbor(cell, side){ var x = cell % 10, y = (cell / 10) | 0; if(side === 0) return y < 9 ? cell + 10 : -1; if(side === 1) return x < 9 ? cell + 1 : -1; if(side === 2) return y > 0 ? cell - 10 : -1; return x > 0 ? cell - 1 : -1; }
function crossPort(port){ var s = sideOf(port), o = port % 2; return ((s + 2) % 4) * 2 + (1 - o); }
function cellKind(cell){ var x = cell % 10, y = (cell / 10) | 0; if((x === 0 || x === 9) && (y === 0 || y === 9)) return 'corner'; if(x === 0 || x === 9 || y === 0 || y === 9) return 'station'; if((x === 4 || x === 5) && (y === 4 || y === 5)) return 'center'; return 'build'; }
const STATIONS = [];
const STATION_AT = {};
(function(){
  var i;
  for(i = 1; i <= 8; i++) STATIONS.push({ cell: i, side: 0, out: 1, inn: 0 });
  for(i = 1; i <= 8; i++) STATIONS.push({ cell: i * 10 + 9, side: 3, out: 7, inn: 6 });
  for(i = 8; i >= 1; i--) STATIONS.push({ cell: 90 + i, side: 2, out: 5, inn: 4 });
  for(i = 8; i >= 1; i--) STATIONS.push({ cell: i * 10, side: 1, out: 3, inn: 2 });
  STATIONS.forEach(function(s, idx){ STATION_AT[s.cell] = idx; });
})();
function outside(state, cell, port){
  var n = neighbor(cell, sideOf(port)), kind = cellKind(n);
  if(kind === 'station'){ var sp = crossPort(port); return sp === STATIONS[STATION_AT[n]].out ? 'start' : 'end'; }
  if(kind === 'center') return 'center';
  if(kind === 'build' && state.board[n] >= 0) return 'tile';
  return 'open';
}
function oneTileIllegal(state, cell, pat){
  for(var p = 0; p < 8; p++){
    var q = pairAt(pat, p);
    if(p >= q) continue;
    var a = outside(state, cell, p), b = outside(state, cell, q);
    var termA = a === 'start' || a === 'end' || a === 'center';
    var termB = b === 'start' || b === 'end' || b === 'center';
    if((a === 'start' && termB) || (b === 'start' && termA)) return true;
  }
  return false;
}
function centerOk(state, cell, pat){
  var touches = false, s;
  for(s = 0; s < 4; s++) if(cellKind(neighbor(cell, s)) === 'center') touches = true;
  if(!touches) return true;
  for(s = 0; s < 4; s++){
    if(cellKind(neighbor(cell, s)) !== 'center') continue;
    for(var o = 0; o < 2; o++){
      var port = s * 2 + o, q = pairAt(pat, port);
      var nq = neighbor(cell, sideOf(q)), kind = cellKind(nq);
      if(kind === 'station') return true;
      if(kind === 'build' && state.board[nq] >= 0) return true;
    }
  }
  return false;
}
function adjacentOk(state, cell){
  for(var s = 0; s < 4; s++){ var n = neighbor(cell, s), kind = cellKind(n);
    if(kind === 'station' || kind === 'center') return true;
    if(kind === 'build' && state.board[n] >= 0) return true; }
  return false;
}
function legalCells(state, pat, relaxed){
  var out = [];
  for(var cell = 0; cell < 100; cell++){
    if(cellKind(cell) !== 'build' || state.board[cell] >= 0) continue;
    if(!adjacentOk(state, cell) || !centerOk(state, cell, pat)) continue;
    if(!relaxed && oneTileIllegal(state, cell, pat)) continue;
    out.push(cell);
  }
  return out;
}
function legalFor(state, pat){
  var strict = legalCells(state, pat, false);
  return strict.length ? strict : legalCells(state, pat, true);
}

const CELL = 50;
const SEAT_COLORS = ["#ff9583", "#82bcff", "#83d392", "#d9a5fa", "#f6cc60", "#74d8ca"];

function cellPoint(cell) {
  return { x: (cell % 10 + 0.5) * CELL, y: (Math.floor(cell / 10) + 0.5) * CELL };
}

function metroPiece(id, type, board, position, options = {}) {
  return { id, type, board, position, actions: [], ...options };
}

var gameUI = {
  reduce(message, localState) {
    const { s, view: v, T, idOf, seatOfId, nameOf } = thContext(message);
    const board = v.board || [];
    const me = s.my_player_index;
    const myId = idOf(me);
    const current = seatOfId(v.current);
    const winner = seatOfId(v.winner);
    const over = s.status === "over" || winner !== null || v.draw === true;
    const myTurn = !over && myId !== null && myId === v.current
      && s.acting_for_player_index === me && !s.replay;
    const drawn = Number.isInteger(v.drawnTile) ? v.drawnTile : -1;
    const held = Number.isInteger(v.held) ? v.held : -1;
    const drawnCells = myTurn && drawn >= 0 ? legalFor(v, drawn) : [];
    const useDrawn = drawnCells.length > 0;
    const pattern = useDrawn ? drawn : held;
    const legal = useDrawn ? drawnCells : myTurn && held >= 0 ? legalFor(v, held) : [];
    const canDraw = myTurn && drawn < 0 && v.pile > 0;
    const canPass = myTurn && !canDraw && !legal.length;
    let selected = localState && localState.mc === s.move_count && legal.includes(localState.cell)
      ? localState.cell : null;
    let makeMove;
    if (myTurn && message.type === "ui_event" && message.event.type === "tap") {
      const id = message.event.id;
      if (id === "build" && selected !== null) makeMove = { place: selected };
      else if (id === "stockpile" && canDraw) makeMove = { draw: true };
      else if (id === "cancel_btn") selected = null;
      else if (id === "pass" && canPass) makeMove = { pass: true };
      else if (typeof id === "string" && id.startsWith("t-cell-")) {
        const cell = Number(id.slice(7));
        if (legal.includes(cell)) selected = cell === selected ? null : cell;
      }
    }
    if (makeMove) selected = null;

    const pieces = [], targets = [], labels = [];
    function label(id, text, x, y, size, color = "#f0f5f9") {
      labels.push({ id, text, x, y, font_size: size, color });
    }
    function button(id, text, x, type) {
      pieces.push(metroPiece(id, type, "actions", { x, y: 28 }, { text, aria_label: text, actions: ["tap"] }));
    }

    let status = T("title");
    if (over) {
      status = winner === null ? T("drawn")
        : winner === me ? T("you_won") : T("they_won", { name: nameOf(winner) });
    } else if (myTurn) status = T("your_turn");
    else if (current !== null) status = T("their_turn", { name: nameOf(current) });
    label("status", status, 14, 7, status.length > 32 ? 22 : 28, "#ffffff");

    (s.players || []).forEach(p => {
      const i = p.player_index;
      const score = (v.scores || {})[p.player_id];
      if (score === undefined) return;
      const x = 14 + (i % 3) * 166, y = 48 + Math.floor(i / 3) * 24;
      const name = Array.from(p.name || "").slice(0, 12).join("");
      const gain = v.lastPlacement && v.lastPlacement.points[p.player_id];
      label("score-" + i, (i + 1) + " " + name, x, y, 17, SEAT_COLORS[i]);
      label("points-" + i, String(score) + (gain ? " +" + gain : ""), x + 112, y, 17);
    });
    const pileCount = v.pile ?? 0;
    pieces.push(metroPiece("stockpile-b2", "stockpile_back", "header", { x: 90, y: 120 }));
    pieces.push(metroPiece("stockpile-b1", "stockpile_back", "header", { x: 86, y: 124 }));
    pieces.push(metroPiece("stockpile", canDraw ? "stockpile_draw" : "stockpile", "header", { x: 82, y: 128 },
      canDraw ? { text: T("pile_draw_label", { count: pileCount }), aria_label: T("pile_draw_label", { count: pileCount }), actions: ["tap"], z: 1 }
        : { text: T("pile_label", { count: pileCount }), aria_label: T("pile_label", { count: pileCount }), z: 1 }));
    label("hub-key", T("hub_key"), 165, 112, 19, "#ffd87c");

    let hint;
    if (over && s.end_reason === "player_left") hint = T("left");
    else if (over) hint = T("final_scores");
    else if (myTurn) {
      if (canPass) hint = T("pass_hint");
      else if (selected !== null) hint = T("confirm_hint");
      else if (useDrawn) hint = T("draw_hint");
      else if (drawn >= 0) hint = T("blocked_draw");
      else if (canDraw) hint = legal.length ? T("place_or_stack_hint") : T("tap_stack_draw");
      else hint = legal.length ? T("place_hint") : T("need_draw");
    } else if (current !== null) hint = T(me == null ? "spectating" : "hint_wait");
    if (hint) label("hint", hint, 14, 155, hint.length > 38 ? 16 : 20, "#ffffff");

    if (!over && myId !== null && pattern >= 0) {
      const tileLabel = T(useDrawn ? "drawn_tile" : "held_label");
      label("tile-label", tileLabel, 336, 112, tileLabel.length > 10 ? 15 : 18);
      pieces.push(metroPiece("hand-tile", "rail-" + pattern, "header",
        { x: 475, y: 146 }, { scale: 1.4, aria_label: tileLabel }));
    }

    pieces.push(metroPiece("hub", "hub", "board", { x: 250, y: 250 }, { text: "×2", aria_label: T("hub_key") }));
    for (let cell = 0; cell < 100; cell++) {
      const kind = cellKind(cell), pos = cellPoint(cell);
      if (kind === "center") continue;
      if (kind === "station") {
        const index = STATION_AT[cell], owner = (v.owners || [])[index];
        const scored = owner >= 0 && (v.scored || [])[index];
        const station = STATIONS[index];
        const end = cellPoint(neighbor(cell, station.side));
        const notch = { x: pos.x + (end.x - pos.x) * 0.34, y: pos.y + (end.y - pos.y) * 0.34 };
        pieces.push(metroPiece("station-" + cell, owner >= 0 ? "station" + owner : "neutral", "board", pos,
          { text: owner >= 0 ? String(owner + 1) : "", aria_label: T("station_label", { number: index + 1 }) }));
        if (owner >= 0) pieces.push(metroPiece("marker-" + cell, scored ? "complete" : "outbound", "board", notch, { z: 2 }));
      } else if (board[cell] >= 0) {
        pieces.push(metroPiece("tile-" + cell, "rail-" + board[cell], "board", pos));
      } else if (kind === "corner") {
        pieces.push(metroPiece("corner-" + cell, "corner", "board", pos));
      }
    }
    if (v.lastPlacement) {
      pieces.push(metroPiece("latest", "latest", "board", cellPoint(v.lastPlacement.cell), { z: 3 }));
    }
    for (const cell of legal) {
      if (cell === selected) continue;
      const row = Math.floor(cell / 10), column = "ABCDEFGH"[cell % 10 - 1];
      targets.push({
        id: "t-cell-" + cell, board: "board", position: cellPoint(cell), label: "",
        aria_label: T("square_label", { square: column + row }), color: "#79e8d4",
        hit_area: { x: -24, y: -24, width: 48, height: 48 },
      });
    }
    if (selected !== null) {
      const pos = cellPoint(selected);
      pieces.push(metroPiece("preview", "rail-" + pattern, "board", pos, { opacity: 0.85, z: 5 }));
      pieces.push(metroPiece("t-cell-" + selected, "latest", "board", pos,
        { z: 6, actions: ["tap"], aria_label: T("clear_square") }));
      button("build", T("place_btn"), 165, "act_small");
      button("cancel_btn", T("cancel_button"), 335, "act_small");
    }
    if (canPass) button("pass", T("pass_btn"), 250, "action");

    const result = { scene: { pieces, labels, targets }, local_state: { cell: selected, mc: s.move_count } };
    if (makeMove) result.make_move = makeMove;
    return result;
  },
};

// ===== WAVE20 LAYOUT FIX 2026-12-02: fixed frame, headroom, containment =====
// Presentation-only wrapper around the LIVE reducer (server untouched).
// The whole composition is uniformly scaled by S about the frame centre
// (the package's boards and piece types carry the matching transform in
// the builder, congkak FRAME_SCALE precedent); every piece is clamped
// inside its board; labels are clamped inside the viewport with >=18px
// headroom on every side; a resident status line is guaranteed; two
// inert anchor labels pin the content envelope to a single variant in
// every state. Shared position/hit_area objects are scaled once per call
// via per-call idempotence sets (chu-shogi/junqi addendum).
(function () {
  var S = 0.88, CX = 260.0, CY = 377.0, VW = 520, VH = 754;
  var BOARDS = {"board": [10, 188, 500, 500], "header": [0, 0, 520, 184], "actions": [10, 694, 500, 56]};
  var TYPES = {"station0": [47, 47], "station1": [47, 47], "station2": [47, 47], "station3": [47, 47], "station4": [47, 47], "station5": [47, 47], "hub": [98, 98], "neutral": [47, 47], "corner": [47, 47], "action": [228, 50], "secondary": [228, 50], "outbound": [15, 15], "complete": [15, 15], "latest": [47, 47], "rail-0": [50, 50], "rail-1": [50, 50], "rail-2": [50, 50], "rail-3": [50, 50], "rail-4": [50, 50], "rail-5": [50, 50], "rail-6": [50, 50], "rail-7": [50, 50], "rail-8": [50, 50], "rail-9": [50, 50], "rail-10": [50, 50], "rail-11": [50, 50], "rail-12": [50, 50], "rail-13": [50, 50], "rail-14": [50, 50], "act_small": [150, 50], "stockpile": [140, 46], "stockpile_draw": [140, 46], "stockpile_back": [140, 46]};
  var inner = gameUI.reduce;
  function scalePos(item, seenPos, seenHit) {
    var b = BOARDS[item.board]; if (!b) return;
    var at = item.position || {};
    if (at.cell !== undefined) return;
    if (!seenPos.has(at)) {
      seenPos.add(at);
      if (typeof at.x === "number" && typeof at.y === "number") {
        var sc = typeof item.scale === "number" ? item.scale : 1;
        var t = TYPES[item.type] || [42, 42];
        var hw = t[0] * sc * S / 2, hh = t[1] * sc * S / 2;
        var bw = b[2] * S, bh = b[3] * S;
        at.x *= S; at.y *= S;
        at.x = hw * 2 <= bw ? Math.min(Math.max(at.x, hw), bw - hw) : bw / 2;
        at.y = hh * 2 <= bh ? Math.min(Math.max(at.y, hh), bh - hh) : bh / 2;
      }
    }
    if (item.hit_area && !seenHit.has(item.hit_area)) {
      var h = item.hit_area; seenHit.add(h);
      h.x *= S; h.y *= S; h.width *= S; h.height *= S;
    }
  }
  gameUI.reduce = function (message, localState) {
    var r = inner(message, localState);
    if (!r || !r.scene) return r;
    var sc = r.scene;
    var seenPos = new Set(), seenHit = new Set();
    (sc.pieces || []).forEach(function (it) { scalePos(it, seenPos, seenHit); });
    (sc.targets || []).forEach(function (it) { scalePos(it, seenPos, seenHit); });
    (sc.paths || []).forEach(function (pa) {
      (pa.points || []).forEach(function (pt) { pt.x = CX + (pt.x - CX) * S; pt.y = CY + (pt.y - CY) * S; });
      if (pa.width) pa.width *= S;
    });
    var labels = sc.labels || (sc.labels = []);
    var hasGuide = false;
    labels.forEach(function (l) {
      if (/hint|status|goal/.test(l.id || "") && l.text && String(l.text).trim()) hasGuide = true;
      if (typeof l.x === "number") l.x = Math.round((CX + (l.x - CX) * S) * 10) / 10;
      if (typeof l.y === "number") l.y = Math.round((CY + (l.y - CY) * S) * 10) / 10;
      if (typeof l.font_size === "number") l.font_size = Math.round(l.font_size * S * 10) / 10;
      var f = typeof l.font_size === "number" ? l.font_size : 12;
      if (l.x < 18) l.x = 18;
      if (l.x > VW - 18) l.x = VW - 18;
      if (l.y - f < 18) l.y = f + 18;
      if (l.y > VH - 18) l.y = VH - 18;
    });
    if (!hasGuide) {
      var txt = "";
      try {
        var ss = (typeof SOURCE_STRINGS !== "undefined") ? SOURCE_STRINGS : {};
        txt = ss.spectating || ss.title || "";
      } catch (e) {}
      labels.push({ id: "status", text: txt || " ", x: 24, y: VH - 20, font_size: 16, color: "#ffffff" });
    }
    labels.push({ id: "w20a1", text: "·", x: 18, y: 20, font_size: 2, color: "#888888" });
    labels.push({ id: "w20a2", text: "·", x: VW - 19, y: VH - 18, font_size: 2, color: "#888888" });
    return r;
  };
})();
