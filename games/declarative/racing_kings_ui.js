// Square indices start at a1. The board keeps rank 8 at the top in both seats.
const UNIT = 69;
const BOARD = "board_0";
const LEFT = 25;
const TOP = 122;
const position = square => ({x: (square % 8 + 0.5) * UNIT, y: (7.5 - Math.floor(square / 8)) * UNIT});
const coordinate = square => "abcdefgh"[square % 8] + (Math.floor(square / 8) + 1);
const sideKey = ["white", "black"];
const pieceKey = {K: "king", Q: "queen", R: "rook", B: "bishop", N: "knight"};

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === "ongoing" && !view.over && !state.replay && turn != null && seat === turn;
    const moves = active ? view.options || [] : [];
    const sources = new Set(moves.map(move => move.from));
    const local = {count: state.move_count, seat, from: null};
    if (previous && previous.count === local.count && previous.seat === seat && sources.has(previous.from)) {
      local.from = previous.from;
    }

    const event = active && message.event?.type === "tap" ? message.event.id : "";
    const target = /^(from|to)_0_(\d+)$/.exec(event);
    let makeMove;
    if (event === "reset") local.from = null;
    if (target) {
      const square = Number(target[2]);
      if (target[1] === "from" && sources.has(square)) {
        local.from = local.from === square ? null : square;
      } else if (target[1] === "to") {
        makeMove = moves.find(move => move.from === local.from && move.to === square);
        if (makeMove) local.from = null;
      }
    }

    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const side = index => t(sideKey[index]);
    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const label = (id, text, x, y, font_size, color = "#f8efe1") => {
      const width = Array.from(text).reduce((sum, char) => sum + (/\p{Mark}/u.test(char) ? 0 : /[\u2e80-\uffef]/u.test(char) ? 1 : 0.7), 0);
      scene.labels.push({id, text, x, y, font_size: Math.min(font_size, (580 - x) / Math.max(1, width)), color});
    };
    const piece = (id, type, position, z, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position, z, actions: [], ...extra});
    const finish = (id, key, y, color) => {
      label(id, t(key), LEFT, y, 22, color);
      scene.paths.push({id: id + "_line", points: [{x: LEFT, y: y + 26}, {x: LEFT + 8 * UNIT, y: y + 26}],
        color, width: 3});
    };
    const whiteFinished = board.slice(56).includes("K");
    const blackFinished = board.slice(0, 8).includes("k");
    const done = state.status === "over" || view.over;
    if (done) {
      const winner = view.winner;
      const name = state.players?.[winner]?.name || view.winner_name;
      const title = winner != null ? (name ? t("named_winner", {side: side(winner), name}) :
        t("side_wins", {side: side(winner)})) : t(view.draw ? "board_draw" : "board_finished");
      label("status", title, LEFT, 10, 32);
      if (winner != null || view.draw) {
        const result = winner != null ? (winner === 0 ? "white_finished" : "black_finished") :
          whiteFinished && blackFinished ? "both_finished" : view.plies_left === 0 ? "move_limit" : "blocked";
        label("instruction", t(result), LEFT, 48, 23);
      }
    } else if (turn != null) {
      label("status", t(active ? "your_turn" : "side_to_move", {side: side(turn)}), LEFT, 10, 32);
      const instruction = whiteFinished && turn === 1 ? "black_reply" :
        active ? (local.from === null ? "choose_piece" : "choose_square") : null;
      if (instruction) label("instruction", t(instruction), LEFT, 48, 23);
      else if (state.players?.[turn]?.name) label("instruction", state.players[turn].name, LEFT, 48, 23);
    }
    finish("white_goal", "white_goal", 92, "#ffe092");
    finish("black_goal", "black_goal", 702, "#a8ddfb");

    const last = view.last_move;
    const destinations = new Set(moves.filter(move => move.from === local.from).map(move => move.to));
    for (const [square, value] of board.entries()) {
      const pos = position(square);
      const source = sources.has(square);
      const destination = destinations.has(square);
      const occupied = value !== ".";
      if (last && (square === last.from || square === last.to)) piece("last_" + square, "last_square", pos, 0);
      if (local.from === square) piece("selected_" + square, "selected", pos, 1);
      if (occupied) {
        const token = value.toUpperCase();
        const color = value === token ? "white" : "black";
        piece("man_0_" + square, "chess_piece", pos, 2, {asset: color + "_" + ".PNBRQK".indexOf(token)});
      }
      if (source && local.from !== square) {
        piece("source_" + square, "source_mark", {x: pos.x - 23, y: pos.y - 23}, 3);
      }
      if (destination) {
        piece("hint_" + square, occupied ? "capture_mark" : "hint",
          occupied ? {x: pos.x + 22, y: pos.y - 22} : pos, 3);
      }
      if (source || destination) {
        scene.targets.push({
          id: (destination ? "to" : "from") + "_0_" + square,
          board: BOARD, position: pos, color: "#00000000",
          hit_area: {x: -34.5, y: -34.5, width: UNIT, height: UNIT},
          aria_label: t(destination ? (occupied ? "capture_on" : "chess_destination") : "select_on",
            {square: coordinate(square), piece: occupied ? t(pieceKey[value.toUpperCase()]) : ""}),
        });
      }
    }
    for (let i = 0; i < 8; i++) {
      label("file_" + i, "abcdefgh"[i], LEFT + position(i).x - 5, 677, 17);
      label("rank_" + i, String(i + 1), 7, TOP + position(i * 8).y - 10, 17);
    }
    if (last) {
      label("last_move", t(last.captured ? "last_capture" : "last_move",
        {side: side(1 - view.seat), from: coordinate(last.from), to: coordinate(last.to)}), LEFT, 741, 22);
    }
    if (local.from !== null) scene.controls.push({id: "reset", kind: "button", label: t("chess_reset")});
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const move = view.last_move;
    if (!move) return [];
    return [{piece_id: "man_0_" + move.to, path: [move.from, move.to].map(square => ({board: BOARD, position: position(square)}))}];
  },
};
