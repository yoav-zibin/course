const FILES = "ABCDE";
const COLUMNS = FILES.length;
const ROWS = 4;
const STEP = 76;
const TEAMS = ["A", "B"];
const TEAM_COLORS = ["#bbddff", "#ffd1b7"];
const INK = "#f6efe3";
const ACCENT = "#ffdb86";
const BOARD_ID = "field";

function coordinate(square) {
  return FILES[square % COLUMNS] + (ROWS - Math.floor(square / COLUMNS));
}

function position(square) {
  return {x: 62 + STEP * (square % COLUMNS), y: 166 + STEP * Math.floor(square / COLUMNS)};
}

function combat(attacker, defender) {
  if (!defender) return "step";
  if (attacker.strength > defender.strength) return "capture";
  return attacker.strength === defender.strength ? "trade" : "loss";
}

const ACTION_MARKS = {step: "•", capture: "+", trade: "=", loss: "×"};

const gameUI = {
  reduce(message, previous) {
    const input = message.state_changed || message;
    const view = input.view;
    const t = (key, params = {}) => (input.strings?.[key] ?? WORDS[key])
      .replace(/\{(\w+)\}/g, (token, name) => String(params[name] ?? token));
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const result = {scene};
    const label = (id, text, x, y, font_size, color = INK) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const board = view?.panels?.find(panel => panel.id === "board");
    if (!board) {
      label("turn", t("waiting_platform"), 20, 16, 24);
      return result;
    }

    const units = board.items.map(item => {
      const match = /^([AB])(\d+)$/.exec(item.t);
      return match ? {seat: TEAMS.indexOf(match[1]), strength: Number(match[2]), token: item.t} : null;
    });
    const turn = input.turn_of_player_indices?.[0];
    const done = view.over || input.status === "over";
    const active = !done && input.status === "ongoing" && !input.replay &&
      turn != null && turn === view.cur && turn === input.acting_for_player_index;
    const moves = active ? view.legal.map(entry => entry.move) : [];
    const sources = new Set(moves.filter(move => !move.pass).map(move => move.from));
    const pass = moves.find(move => move.pass);
    const local = {count: input.move_count ?? 0, seat: turn ?? null, source: null};
    if (previous?.count === local.count && previous?.seat === local.seat && sources.has(previous.source)) {
      local.source = previous.source;
    }
    const event = message.event;
    if (active && event?.type === "tap") {
      const match = /^(source|target)_(\d+)$/.exec(event.id);
      const square = Number(match?.[2]);
      if (match?.[1] === "source" && sources.has(square)) {
        local.source = local.source === square ? null : square;
      } else if (match?.[1] === "target") {
        const move = moves.find(candidate => candidate.from === local.source && candidate.to === square);
        if (move) result.make_move = move;
      } else if (event.id === "pass" && pass) {
        result.make_move = pass;
      }
    }
    result.local_state = local;

    const destinations = new Map(moves.filter(move => move.from === local.source)
      .map(move => [move.to, combat(units[move.from], units[move.to])]));
    const player = seat => {
      const name = input.players?.find(entry => entry.player_index === seat)?.name;
      if (!name) return t("army", {side: TEAMS[seat]});
      const chars = Array.from(name);
      return TEAMS[seat] + " · " + (chars.length > 16 ? chars.slice(0, 15).join("") + "…" : name);
    };
    const scores = view.scores;
    const last = view?.last;
    const remaining = view.status?.p?.count;
    const winner = view.winners?.length === 1 ? view.winners[0] : null;
    let headline = t("waiting_platform");
    let hint = "";
    if (done) {
      headline = winner != null ? t("over_wins", {name: player(winner)}) :
        t(view.winners?.length === 2 ? "draw" : "over_none");
      if (view.over && scores) {
        hint = t(scores.every(score => score === 0) ? "both_eliminated" :
          scores.includes(0) ? "army_eliminated" : "limit_reached");
      }
    } else if (turn != null) {
      headline = active ? t("your_army_turn", {side: TEAMS[turn]}) : t("army_turn", {name: player(turn)});
      if (pass) hint = t("must_pass");
      else if (active) hint = local.source == null ? t("choose_unit") :
        t("choose_square", {square: coordinate(local.source)});
    }
    label("turn", headline, 20, 10, 24, done || turn == null ? ACCENT : TEAM_COLORS[turn]);
    if (input.replay) hint = t("replay", input.replay);
    if (hint) label("hint", hint, 20, 43, 19);
    if (scores) label("strength", t("strength_total", {a: scores[0], b: scores[1]}), 20, 73, 17);
    if (remaining != null) label("remaining", t("remaining_actions", {count: remaining}), 20, 98, 17);
    if (pass) scene.controls.push({id: "pass", kind: "button", label: t("pass")});

    for (let square = 0; square < units.length; square++) {
      const unit = units[square];
      const selected = square === local.source;
      const source = sources.has(square);
      const action = destinations.get(square);
      const recent = square === last?.from || square === last?.to;
      const center = position(square);
      const tile = selected ? "selected" : source ? "legal" : action ? "destination" :
        recent ? "recent" : (square + Math.floor(square / COLUMNS)) % 2 ? "light" : "dark";
      scene.pieces.push({id: "cell_" + square, type: tile, board: BOARD_ID, position: center, actions: []});
      if (unit) {
        scene.pieces.push({id: "unit_" + square, type: "army_" + unit.seat, board: BOARD_ID,
          position: center, actions: [], text: unit.token, aria_label: t("unit_at", {
            unit: unit.token, square: coordinate(square),
          })});
      }
      if (source || action) {
        const key = selected ? "clear_unit" : source ? "select_unit" : action + "_at";
        scene.targets.push({id: (source ? "source_" : "target_") + square, board: BOARD_ID,
          position: center, color: "#00000000", hit_area: {x: -37, y: -37, width: 74, height: 74},
          aria_label: t(key, {unit: unit?.token, square: coordinate(square)})});
      }
      if (action) {
        label("mark_" + square, ACTION_MARKS[action], center.x + 19, center.y - 37, 21, ACCENT);
      }
    }

    for (let column = 0; column < COLUMNS; column++) {
      label("file_" + column, FILES[column], position(column).x - 6, 435, 16);
    }
    for (let row = 0; row < ROWS; row++) {
      label("rank_" + row, String(ROWS - row), 8, position(row * COLUMNS).y - 10, 16);
    }
    if ([...destinations.values()].some(action => action !== "step")) {
      label("legend", t("combat_legend"), 20, 461, 16, ACCENT);
    }
    if (last) {
      if (last.pass) {
        label("last", t("last_pass", {side: TEAMS[last.seat]}), 20, 485, 17);
      } else {
        const attacker = units[last.to];
        const key = !attacker ? "last_trade" : attacker.seat !== last.seat ? "last_loss" : "last_move";
        label("last", t(key, {
          side: TEAMS[last.seat], from: coordinate(last.from), to: coordinate(last.to),
        }), 20, 485, 17);
      }
    }
    return result;
  },

  getLastMoveAnimations(view, scene) {
    const last = view?.last;
    if (last?.to == null) return [];
    const pieceId = "unit_" + last.to;
    if (!scene.pieces.some(piece => piece.id === pieceId && piece.type === "army_" + last.seat)) return [];
    return [{piece_id: pieceId, path: [last.from, last.to].map(square => ({
      board: BOARD_ID, position: position(square),
    }))}];
  },
};
