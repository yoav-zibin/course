// Santorini keeps a move-and-build turn together until the build is chosen.
const N = 5;

function neighbors(cell) {
  const row = Math.floor(cell / N), column = cell % N;
  const cells = [];
  for (let r = Math.max(0, row - 1); r <= Math.min(N - 1, row + 1); r++) {
    for (let c = Math.max(0, column - 1); c <= Math.min(N - 1, column + 1); c++) {
      if (r !== row || c !== column) cells.push(r * N + c);
    }
  }
  return cells;
}

function builds(view, from, to) {
  return neighbors(to).filter(cell => view.heights[cell] < 4 &&
    (cell === from || !view.workers.some(workers => workers.includes(cell))));
}

function winsOnClimb(view, from, to) {
  return view.heights[from] === 2 && view.heights[to] === 3;
}

function destinations(view, from) {
  return neighbors(from).filter(cell => view.heights[cell] < 4 &&
    view.heights[cell] <= view.heights[from] + 1 &&
    !view.workers.some(workers => workers.includes(cell)) &&
    (winsOnClimb(view, from, cell) || builds(view, from, cell).length > 0));
}

const gameUI = {
  reduce(message, previous) {
    const msg = message.type === "ui_event" ? message.state_changed : message;
    const strings = msg.strings || {};
    const t = (key, values = {}) => (strings[key] || STRINGS[key]).replace(
      /\{(\w+)\}/g, (_, name) => String(values[name]));
    const view = msg.view;
    const scene = { pieces: [], labels: [], controls: [] };
    if (!view || !view.heights || !view.workers) return { scene };

    const { heights, workers, phase, turn, over, winner } = view;
    const actor = msg.acting_for_player_index;
    const canAct = !over && !msg.replay && msg.status === "ongoing" &&
      actor === turn && actor === msg.my_player_index;
    const movable = new Map();
    if (canAct && phase === "play") {
      for (const cell of workers[actor]) {
        const options = destinations(view, cell);
        if (options.length) movable.set(cell, options);
      }
    }

    let from = null, to = null, makeMove;
    if (previous && previous.count === (msg.move_count ?? 0) && movable.has(previous.from)) {
      from = previous.from;
      if (movable.get(from).includes(previous.to)) to = previous.to;
    }
    const event = message.type === "ui_event" && message.event;
    if (canAct && event && event.type === "tap") {
      const id = event.id;
      const worker = /^wk_(\d+)$/.exec(id);
      const square = /^c_(\d+)$/.exec(id);
      const cell = square ? Number(square[1]) : -1;
      if (id === "cancel") {
        from = to = null;
      } else if (phase === "place") {
        if (cell >= 0 && cell < 25 && !workers.some(group => group.includes(cell))) {
          makeMove = { place: cell };
        }
      } else if (to !== null) {
        if (builds(view, from, to).includes(cell)) makeMove = { from, to, build: cell };
      } else if (worker && movable.has(Number(worker[1]))) {
        const picked = Number(worker[1]);
        from = from === picked ? null : picked;
      } else if (from !== null && movable.get(from).includes(cell)) {
        if (winsOnClimb(view, from, cell)) makeMove = { from, to: cell, build: null };
        else to = cell;
      }
    }

    const moveSquares = to === null && from !== null ? movable.get(from) : [];
    const buildSquares = to !== null ? builds(view, from, to) : [];
    const cellName = cell => "ABCDE"[cell % N] + (Math.floor(cell / N) + 1);
    for (const [cell, height] of heights.entries()) {
      const name = cellName(cell);
      let action = "";
      if (canAct && !makeMove) {
        if (phase === "place" && !workers.some(group => group.includes(cell))) action = "place_at";
        if (moveSquares.includes(cell)) action = winsOnClimb(view, from, cell) ? "win_at" : "move_at";
        if (buildSquares.includes(cell)) action = height === 3 ? "dome_at" : "build_at";
      }
      const type = height === 4 ? "dome" : "lvl" + height;
      scene.pieces.push({
        id: "c_" + cell, type, board: "board", position: { cell: String(cell) },
        selected: action !== "" && phase !== "place",
        aria_label: t(action || (height === 4 ? "dome_at_rest" : "level_at"), { cell: name, n: height }),
        actions: action ? ["tap"] : [],
      });
      if (height > 0) {
        scene.pieces.push({
          id: "height_" + cell, type: "height", board: "board",
          position: { x: (cell % N) * 100 + 50, y: Math.floor(cell / N) * 100 + 80 },
          text: height === 4 ? "●" : String(height), actions: [],
        });
      }
    }

    for (const [seat, group] of workers.entries()) {
      for (const cell of group) {
        const preview = cell === from && to !== null;
        const position = preview ? to : cell;
        scene.pieces.push({
          id: "wk_" + cell, type: "w" + seat, board: "board",
          position: { cell: String(position) }, z: 2, text: String(seat + 1),
          aria_label: t("worker_at", { n: seat + 1, cell: cellName(position), level: heights[position] }),
          opacity: preview ? 0.72 : 1, selected: cell === from,
          actions: !makeMove && to === null && movable.has(cell) ? ["tap"] : [],
        });
      }
    }

    const playerName = seat => {
      const player = (msg.players || [])[seat];
      if (view.solo && seat === 1) return t("computer");
      const name = Array.from(player && player.name || "");
      if (!name.length) return t("seat", { n: seat + 1 });
      return name.length > 18 ? name.slice(0, 17).join("") + "…" : name.join("");
    };
    let status = "", hint = "";
    if (over) {
      status = winner < 0 ? t("draw_game") : winner === msg.my_player_index
        ? t("you_win") : t("player_wins", { name: playerName(winner) });
      if (winner >= 0) {
        hint = workers[winner].some(cell => heights[cell] === 3) ? t("reached_top") : t("blocked");
      }
    } else if (msg.status === "ongoing" || msg.replay) {
      status = t("player_turn", { name: playerName(turn), n: turn + 1 });
      if (phase === "place") {
        hint = canAct ? t("place_worker", { n: workers[turn].length + 1 }) : t("placing_workers");
      } else if (!canAct) hint = t("moving_and_building");
      else if (to !== null) hint = t("select_build");
      else if (from !== null) hint = t("select_dest");
      else hint = t("select_worker");
    }
    scene.labels.push(
      { id: "status", text: status, x: 20, y: 10, font_size: 25,
        color: (over ? winner : turn) === 1 ? "#ffd166" : "#ff9b97" },
      { id: "hint", text: hint, x: 20, y: 48, font_size: 24, color: "#ffffff" },
    );
    if (!makeMove && from !== null) {
      scene.controls.push({ id: "cancel", kind: "button", label: t("cancel") });
    }
    const local_state = makeMove ? null : { count: msg.move_count ?? 0, from, to };
    return makeMove ? { scene, local_state, make_move: makeMove } : { scene, local_state };
  },
};
