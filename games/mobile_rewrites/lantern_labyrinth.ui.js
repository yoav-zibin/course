const SIDE = 5;
const CELL = 76;
const START_X = 68;
const START_Y = 111;
const HOME = [0, 24, 4, 20];
const COLORS = ["#f8bd62", "#81e0c0", "#f9a1b9", "#b6b0ff"];

function center(cell) {
  return {x: START_X + CELL * (cell % SIDE), y: START_Y + CELL * Math.floor(cell / SIDE)};
}

function drawDivider(id, color, width) {
  const a = center(Math.floor(id / 25));
  const b = center(id % 25);
  const x = (a.x + b.x) / 2;
  const y = (a.y + b.y) / 2;
  const vertical = a.y === b.y;
  const dx = vertical ? 0 : CELL / 2 - 4;
  const dy = vertical ? CELL / 2 - 4 : 0;
  return {
    id: "wall_" + id, points: [{x: x - dx, y: y - dy}, {x: x + dx, y: y + dy}],
    color, width,
  };
}

const gameUI = {
  reduce(message) {
    const input = message.type === "ui_event" ? message.state_changed : message;
    const view = input.view || input.state || {};
    const t = key => (input.strings || {})[key] || WORDS[key];
    const active = input.status === "ongoing" && !input.replay && input.acting_for_player_index != null;
    const legal = active ? view.legal || [] : [];
    const pieces = Array.from({length: 25}, (_, cell) => {
      const seat = HOME.indexOf(cell);
      const home = seat >= 0 && seat < (view.positions || []).length;
      return {
        id: "cell_" + cell, board: "maze", position: center(cell),
        type: legal.includes(cell) ? "legal" : home ? "home_" + seat : "floor",
        text: cell === 12 ? "✦" : home ? String(seat + 1) : "",
        ...(legal.includes(cell) ? {actions: ["tap"]} : {}),
      };
    });
    for (const [seat, cell] of (view.positions || []).entries()) {
      const {x, y} = center(cell);
      pieces.push({
        id: "player_" + seat, board: "maze", type: "token_" + seat,
        position: {x: x + (seat % 2 ? 16 : -16), y: y + (seat > 1 ? 16 : -16)},
        text: view.returning[seat] ? "✦" : String(seat + 1),
      });
    }
    const labels = (input.players || []).map((player, seat) => ({
      id: "seat_" + seat, x: 30 + 210 * (seat % 2), y: 460 + 27 * Math.floor(seat / 2),
      text: String(seat + 1) + " · " + Array.from(player.name).slice(0, 14).join(""),
      font_size: 17, color: COLORS[seat],
    }));
    if (active) {
      labels.push({
        id: "goal", x: 32, y: 32, font_size: 21, color: "#f4ead7",
        text: t(view.returning[input.acting_for_player_index] ? "return" : "collect"),
      });
    }
    const paths = (view.walls || []).map(id => drawDivider(id, "#ec9982", 7));
    const result = {scene: {pieces, paths, labels}};
    if (message.type === "ui_event" && message.event.type === "tap") {
      const cell = legal.find(i => message.event.id === "cell_" + i);
      if (cell !== undefined) result.make_move = {cell};
    }
    return result;
  },
};
