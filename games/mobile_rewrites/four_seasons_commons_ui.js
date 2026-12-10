const PROJECTS = [
  {icon: "🌿", name: "garden"},
  {icon: "🌊", name: "pond"},
  {icon: "⚙", name: "workshop"},
];
const INK = "#fff7df";
const GOLD = "#ffdc92";

function shortName(name) {
  const characters = Array.from(name);
  return characters.length > 12 ? characters.slice(0, 11).join("") + "…" : name;
}

const gameUI = {
  reduce(message) {
    const event = message.type === "ui_event" ? message.event : null;
    const input = event ? message.state_changed : message;
    const view = input.view || input.state || {};
    const scene = {pieces: [], labels: []};
    const result = {scene};
    if (!view.commons) return result;

    const {grid, water, cap, project, points, last} = view.commons;
    const t = (key, values = {}) => ((input.strings || {})[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
    const player = seat => input.players?.find(p => p.player_index === seat)?.name || t("seat", {seat: seat + 1});
    const label = (id, value, x, y, size, color = INK) =>
      scene.labels.push({id, text: value, x, y, font_size: size, color});
    const playing = !view.over && (input.status === "ongoing" || input.replay);
    const active = playing && !input.replay && input.acting_for_player_index === view.seat;
    const legal = new Set(active ? view.options.map(option => option.index) : []);
    const addWater = legal.has(9);
    const current = PROJECTS[project];

    const title = view.over
      ? (view.winners.length === 1 ? t("winner", {player: shortName(player(view.winners[0]))}) : t("tie"))
      : (playing ? t("turn", {player: shortName(player(view.seat))}) : t("ended"));
    label("status", title, 18, 14, 24, GOLD);
    for (const [seat, score] of view.scores.entries()) {
      const marked = view.over ? view.winners.includes(seat) : playing && seat === view.seat;
      label("score_" + seat, (marked ? "◆ " : "") + shortName(player(seat)) + " · " + score,
        18 + 172 * (seat % 2), 49 + 24 * Math.floor(seat / 2), 17, marked ? GOLD : INK);
    }

    if (playing) {
      label("project", current.icon + " " + t("project", {project: t(current.name)}), 18, 108, 19);
    }
    label("water", t("water", {water, cap}), 222, 108, 18);
    for (const [index, cell] of grid.entries()) {
      const id = "plot_" + index;
      const canPlace = legal.has(index);
      const values = {plot: index + 1, project: t(current.name), points: points[index]};
      const occupied = cell >= 0 ? PROJECTS[cell] : null;
      const latest = last?.index === index;
      const position = {x: 68 + 112 * (index % 3), y: 163 + 59 * Math.floor(index / 3)};
      scene.pieces.push({
        id, board: "table", type: canPlace ? "legal" : occupied ? (latest ? "latest" : "built") : "empty",
        position, actions: canPlace ? ["tap"] : [],
        text: canPlace ? current.icon + " +" + points[index] : occupied?.icon || "·",
        aria_label: canPlace ? t("place", values) : occupied
          ? t("occupied", {...values, project: t(occupied.name)}) : t("empty", values),
        ...(latest ? {animation: {kind: "pulse", key: "turn_" + view.step, duration_ms: 380}} : {}),
      });
      if (canPlace && event?.type === "tap" && event.id === id) result.make_move = {index};
    }

    if (addWater) {
      scene.pieces.push({
        id: "refill", board: "table", type: "refill", position: {x: 180, y: 340},
        actions: ["tap"], text: t("refill", {amount: Math.min(2, cap - water)}),
      });
      if (event?.type === "tap" && event.id === "refill") result.make_move = {index: 9};
    } else if (active) {
      label("instruction", t("pick"), 18, 330, 18);
    }

    if (last) {
      const previous = PROJECTS[last.project];
      const values = {player: shortName(player(last.seat)), project: t(previous.name), plot: last.index + 1};
      label("last_action", t(last.index === 9 ? "refilled" : "built", values), 18, 377, 17);
      const delta = last.waterChange > 0 ? "+" + last.waterChange : String(last.waterChange);
      label("last_score", t("gained", {points: last.points, water: delta}), 18, 402, 17, GOLD);
    } else if (active) {
      label("instruction", t("pick"), 18, 377, 18);
    }
    return result;
  },
};
