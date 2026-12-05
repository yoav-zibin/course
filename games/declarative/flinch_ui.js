"use strict";

const CARD_WIDTH = 48;
const CARD_HEIGHT = 62;
// The package supplies SOURCE when it bundles this reducer.

function fitText(text, max) {
  const chars = Array.from(String(text));
  return chars.length <= max ? chars.join("") : chars.slice(0, max - 1).join("") + "…";
}

function wrap(text, max) {
  const words = text.match(/[⺀-鿿＀-￯]|[^\s⺀-鿿＀-￯]+|\s+/g) || [];
  const lines = [];
  let line = "", width = 0;
  for (const word of words) {
    const length = word.length * (/^[⺀-鿿＀-￯]/.test(word) ? 2 : 1);
    if (width + length > max && line.trim() && word.trim()) {
      lines.push(line.trim());
      line = "";
      width = 0;
    }
    line += word;
    width += length;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

function cardNumber(card) {
  return Number(card.slice(1));
}

function spotKey(ref) {
  return ref && ref.join(":");
}

const gameUI = {
  reduce(message, localState) {
    const m = message.type === "ui_event" ? message.state_changed : message;
    const view = m.view || m.state;
    const t = (key, params = {}) => (m.strings?.[key] || SOURCE[key] || key)
      .replace(/\{(\w+)\}/g, (token, name) => params[name] ?? token);
    const name = seat => fitText(m.players?.[seat]?.name || t("seat", {n: seat + 1}), 20);
    const active = !view.over && !m.replay && m.status === "ongoing" && m.acting_for_player_index === view.cur;
    const legal = active ? view.legal : [];
    const sources = new Set(legal.filter(option => option.from).map(option => spotKey(option.from)));
    const plays = new Set(legal.filter(option => option.move.src).map(option => spotKey(option.from)));
    let selected = localState?.moveCount === m.move_count ? localState.selected : null;
    if (!sources.has(selected)) selected = null;
    const options = () => legal.filter(option => spotKey(option.from) === selected || !option.from);
    let move;
    const event = message.type === "ui_event" ? message.event : null;
    if (event?.type === "tap" && active) {
      if (event.id === "clear") selected = null;
      else if (event.id.startsWith("s.")) {
        const key = event.id.slice(2);
        if (sources.has(key)) selected = key === selected ? null : key;
      } else if (event.id.startsWith("m.")) {
        const option = options().find(option => event.id === "m." + legal.indexOf(option));
        if (option) {
          move = option.move;
          selected = null;
        }
      }
    }

    const panels = Object.fromEntries(view.panels.map(panel => [panel.id, panel.items]));
    const pieces = [], labels = [], targets = [], controls = [], paths = [];
    const spots = {};
    const viewer = m.acting_for_player_index ?? m.my_player_index;
    // The server puts seat 0's public stock and reserve first for spectators.
    const seat = viewer ?? 0;
    const last = view.last;
    const finished = view.over || m.status === "over";
    const ink = "#e9f7ee", muted = "#b9d9c9", amber = "#ffe49a", mint = "#aef1c6";
    const label = (id, text, x, y, size, color = ink) =>
      labels.push({id, text, x, y, font_size: size, color});
    function paragraph(id, text, x, y, size, color, lineLength) {
      wrap(text, lineLength).slice(0, 2).forEach((line, i) =>
        label(id + "_" + i, line, x, y + i * (size + 2), size, color));
    }

    let status;
    if (view.over && view.winners.length === 1) status = t("over_wins", {name: name(view.winners[0])});
    else if (view.over && view.winners.length > 1) status = t("flinch_tie");
    else if (finished) status = t("over_none");
    else if (m.replay) status = t("replay", {index: m.replay.index, total: m.replay.total});
    else status = active ? t("flinch_turn", {name: name(view.cur)}) : t("waiting_for", {names: name(view.cur)});
    paragraph("status", status, 14, 9, 19, amber, 33);

    let prompt = t("flinch_goal");
    if (view.over && view.winners.length === 1) {
      prompt = t(view.scores[view.winners[0]] === 0 ? "flinch_empty_win" : "flinch_limit_win");
    } else if (view.over && view.winners.length > 1) prompt = t("flinch_limit_tie");
    else if (active && selected) {
      const canPlay = plays.has(selected), canDiscard = selected.startsWith("hand:");
      prompt = t(canPlay && canDiscard ? "flinch_both" : canPlay ? "flinch_play" : "flinch_discard");
    } else if (active && sources.size) prompt = t(plays.size ? "flinch_choose" : "flinch_no_play");
    else if (active) prompt = t("flinch_empty_hand");
    paragraph("prompt", prompt, 14, 53, 15, ink, 41);

    function card(panel, i, x, y, caption, captionColor, location) {
      const key = panel + ":" + i;
      const item = panels[panel][i];
      const value = !item.c ? t("empty") : item.c === "back" ? t("hidden_card") : String(cardNumber(item.c));
      const aria = t("flinch_card_at", {place: location, value});
      const emphasis = (panel === "piles" && last?.kind === "play" && last.pile === i)
        || (panel === "side" && last?.kind === "discard" && last.seat === seat && last.pile === i);
      const entry = {id: key, type: item.c ? "card" : "slot", board: "table", position: {x, y},
        aria_label: aria, actions: [], selected: selected === key};
      if (item.c) entry.asset = item.c;
      if (emphasis && !m.replay) entry.animation = {kind: "pulse", key: "move-" + m.move_count};
      pieces.push(entry);
      spots[key] = {x, y, aria};
      if (caption) label("cap_" + key, caption, x - 22, y + 34, 14, captionColor);
    }

    const buildTitle = t("flinch_build");
    paragraph("build", buildTitle, 14, 100, 16, mint, 38);
    panels.piles.forEach((item, i) => {
      const needed = item.cap.p.v;
      card("piles", i, 48 + 87 * i, 163, "→ " + needed, mint,
        t("flinch_build_slot", {n: i + 1, value: needed}));
    });

    const stockTitle = t(viewer == null ? "flinch_public_stock" : "flinch_stock");
    const sideTitle = t(viewer == null ? "flinch_public_side" : "side_piles");
    paragraph("stock", stockTitle, 14, 225, 14, mint, 13);
    paragraph("side", sideTitle, 107, 225, 15, mint, 30);
    card("stock", 0, 42, 291, "×" + view.scores[seat], amber, stockTitle);
    panels.side.forEach((item, i) =>
      card("side", i, 126 + 65 * i, 291, item.c ? (i + 1) + " · " + item.cap.t : String(i + 1), muted,
        t("flinch_side_slot", {n: i + 1})));

    const handTitle = t(viewer == null ? "flinch_public_hand" : "your_hand");
    paragraph("hand", handTitle, 14, 349, 16, mint, 38);
    panels.hand.forEach((_, i) => card("hand", i, 42 + 69 * i, 402, "", ink, handTitle));

    if (last) {
      const key = last.kind === "play" ? last.card === 15 ? "flinch_last_clear" : "flinch_last_play"
        : last.kind === "discard" ? "flinch_last_discard" : "flinch_last_pass";
      paragraph("last", t(key, {name: name(last.seat), value: cardNumber(last.card || "n0"), n: last.pile + 1}),
        14, 443, 14, amber, 45);
    } else if (!finished) {
      const turn = panels.info[0].p;
      paragraph("progress", t("info_round", {n: turn.turn, total: turn.total}), 14, 443, 14, muted, 45);
    }

    const stocks = [...panels.others];
    stocks.splice(seat, 0, panels.stock[0]);
    paragraph("stock_counts", t("flinch_counts"), 14, 482, 15, mint, 39);
    stocks.forEach((item, s) => {
      const x = 14 + 116 * (s % 3), y = 505 + Math.floor(s / 3) * 33;
      label("seat_" + s, fitText(name(s), 13), x, y, 13, !finished && s === view.cur ? amber : ink);
      const top = item.c ? cardNumber(item.c) : "–";
      label("score_" + s, top + " / " + view.scores[s], x, y + 14, 13, muted);
    });

    function target(id, key, action, color, fill) {
      const {x, y, aria} = spots[key];
      const w = CARD_WIDTH / 2 + 1, h = CARD_HEIGHT / 2 + 1;
      const points = [{x: -w, y: -h}, {x: w, y: -h}, {x: w, y: h}, {x: -w, y: h}];
      const outline = points.map(point => ({x: x + point.x, y: y + point.y}));
      paths.push({id: "outline-" + id, points: [...outline, outline[0]], color, width: 2});
      targets.push({id, board: "table", position: {x, y}, aria_label: action + " · " + aria, color: fill,
        hit_shape: {kind: "polygon", points}});
    }
    options().forEach(option => {
      const id = "m." + legal.indexOf(option);
      if (option.at) target(id, spotKey(option.at), t(option.k),
        option.move.src ? "#83f5a7" : "#ffd171", option.move.src ? "#43e38c59" : "#ffc65b66");
      else controls.push({id, kind: "button", label: t(option.k)});
    });
    for (const key of sources) {
      const picked = selected === key;
      target("s." + key, key, t(picked ? "cancel" : "select"),
        picked ? "#93d6ff" : plays.has(key) ? "#83f5a7" : "#ffd171",
        picked ? "#52b8ff73" : plays.has(key) ? "#43e38c55" : "#ffe0a837");
    }
    if (selected) controls.push({id: "clear", kind: "button", label: t("cancel")});
    const result = {scene: {pieces, labels, targets, controls, paths},
      local_state: {moveCount: m.move_count, selected}};
    if (move !== undefined) result.make_move = move;
    return result;
  },
};
