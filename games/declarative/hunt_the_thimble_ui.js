// The room panel exposes only searched spots and the authoritative legal moves.
const gameUI = {
  reduce(message) {
    const event = message.type === "ui_event" ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const room = view.panels.find(panel => panel.id === "grid");
    const strings = {...SOURCE, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg]));
    const name = seat => {
      const full = state.players[seat]?.name ?? "";
      const chars = Array.from(full);
      return chars.length > 16 ? chars.slice(0, 15).join("") + "…" : full;
    };
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const line = (id, text, y, size, color = "#f7eee0") => {
      const width = Array.from(text).reduce((total, char) => total + (/[^\u0000-\u04ff]/u.test(char) ? 1 : 0.62), 0);
      scene.labels.push({id, text, x: 12, y, font_size: Math.min(size, 336 / width), color});
    };
    const turn = state.turn_of_player_indices || [];
    const finished = view.over || state.status === "over";
    const active = !finished && !state.replay && state.status === "ongoing" &&
      state.acting_for_player_index === view.cur && turn.includes(view.cur);
    const last = view.last;
    const winner = view.winners[0];
    const status = state.replay ? t("replay", state.replay)
      : finished ? winner === undefined ? t("over_none") : t("over_wins", {name: name(winner)})
      : active ? t("hunt_your_turn", {name: name(view.cur)})
      : turn.length ? t("waiting_for", {names: name(turn[0])}) : t("waiting_platform");

    line("status", status, 13, 18);
    if (active) line("search", t("hunt_prompt"), 39, 16);
    if (last) {
      const spot = last.cell + 1;
      const clue = room.items[last.cell].k;
      const feedback = clue === "found"
        ? t("hunt_found", {name: name(last.seat), spot})
        : t("hunt_last", {name: name(last.seat), spot, clue: t(clue)});
      line("last", feedback, 66, 15, "#ffdb91");
    } else if (!finished) {
      line("goal", t("hunt_goal"), 66, 15, "#ffdb91");
    }

    const moves = new Map();
    const legal = new Map(active ? view.legal.map(({move}) => [move.cell, move]) : []);
    room.items.forEach((item, cell) => {
      const spot = cell + 1;
      const id = "spot_" + cell;
      const position = {x: 44 + (cell % room.cols) * 68, y: 123 + Math.floor(cell / room.cols) * 63};
      const available = legal.has(cell);
      const clue = item.k;
      const description = clue ? t("hunt_marked", {spot, clue: t(clue)}) : t("hunt_search", {spot});
      const piece = {id, type: clue || (available ? "available" : "closed"), board: "room",
        position, text: String(spot), aria_label: description, actions: []};
      if (last?.cell === cell) {
        const {x, y} = position;
        scene.paths.push({id: "last_outline", width: 2, color: "#ffdb91", points: [
          {x: x - 32, y: y - 30}, {x: x + 32, y: y - 30}, {x: x + 32, y: y + 30},
          {x: x - 32, y: y + 30}, {x: x - 32, y: y - 30},
        ]});
        if (!state.replay) piece.animation = {kind: "pulse", key: "search-" + state.move_count};
      }
      scene.pieces.push(piece);
      if (clue) {
        scene.pieces.push({id: id + "_clue", type: "clue_" + clue, board: "room",
          position: {x: position.x, y: position.y + 15}, text: t(clue),
          aria_label: description, actions: []});
      }
      if (available) {
        const target = "search_" + cell;
        moves.set(target, legal.get(cell));
        scene.targets.push({id: target, board: "room", position, aria_label: description,
          color: "#ffffff02", hit_shape: {kind: "polygon", points: [
            {x: -32, y: -29}, {x: 32, y: -29}, {x: 32, y: 29}, {x: -32, y: 29},
          ]}});
      }
    });

    line("legend_hot", t("hunt_hot_distance"), 352, 14, "#ffb7a0");
    line("legend_warm", t("hunt_warm_distance"), 372, 14, "#ffe0a0");
    line("legend_cold", t("hunt_cold_distance"), 392, 14, "#bde6ff");

    const move = event?.type === "tap" ? moves.get(event.id) : null;
    return {scene, local_state: {}, ...(move ? {make_move: move} : {})};
  },
};
