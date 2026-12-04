const SIDE = 5;
const CELL = 76;
const START_X = 68;
const START_Y = 125;
const LANTERN = 12;
const HOME = [0, 24, 4];
const COLORS = ["#f8bd62", "#81e0c0", "#f9a1b9"];

function center(cell) {
  return {x: START_X + CELL * (cell % SIDE), y: START_Y + CELL * Math.floor(cell / SIDE)};
}

function drawEdge(id, open, latest) {
  const a = center(Math.floor(id / 25));
  const b = center(id % 25);
  const x = (a.x + b.x) / 2;
  const y = (a.y + b.y) / 2;
  const vertical = a.y === b.y;
  const dx = open ? (vertical ? 7 : 0) : (vertical ? 0 : CELL / 2 - 4);
  const dy = open ? (vertical ? 0 : 7) : (vertical ? CELL / 2 - 4 : 0);
  return {
    id: (open ? "passage_" : "wall_") + id,
    points: [{x: x - dx, y: y - dy}, {x: x + dx, y: y + dy}],
    color: open ? (latest ? "#def6eb" : "#809eae") : (latest ? "#ffbe9e" : "#de8c79"),
    width: latest ? 8 : 5,
  };
}

function shortName(name) {
  const characters = Array.from(name);
  return characters.length > 14 ? characters.slice(0, 13).join("") + "…" : name;
}

function pawnPosition(cell, seat) {
  const {x, y} = center(cell);
  return {x: x + (seat === 1 ? 16 : -16), y: y + (seat === 2 ? 16 : -16)};
}

const gameUI = {
  reduce(message) {
    const input = message.type === "ui_event" ? message.state_changed : message;
    const view = input.view || input.state || {};
    const t = (key, values = {}) => ((input.strings || {})[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
    const positions = view.positions || [];
    const players = input.players || [];
    const seatName = seat => players[seat]?.name || t("player", {n: seat + 1});
    const named = seat => ({name: shortName(seatName(seat))});
    const ongoing = input.status === "ongoing" && !view.over;
    const active = ongoing && !input.replay && view.seat != null && input.acting_for_player_index === view.seat;
    const legal = active ? view.legal || [] : [];
    const goal = view.returning?.[view.seat] ? HOME[view.seat] : LANTERN;
    const pieces = Array.from({length: 25}, (_, cell) => {
      const seat = HOME.indexOf(cell);
      const home = seat >= 0 && seat < positions.length;
      const canTap = legal.includes(cell);
      return {
        id: "cell_" + cell, board: "maze", position: center(cell),
        type: canTap ? "legal" : home ? "home_" + seat : "floor",
        text: cell === LANTERN ? "✦" : home ? String(seat + 1) : canTap ? "•" : "",
        actions: canTap ? ["tap"] : [],
        ...(canTap ? {aria_label: t("try_square", {row: Math.floor(cell / SIDE) + 1, column: cell % SIDE + 1})} : {}),
      };
    });
    for (const [seat, cell] of positions.entries()) {
      pieces.push({
        id: "player_" + seat, board: "maze", type: "token_" + seat,
        position: pawnPosition(cell, seat),
        text: String(seat + 1),
        actions: [],
      });
    }
    const labels = [];
    const label = (id, text, y, size, color = "#f4ead7", x = 32, width = 376) => {
      const ems = Array.from(text).reduce((sum, char) => sum + (/[^\u0000-\u2fff]/.test(char) ? 1 : 0.68), 0);
      labels.push({id, text, x, y, font_size: Math.min(size, Math.floor(width / ems)), color});
    };
    if (view.over) {
      label("status", view.winner == null ? t("draw") : t("wins", named(view.winner)), 12, 26);
    } else if (input.status === "over") {
      label("status", t("ended"), 12, 26);
    } else if (ongoing && view.seat != null) {
      label("status", t("turn", named(view.seat)), 12, 26, COLORS[view.seat]);
      label("goal", t(goal === LANTERN ? "collect" : "return"), 44, 22);
      if (active) label("hint", t("try_highlight"), 69, 17);
    }
    for (let seat = 0; seat < positions.length; seat++) {
      const marker = view.returning[seat] ? " ✦ " : " · ";
      label("seat_" + seat, (seat + 1) + marker + shortName(seatName(seat)), 510 + 23 * Math.floor(seat / 2),
        18, COLORS[seat], 32 + 200 * (seat % 2), 174);
    }
    const last = view.last;
    if (last) {
      let key = last.open ? "stepped" : "hit_wall";
      if (last.open && last.to === LANTERN && view.returning[last.seat]) key = "reached_lantern";
      if (view.over && view.winner === last.seat) key = "arrived_home";
      label("last", t(key, named(last.seat)), 478, 20, last.open ? "#def6eb" : "#ffbe9e");
    }
    const recent = last ? Math.min(last.from, last.to) * SIDE * SIDE + Math.max(last.from, last.to) : null;
    const paths = [
      ...(view.open || []).map(id => drawEdge(id, true, id === recent)),
      ...(view.walls || []).map(id => drawEdge(id, false, id === recent)),
    ];
    if (ongoing && view.seat != null) {
      const {x, y} = center(goal);
      const r = CELL / 2 - 5;
      const points = [[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]]
        .map(([dx, dy]) => ({x: x + dx, y: y + dy}));
      paths.push({id: "goal_outline", points, color: "#f4cf78", width: 3});
    }
    const result = {scene: {pieces, paths, labels}};
    if (message.type === "ui_event" && message.event.type === "tap") {
      const cell = legal.find(i => message.event.id === "cell_" + i);
      if (cell !== undefined) result.make_move = {cell};
    }
    return result;
  },
  getLastMoveAnimations(view) {
    const last = view.last;
    if (!last?.open) return [];
    return [{
      piece_id: "player_" + last.seat,
      path: [last.from, last.to].map(cell => ({board: "maze", position: pawnPosition(cell, last.seat)})),
      duration_ms: 240,
    }];
  },
};
