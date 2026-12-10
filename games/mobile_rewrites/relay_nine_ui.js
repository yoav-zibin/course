const LANES = ["🌙", "🔥", "🌊"];
const INK = "#e8f4fa";
const ACCENT = "#8ee8d7";
const WARNING = "#ffd49a";

const gameUI = {
  reduce(message) {
    const event = message.type === "ui_event" ? message.event : null;
    const input = event ? message.state_changed : message;
    const view = input.view || input.state;
    const scene = {pieces:[], labels:[]};
    const result = {scene};
    if (!view?.relay) return result;
    const {cells, hull, round, incoming, queued, last, hits} = view.relay;
    const t = (key, values = {}) => (input.strings?.[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const player = seat => {
      const name = input.players?.find(p => p.player_index === seat)?.name;
      if (!name) return t("seat", {seat:seat + 1});
      const letters = Array.from(name);
      return letters.length > 16 ? letters.slice(0, 15).join("") + "…" : name;
    };
    const ongoing = !view.over && (input.status === "ongoing" || input.replay);
    const active = ongoing && !input.replay && input.acting_for_player_index === view.seat;
    const legal = new Set(active ? view.options.map(o => o.index) : []);
    const line = (id, text, y, font_size, color = INK) =>
      scene.labels.push({id, text, x:14, y, font_size, color});
    const piece = (id, type, x, y, text, aria_label, enabled = false, animation) =>
      scene.pieces.push({id, board:"table", type, position:{x, y}, text, aria_label,
        actions:enabled ? ["tap"] : [], ...(animation ? {animation} : {})});
    const action = (index, type, x, y, text, aria) => {
      const id = "action_" + index;
      const enabled = legal.has(index);
      const animation = last?.index === index
        ? {kind:"pulse", key:"action_" + view.step, duration_ms:430} : undefined;
      piece(id, enabled ? type : type + "_idle", x, y, text, aria, enabled, animation);
      if (enabled && event?.type === "tap" && event.id === id) result.make_move = {index};
    };

    const heading = view.over ? t(hull === 0 ? "lost" : "won") :
      ongoing ? t("wave", {wave:round + 1}) : t("waiting");
    line("wave", heading, 12, 23, hull <= 1 ? WARNING : ACCENT);
    line("turn", ongoing ? (active ? t("your_turn") : t("turn", {player:player(view.seat)})) :
      view.over ? t("waves_resolved", {wave:round}) : "", 43, 17);
    line("hull", t("hull", {hull}), 69, 20, hull <= 2 ? WARNING : INK);

    for (const [lane, symbol] of LANES.entries()) {
      const x = 64 + 116 * lane;
      const left = Math.max(0, incoming[lane] - queued[lane]);
      const values = {lane:symbol, charge:cells[lane], threat:incoming[lane], left};
      piece("lane_" + lane, "lane", x, 108, symbol + "  " + cells[lane] + "/5", t("lane_charge", values));
      if (ongoing) {
        piece("threat_" + lane, left ? "threat" : "clear", x, 145,
          "⚠ " + left + "/" + incoming[lane], t("threats", values));
        action(lane, "charge", x, 198, t("charge", {gain:Math.min(2, 5 - cells[lane])}),
          t("charge_lane", values));
        action(lane + 3, left ? "intercept" : "guard", x, 250, t("intercept"),
          t("intercept_lane", values));
      }
    }
    if (ongoing) action(6, "repair", 180, 302, t(hull < 5 ? "repair" : "hull_full"), t("repair_aria"));

    const feedbackY = ongoing ? 341 : 148;
    if (last) {
      const values = {player:player(last.seat), lane:LANES[last.index % 3], gain:last.gain};
      const key = last.index < 3 ? "charged" : last.index < 6 ? "queued" : "repaired";
      line("last", t(key, values), feedbackY, 15);
    } else if (ongoing) {
      line("last", t("threat_legend"), feedbackY, 15);
    }
    if (hits !== null) line("resolution", t("resolution", {wave:round, hits}), feedbackY + 23, 15,
      hits ? WARNING : ACCENT);
    return result;
  },
};
