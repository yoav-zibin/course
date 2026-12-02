// Three Thirteen presentation. Pure JSON in, JSON scene out. The shared rules are prepended by the
// builder (they arrange your hand into sets for you).
//
// Layout (600 x 900): status, hint, the round and its wild card, everyone's total; the table (the
// other players, stock and discard, the last round's scores); your hand, already arranged: each set
// underlined, then the cards that would still count. Tap the stock or the discard to draw; to
// discard, tap a card (it rises), then ✓ or the same card again.
var SEAT_HEX = ['#FF5FA2', '#FFD84D', '#5FD4FF', '#C6F432', '#B49BFF', '#FF9F4D'];
var SEAT_KEYS = ['rose', 'gold', 'sky', 'lime', 'violet', 'amber'];
var SUIT_SYMBOL = {S: '♠', H: '♥', D: '♦', C: '♣'};
var HAND_Y = 470;

function fill(text, values) {
  return String(text).replace(/\{(\w+)\}/g, function (match, key) { return values[key] === undefined ? match : String(values[key]); });
}

var gameUI = {
  reduce: function (message, local) {
    var m = message.type === 'ui_event' ? message.state_changed : message;
    var S = Object.assign({}, SOURCE_STRINGS, m.strings || {});
    var view = m.view, event = message.type === 'ui_event' ? message.event : null;
    var players = m.players || [], n = view.hand_counts.length;
    var me = view.my_seat === null ? 0 : view.my_seat;
    var colorName = function (seat) { return S['color_' + SEAT_KEYS[seat]]; };
    var plainName = function (seat) { var p = players[seat]; return p && p.name ? p.name : fill(S.player, {n: seat + 1}); };
    var name = function (seat) {
      var label = fill(S.seat_name, {color: colorName(seat), name: plainName(seat)});
      return seat === m.my_player_index ? fill(S.you, {name: label}) : label;
    };
    var rankText = function (c) { return c[0] === 'T' ? '10' : c[0]; };
    var short = function (c) { return rankText(c) + SUIT_SYMBOL[c[1]]; };
    var cardName = function (c) { return fill(S.card_label, {rank: S['rank_' + c[0]] || rankText(c), suit: S['suit_' + c[1]]}); };
    var wildNow = function (c) { return isWild(c, view.round); };
    var cardType = function (c, size) { return size + (wildNow(c) ? '_wild' : c[1] === 'D' || c[1] === 'H' ? '_red' : '_black'); };
    var over = m.status === 'over' || view.over;
    var seat = view.to_move;
    var acting = !over && m.status === 'ongoing' && !m.replay && m.acting_for_player_index === seat && view.my_seat === seat;
    var hand = view.my_hand || [];
    var key = view.round + ':' + seat + ':' + view.phase + ':' + hand.join('');
    if (!local || local.key !== key) local = {key: key, pick: null};
    var result = {};
    if (event && acting && (event.type === 'tap' || event.type === 'drop')) {
      var id = event.type === 'drop' ? event.target_id : event.id, match;
      if (id === 'draw_stock' && view.phase === 'draw') result.make_move = {draw: 'stock'};
      else if (id === 'draw_discard' && view.phase === 'draw' && view.discard_top) result.make_move = {draw: 'discard'};
      else if (view.phase === 'discard' && (match = /^discard_(\w\w)$/.exec(id)) && hand.indexOf(match[1]) >= 0) {
        if (local.pick === match[1]) result.make_move = {discard: match[1]};
        else local = Object.assign({}, local, {pick: match[1]});
      } else if (view.phase === 'discard' && id === 'confirm' && local.pick) result.make_move = {discard: local.pick};
    }

    var pieces = [], targets = [], labels = [];
    // ---- the other players ----
    var k = 0;
    for (var s = 0; s < n; s++) {
      if (s === me && view.my_seat !== null) continue;
      var text = (s === seat && !over ? '▸ ' : '') + plainName(s) + ' · ' + fill(S.cards, {count: view.hand_counts[s]}) + (view.out === s ? ' · ' + S.out_tag : '');
      labels.push({id: 'seat-' + s, text: text, x: 14 + (k % 3) * 196, y: 104 + Math.floor(k / 3) * 18, font_size: 13, color: SEAT_HEX[s]});
      k++;
    }
    // ---- stock and discard ----
    pieces.push({id: 'stock', type: 'back', board: 'table', position: {x: 90, y: 110}, text: String(view.stock_count), z: 1, actions: [],
                 aria_label: fill(S.stock, {count: view.stock_count})});
    if (view.discard_top) pieces.push({id: 'discard-top', type: cardType(view.discard_top, 'card'), board: 'table', position: {x: 200, y: 110},
                                       text: short(view.discard_top), z: 1, actions: [], aria_label: fill(S.discard_label, {card: cardName(view.discard_top)})});
    if (acting && view.phase === 'draw') {
      targets.push({id: 'draw_stock', board: 'table', position: {x: 90, y: 110}, asset: 'ring', hit_area: {x: -34, y: -46, width: 68, height: 92}, aria_label: S.draw_stock});
      if (view.discard_top) targets.push({id: 'draw_discard', board: 'table', position: {x: 200, y: 110}, asset: 'ring', hit_area: {x: -34, y: -46, width: 68, height: 92},
                                          aria_label: fill(S.take_discard, {card: cardName(view.discard_top)})});
    }
    labels.push({id: 'wild', text: fill(S.wild_line, {rank: S['rank_' + view.wild] || (view.wild === 'T' ? '10' : view.wild)}), x: 270, y: 100 + 80, font_size: 15, color: '#B49BFF'});
    var lastText = view.last ? S['last_' + view.last.kind] : null;
    if (lastText) labels.push({id: 'last', text: fill(lastText, {name: name(view.last.seat), card: view.last.card ? short(view.last.card) : ''}), x: 270, y: 100 + 104, font_size: 13, color: '#9AA3B8'});
    // The last round's scores, until the first move of the new round.
    var h = view.history.length ? view.history[view.history.length - 1] : null;
    if (h && (over || view.last === null)) {
      labels.push({id: 'round-title', text: fill(S.round_result, {round: h.round + 1}), x: 14, y: 100 + 190, font_size: 14, color: '#C6F432'});
      h.scores.forEach(function (sc, p) {
        labels.push({id: 'round-' + p, text: fill(p === h.out ? S.round_line_out : S.round_line, {name: name(p), points: sc}),
                     x: 14 + (p % 2) * 290, y: 100 + 214 + Math.floor(p / 2) * 20, font_size: 13, color: SEAT_HEX[p]});
      });
    }

    // ---- your hand, arranged into sets ----
    var pick = acting && view.phase === 'discard' ? local.pick : null;
    if (view.my_seat !== null && view.my_best) {
      var best = view.my_best;
      labels.push({id: 'hand-title', text: fill(best.points ? S.hand_title : S.hand_title_out, {points: best.points, sets: best.sets.length}),
                   x: 14, y: HAND_Y + 4, font_size: 14, color: best.points ? '#EEF0F5' : '#C6F432'});
      var order = [];
      best.sets.forEach(function (set, si) { set.forEach(function (c) { order.push({c: c, set: si}); }); });
      best.deadwood.forEach(function (c) { order.push({c: c, set: -1}); });
      var cols = Math.max(7, Math.ceil(order.length / 2)), spacing = 576 / cols;
      var counts = {};
      order.forEach(function (o, i) {
        var row = Math.floor(i / cols), col = i % cols;
        var occurrence = counts[o.c] = (counts[o.c] || 0) + 1;
        var raised = pick === o.c && occurrence === 1;
        var pos = {x: 12 + spacing / 2 + col * spacing, y: 92 + row * 140 - (raised ? 16 : 0)};
        pieces.push({id: 'h-' + i, type: cardType(o.c, 'card'), board: 'hand', position: pos, z: 2 + i, text: short(o.c), actions: [],
                     aria_label: cardName(o.c) + (o.set >= 0 ? ' · ' + fill(S.in_set, {n: o.set + 1}) : ' · ' + S.counts)});
        // Underlines alternate colours so each set stands out from the next.
        if (o.set >= 0) pieces.push({id: 'bar-' + i, type: 'setbar' + (o.set % 2), board: 'hand', position: {x: pos.x, y: 92 + row * 140 + 54}, z: 1, actions: [], aria_label: fill(S.in_set, {n: o.set + 1})});
        if (acting && view.phase === 'discard' && occurrence === 1) {
          targets.push({id: 'discard_' + o.c, board: 'hand', position: pos, asset: raised ? 'ring_on' : 'ring',
                        hit_area: {x: -spacing / 2, y: -46, width: spacing, height: 92}, aria_label: fill(S.discard_card, {card: cardName(o.c)})});
        }
      });
      if (pick) targets.push({id: 'confirm', board: 'hand', position: {x: 300, y: 380}, color: '#ffd2a6', label: fill(S.confirm_btn, {card: short(pick)}),
                              hit_area: {x: -100, y: -26, width: 200, height: 52}, aria_label: S.confirm_label});
    }

    // ---- status, hint, round, totals ----
    var status, hint = '';
    if (over) {
      var ws = view.winners || [];
      status = ws.length > 1 ? S.shared_win : ws[0] === m.my_player_index ? S.you_win : fill(S.player_wins, {name: name(ws[0])});
    } else if (acting && view.phase === 'draw') status = S.draw_turn;
    else if (acting) {
      status = S.discard_turn;
      hint = pick ? fill(S.confirm_hint, {card: cardName(pick)}) : S.discard_hint;
    } else status = view.my_seat === null ? S.watching : fill(S.waiting, {name: name(seat)});
    if (!over && view.out !== null) hint = view.out === me ? S.you_are_out : fill(S.someone_out, {name: name(view.out)});
    labels.push({id: 'status', text: status, x: 14, y: 6, font_size: 18, color: over ? '#EEF0F5' : SEAT_HEX[seat]});
    if (hint) labels.push({id: 'hint', text: hint, x: 14, y: 30, font_size: 13, color: view.out !== null ? '#FFD84D' : '#9AA3B8'});
    labels.push({id: 'round', text: fill(S.meta, {round: view.round + 1, rounds: view.rounds, dealt: view.dealt}), x: 14, y: 50, font_size: 13, color: '#C6F432'});
    var slot = 600 / Math.min(n, 3);
    for (var p = 0; p < n; p++) {
      labels.push({id: 'total-' + p, text: (p === m.my_player_index ? fill(S.you, {name: colorName(p)}) : colorName(p)) + ' ' + view.totals[p],
                   x: 10 + (p % 3) * slot, y: 70 + Math.floor(p / 3) * 16, font_size: 13, color: SEAT_HEX[p]});
    }
    result.scene = {pieces: pieces, targets: targets, labels: labels, controls: [], paths: []};
    result.local_state = local;
    return result;
  }
};
