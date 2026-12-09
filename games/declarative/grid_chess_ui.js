// White starts at the bottom. Square indices start at a1.
const UNIT = 69;
const LEFT = 25;
const TOP = 105;
const BOARD = "board_0";
const FILES = "abcdefgh";
const PIECES = {P: "pawn", N: "knight", B: "bishop", R: "rook", Q: "queen", K: "king"};
const position = square => ({x: (square % 8 + 0.5) * UNIT, y: (7.5 - Math.floor(square / 8)) * UNIT});
const coordinate = square => FILES[square % 8] + (Math.floor(square / 8) + 1);
const manId = square => "man_" + square;
const targetId = square => "to_" + square;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === "ongoing" && !view.over && !state.replay && turn != null && seat === turn;
    const moves = active ? view.options || [] : [];
    const bySource = new Map();
    for (const move of moves) {
      if (!bySource.has(move.from)) bySource.set(move.from, []);
      bySource.get(move.from).push(move);
    }

    const local = {count: state.move_count, seat, from: null, promotion: null};
    if (previous?.count === local.count && previous?.seat === seat && bySource.has(previous.from)) {
      local.from = previous.from;
      local.promotion = previous.promotion ?? null;
    }
    const event = active ? message.event : null;
    let makeMove;
    const choose = (from, to) => {
      const choices = bySource.get(from)?.filter(move => move.to === to) || [];
      if (choices.length === 1) makeMove = choices[0];
      else if (choices.length) {
        local.from = from;
        local.promotion = to;
      }
    };
    if (event?.type === "tap") {
      const source = /^man_(\d+)$/.exec(event.id);
      const destination = /^to_(\d+)$/.exec(event.id);
      const promotion = /^promote_([QRBN])$/.exec(event.id);
      if (event.id === "reset") {
        local.from = null;
        local.promotion = null;
      } else if (promotion && local.promotion !== null) {
        makeMove = bySource.get(local.from)?.find(move => move.to === local.promotion && move.promo === promotion[1]);
      } else if (local.promotion === null && source && bySource.has(Number(source[1]))) {
        const square = Number(source[1]);
        local.from = local.from === square ? null : square;
      } else if (local.promotion === null && destination) {
        choose(local.from, Number(destination[1]));
      }
    } else if (event?.type === "drop" && local.promotion === null) {
      const source = /^man_(\d+)$/.exec(event.piece_id);
      const destination = /^to_(\d+)$/.exec(event.target_id);
      if (source && destination && Number(source[1]) === local.from) {
        choose(local.from, Number(destination[1]));
      }
    }
    if (makeMove) {
      local.from = null;
      local.promotion = null;
    }

    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const side = index => t(index === 0 ? "white" : "black");
    const scene = {pieces: [], targets: [], paths: [], labels: [], controls: []};
    const label = (id, text, x, y, size, color = "#f8f0e2") => {
      const width = Array.from(text).reduce((sum, char) =>
        sum + (/\p{Mark}/u.test(char) ? 0 : /[\u2e80-\uffef]/u.test(char) ? 1 : 0.7), 0);
      scene.labels.push({id, text, x, y, font_size: Math.min(size, (582 - x) / Math.max(1, width)), color});
    };
    const piece = (id, type, at, z, props = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: at, z, actions: [], ...props});
    const path = (id, x0, y0, x1, y1, color, width) =>
      scene.paths.push({id, points: [{x: x0, y: y0}, {x: x1, y: y1}], color, width});
    const control = (id, label) => scene.controls.push({id, label, kind: "button"});

    const last = view.last_move;
    const done = state.status === "over" || view.over;
    if (done) {
      label("status", Number.isInteger(view.winner) ? t("side_wins", {side: side(view.winner)}) :
        t(view.draw ? "board_draw" : "board_finished"), LEFT, 9, 32);
      if (view.end_reason) label("instruction", t(view.end_reason), LEFT, 48, 23);
    } else if (turn != null) {
      label("status", t(active ? "your_turn" : "side_to_move", {side: side(turn)}), LEFT, 9, 32);
      const instruction = state.replay ? "history" : local.promotion !== null ? "choose_promotion" :
        active ? (local.from === null ? "choose_piece" : "choose_square") : "grid_rule";
      label("instruction", t(instruction), LEFT, 49, 23);
      if (view.in_check) label("check", t("in_check", {side: side(view.seat)}), LEFT, 77, 20, "#ffb6a4");
      else if (instruction !== "grid_rule") label("rule", t("grid_rule"), LEFT, 77, 20, "#d5e4e2");
    }

    const edge = 8 * UNIT;
    // Thick lines separate the sixteen blocks.
    for (const n of [2, 4, 6]) {
      const x = LEFT + n * UNIT, y = TOP + n * UNIT;
      path("grid_v_" + n, x, TOP, x, TOP + edge, "#17232a", 6);
      path("grid_h_" + n, LEFT, y, LEFT + edge, y, "#17232a", 6);
    }

    const interactive = local.promotion === null && !makeMove;
    const selection = bySource.get(local.from) || [];
    const highlighted = new Set(interactive ? selection.map(move => move.to) : []);
    const isCapture = (from, to) => board[to] !== "." ||
      (board[from]?.toUpperCase() === "P" && from % 8 !== to % 8);
    const checked = view.in_check ? board.indexOf(view.seat === 0 ? "K" : "k") : -1;
    for (const [square, value] of board.entries()) {
      const at = position(square);
      const options = interactive ? bySource.get(square) : null;
      const occupied = value !== ".";
      const selected = interactive && square === local.from;
      if (last && [last.from, last.to, last.rook_from, last.rook_to].includes(square)) {
        piece("last_" + square, "last_square", at, 0);
      }
      if (square === checked) piece("check_" + square, "checked_square", at, 1);
      if (square === local.from || square === local.promotion) piece("selected_" + square, "selected", at, 2);
      if (occupied) {
        const token = value.toUpperCase();
        const color = value === token ? "white" : "black";
        piece(manId(square), "chess_piece", at, 3, {
          asset: color + "_" + ".PNBRQK".indexOf(token),
          aria_label: t(options ? "select_on" : "piece_on",
            {side: t(color), piece: t(PIECES[token]), square: coordinate(square)}),
          ...(options ? {actions: ["tap"]} : {}),
          ...(selected ? {selected, actions: ["tap", "move"], move_targets: [...highlighted].map(targetId)} : {}),
        });
      }
      if (options && square !== local.from) piece("source_" + square, "source_mark", {x: at.x - 24, y: at.y - 24}, 4);
      const capture = local.from !== null && highlighted.has(square) && isCapture(local.from, square);
      if (highlighted.has(square)) {
        piece("hint_" + square, capture ? "capture_mark" : "hint",
          capture ? {x: at.x + 22, y: at.y - 22} : at, 4);
      }
      if (highlighted.has(square)) {
        scene.targets.push({
          id: targetId(square), board: BOARD, position: at, color: "#00000000",
          hit_area: {x: -UNIT / 2, y: -UNIT / 2, width: UNIT, height: UNIT},
          aria_label: t(capture ? "capture_on" : "chess_destination", {square: coordinate(square)}),
        });
      }
    }
    for (let i = 0; i < 8; i++) {
      label("file_" + i, FILES[i], LEFT + position(i).x - 5, TOP + edge + 5, 18);
      label("rank_" + i, String(i + 1), 7, TOP + position(i * 8).y - 10, 18);
    }

    if (last) {
      const key = last.rook_from != null ? "last_castle" : last.promo ? "last_promotion" :
        last.captured ? "last_capture" : "last_move";
      label("last_move", t(key, {side: side(1 - view.seat), from: coordinate(last.from),
        to: coordinate(last.to), piece: last.promo ? t(PIECES[last.promo]) : ""}), LEFT, 692, 24);
    }
    if (local.promotion !== null) {
      for (const move of selection.filter(move => move.to === local.promotion)) {
        control("promote_" + move.promo, t("chess_promote", {piece: t(PIECES[move.promo])}));
      }
    }
    if (local.from !== null) control("reset", t("chess_reset"));
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return [];
    const routes = [[last.from, last.to]];
    if (last.rook_from != null) routes.push([last.rook_from, last.rook_to]);
    return routes.map(([from, to]) => ({
      piece_id: manId(to), path: [from, to].map(square => ({board: BOARD, position: position(square)})),
    }));
  },
};
