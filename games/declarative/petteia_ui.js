const FILES = "ABCDEFGH";
const MARKS = ["●", "◆"];
const STEP = 54;
const INK = "#fff4e2";
const ACCENT = "#ffda90";

function coordinate(square) {
  return FILES[square % 8] + (Math.floor(square / 8) + 1);
}

function position(square) {
  return {x: 60 + STEP * (square % 8), y: 111 + STEP * (7 - Math.floor(square / 8))};
}

const gameUI = {
  reduce(message, previous) {
    const input = message.state_changed || message;
    const view = input.view || input.state || {};
    const t = (key, values = {}) => (input.strings?.[key] ?? WORDS[key])
      .replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const scene = {labels: [], pieces: [], targets: []};
    const result = {scene};
    const label = (id, text, x, y, font_size, color = INK) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, square, text) =>
      scene.pieces.push({id, type, board: "board", position: position(square), actions: [], ...(text ? {text} : {})});
    const side = seat => t(seat === 0 ? "ivory" : "ebony");
    const player = seat => {
      const name = input.players?.find(p => p.player_index === seat)?.name || side(seat);
      const chars = Array.from(name);
      const shortName = chars.length > 16 ? chars.slice(0, 15).join("") + "…" : name;
      return MARKS[seat] + " " + shortName;
    };

    if (!view.board) {
      label("turn", t("waiting_players"), 16, 16, 24);
      return result;
    }

    const turn = input.turn_of_player_indices?.[0];
    const active = input.status === "ongoing" && !input.replay &&
      turn != null && input.acting_for_player_index === turn;
    const moves = active ? view.actions || [] : [];
    const sources = new Set(moves.map(move => move.from));
    const local = {turn: input.move_count, seat: turn ?? null, source: null};
    if (previous?.turn === local.turn && previous?.seat === local.seat && sources.has(previous.source)) {
      local.source = previous.source;
    }
    if (active && message.event?.type === "tap") {
      const match = /^(source|to)_(\d+)$/.exec(message.event.id);
      const square = Number(match?.[2]);
      if (match?.[1] === "source" && sources.has(square)) {
        local.source = local.source === square ? null : square;
      } else if (match?.[1] === "to") {
        const move = moves.find(move => move.from === local.source && move.to === square);
        if (move) result.make_move = move;
      }
    }
    result.local_state = local;

    const left = [0, 0];
    for (const stone of view.board) {
      if (stone) left[stone - 1]++;
    }
    const finished = input.status === "over" || view.winner != null || view.draw;
    if (finished) {
      const winner = view.winner;
      label("turn", winner != null ? t("board_wins", {name: player(winner)}) :
        t(view.draw ? "board_draw" : "board_finished"), 16, 12, 25, ACCENT);
      if (winner != null) {
        label("hint", t(left[1 - winner] <= 1 ? "win_capture" : "win_block"), 16, 47, 19);
      } else if (view.draw) {
        label("hint", t("draw_limit"), 16, 47, 19);
      }
    } else if (turn != null) {
      label("turn", active ? MARKS[turn] + " " + t("board_turn") :
        t("player_turn", {name: player(turn)}), 16, 12, 25, ACCENT);
      if (active) {
        const hint = local.source == null ? t("choose_piece", {side: side(turn)}) :
          t("choose_target", {n: coordinate(local.source)});
        label("hint", hint, 16, 47, 19);
      }
    }

    const destinations = new Set(moves.filter(move => move.from === local.source).map(move => move.to));
    function target(square, id, key) {
      scene.targets.push({id: id + "_" + square, board: "board", position: position(square),
        hit_area: {x: -STEP / 2, y: -STEP / 2, width: STEP, height: STEP}, color: "#00000000",
        aria_label: t(key, {n: coordinate(square)})});
    }
    for (let square = 0; square < 64; square++) {
      const stone = view.board[square];
      const tile = (square + Math.floor(square / 8)) % 2 ? "alternate" : "empty";
      piece("tile_" + square, tile, square);
      if (sources.has(square)) {
        const selected = square === local.source;
        piece("halo_" + square, selected ? "selected" : "legal", square);
        target(square, "source", selected ? "clear_selection" : "board_select");
      }
      if (stone) {
        piece("stone_" + square, stone === 1 ? "first" : "second", square, MARKS[stone - 1]);
      }
      if (destinations.has(square)) {
        piece("dot_" + square, "destination", square);
        target(square, "to", "board_position");
      }
    }
    for (let index = 0; index < 8; index++) {
      label("file_" + index, FILES[index], 54 + STEP * index, 519, 16);
      label("rank_" + index, String(8 - index), 13, 99 + STEP * index, 16);
    }
    label("pieces_left", t("pieces_left", {a: left[0], b: left[1]}), 16, 548, 19);
    return result;
  }
};
