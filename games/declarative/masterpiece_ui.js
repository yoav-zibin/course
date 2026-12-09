const gameUI = {
  reduce(message) {
    const event = message.type === "ui_event" ? message.event : null;
    const state = event ? message.state_changed : message;
    const {view, strings = {}} = state;
    const scene = {pieces: [], labels: [], paths: [], controls: []};
    const t = (key, values = {}) => (strings[key] ?? key).replace(
      /\{(\w+)\}/g, (token, arg) => String(values[arg] ?? token));
    const label = (id, text, x, y, font_size, color = "#f8f1e6") => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const divider = (id, y) => {
      scene.paths.push({id, points: [{x: 20, y}, {x: 400, y}], color: "#887258", width: 1});
    };
    const read = item => t(item.k, item.p);
    const panel = id => view.panels.find(entry => entry.id === id);
    const names = state.players.map(({name}) => {
      const chars = Array.from(name);
      return chars.length > 13 ? chars.slice(0, 12).join("") + "…" : name;
    });
    const seats = view.winners.map(seat => names[seat]);
    const turn = state.turn_of_player_indices || [];
    const done = view.over || state.status === "over";
    const active = !done && !state.replay && state.status === "ongoing" &&
      state.acting_for_player_index === view.cur && turn.includes(view.cur);
    const lot = panel("lot");
    const recap = panel("recap");

    label("heading", lot ? read(lot.items[0]) : t("auction_closed"), 20, 16, 27, "#ffdc98");
    const status = done
      ? seats.length === 1 ? t("over_wins", {name: seats[0]})
        : seats.length > 1 ? t("shared_win") : t("over_none")
      : active ? t("seal_bid") : t("waiting_for", {names: turn.map(seat => names[seat]).join(", ")});
    label("status", status, 20, 53, 20);
    if (lot) {
      label("estimate", read(lot.items[1]), 20, 85, 20);
      label("bid_progress", read(lot.items[2]), 20, 113, 18, "#ebd5b8");
    }
    if (state.replay) label("replay", t("replay", state.replay), 20, lot ? 138 : 85, 14, "#ebd5b8");
    divider("portfolio_rule", 161);

    label("coins_heading", t("cash_column"), 202, 174, 16, "#ebd5b8");
    label("art_heading", t("art_column"), 272, 174, 16, "#ebd5b8");
    label("total_heading", t("total_column"), 344, 174, 16, "#ebd5b8");
    panel("portfolio").items.forEach(({p}, seat) => {
      const y = 201 + seat * 28;
      const highlighted = done ? view.winners.includes(seat) : seat === view.cur;
      const color = highlighted ? "#ffdc98" : "#f8f1e6";
      if (highlighted) scene.pieces.push({id: "highlight_" + seat, type: "seat_highlight",
        board: "table", position: {x: 210, y: y + 10}, actions: []});
      const name = seat === state.my_player_index ? t("player_you", {name: names[seat]}) : names[seat];
      label("seat_" + seat, name, 20, y, 17, color);
      label("coins_" + seat, String(p.coins), 202, y, 19, color);
      label("art_" + seat, String(p.art), 272, y, 19, color);
      label("score_" + seat, String(p.total), 344, y, 19, color);
    });
    if (recap) {
      divider("sale_rule", 313);
      const result = recap.items[0].p;
      label("sale", t("sale_winner", {lot: result.lot, name: names[result.seat - 1]}), 20, 325, 18);
      label("sale_values", read(recap.items[1]), 20, 351, 17, "#ebd5b8");
    }

    const legal = active ? view.legal : [];
    for (const entry of legal) {
      scene.controls.push({id: "bid_" + entry.move.bid, kind: "button", label: read(entry)});
    }
    const chosen = event?.type === "tap" && legal.find(entry => event.id === "bid_" + entry.move.bid);
    return {scene, ...(chosen ? {make_move: chosen.move} : {})};
  },
};
