const SEAT_COLORS = ["#7bb8ff", "#ffdc70", "#ff899b", "#80deaf"];

const gameUI = {
  reduce(message, previous) {
    const match = message.type === "ui_event" ? message.state_changed : message;
    const view = match.view || match.state;
    const tap = message.event?.type === "tap" ? message.event.id : null;
    const actor = match.acting_for_player_index;
    const turn = view.currentPlayer;
    const over = view.finished || match.status === "over";
    const active = !over && !match.replay && actor === turn &&
      match.turn_of_player_indices?.includes(actor);
    const placing = view.phase === "placement";
    const sources = view.legal?.moves || {};
    const placements = new Set(active ? view.legal?.placements : []);
    const t = (key, values = {}) =>
      match.strings[key].replace(/\{(\w+)\}/g, (_, field) => values[field]);
    const name = seat => match.players?.[seat]?.name || t("seat_name", {seat:seat + 1});
    const shortName = (seat, limit) => {
      const chars = Array.from(name(seat));
      return chars.length > limit ? chars.slice(0, limit - 1).join("") + "…" : name(seat);
    };

    const sameTurn = previous?.moveCount === match.move_count && previous.actor === actor;
    let from = active && sameTurn && sources[previous.from]?.length ? previous.from : null;
    const origin = /^penguin_(\d+)$/.exec(tap || "");
    if (active && origin && sources[Number(origin[1])]?.length) {
      const cell = Number(origin[1]);
      from = from === cell ? null : cell;
    }
    const destinations = new Set(sources[from]);
    const scene = {pieces:[], labels:[]};
    const label = (id, text, x, y, font_size, color = "#eef8ff") =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, tile, text, aria_label, actions, extra = {}) =>
      scene.pieces.push({id, type, board:"board", position:{cell:String(tile.id)},
        text, aria_label, actions, ...extra});

    const winners = view.winners || [];
    const status = over
      ? winners.length === 1 ? t("wins", {name:shortName(winners[0], 21)})
        : winners.length > 1 ? t("draw") : t("ended")
      : active ? t("your_turn", {name:shortName(turn, 18)})
        : t("turn", {name:shortName(turn, 21)});
    label("status", status, 14, 9, 25, over ? "#eef8ff" : SEAT_COLORS[turn]);
    view.scores.forEach((score, seat) => {
      const marker = over ? winners.includes(seat) ? "★ " : "" : seat === turn ? "› " : "";
      label("score_" + seat, marker + t("score", {seat:seat + 1, name:shortName(seat, 12), fish:score}),
        14 + 220 * (seat % 2), 43 + 24 * Math.floor(seat / 2), 18, SEAT_COLORS[seat]);
    });

    const hint = over ? view.finished ? t("final_fish") : ""
      : !active ? t(placing ? "placing" : "sliding")
      : placing ? t("place", {number:view.penguinsPlaced[turn] + 1})
      : from === null ? t("select") : t("destination", {fish:view.tiles[from].fish});
    if (hint) label("hint", hint, 14, 96, 19);

    let move;
    for (const tile of view.tiles) {
      if (tile.removed) continue;
      const fish = String(tile.fish);
      const place = placements.has(tile.id);
      const slide = destinations.has(tile.id);
      const enabled = place || slide;
      const floeId = "floe_" + tile.id;
      piece(floeId, enabled ? "legal_ice" : "ice", tile, tile.penguin < 0 ? fish : "",
        t(place ? "place_floe" : slide ? "slide_floe" : "floe", {floe:tile.id + 1, fish:tile.fish}),
        enabled ? ["tap"] : []);
      if (tap === floeId && enabled) {
        move = place ? {kind:"place", id:tile.id} : {kind:"move", from, to:tile.id};
      }
      if (tile.penguin >= 0) {
        const movable = active && !!sources[tile.id]?.length;
        piece("penguin_" + tile.id, "seat" + tile.penguin, tile, (tile.penguin + 1) + "·" + fish,
          t("penguin", {name:name(tile.penguin), floe:tile.id + 1, fish:tile.fish}),
          movable ? ["tap"] : [], {z:2, selected:tile.id === from});
      }
    }

    const result = {scene, local_state:{moveCount:match.move_count, actor, from}};
    if (move) result.make_move = move;
    return result;
  }
};
