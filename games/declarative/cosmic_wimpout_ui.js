const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, parts = {}) => strings[key].replace(/\{(\w+)\}/g,
      (token, name) => parts[name] ?? token);
    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, content, x, y, font_size, color = "#f7efe0") =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const player = seat => {
      const name = state.players?.[seat]?.name || text("player", {n: seat + 1});
      const chars = Array.from(name);
      return chars.length > 13 ? chars.slice(0, 12).join("") + "…" : name;
    };
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === "ongoing" && !state.replay && turn != null &&
      turn === state.acting_for_player_index;
    const last = view.last;
    const count = view.data?.remaining.length ?? 5;
    const flash = view.data?.flash;

    label("goal", text(state.replay ? "replay" : "goal"), 16, 10, 20, "#e1c58f");
    const status = view.done && view.winner != null ? text("winner", {name: player(view.winner)})
      : state.status === "over" ? text("ended")
      : turn == null ? text("waiting")
      : text("turn", {name: player(turn)});
    label("status", status, 16, 38, 28);

    (view.scores || []).forEach((score, seat) => {
      const x = 25 + seat * 207;
      const color = seat === turn || (view.done && seat === view.winner) ? "#ffdc91" : "#f7efe0";
      label("player_" + seat, player(seat), x, 84, 20, color);
      label("score_" + seat, String(score), x, 110, 32, color);
    });

    label("turn_points", text("bank_value", {n: view.bank ?? 0}), 16, 160, 24);
    const roll = view.roll || [];
    roll.forEach((value, index) => {
      const cube = last?.dice[index] ?? index;
      const kept = last?.kept.includes(cube);
      const face = value === 0 ? "☀" : String(value);
      const spoken = value === 0 ? text("sun") : face;
      scene.pieces.push({
        id: "cube_" + cube,
        type: kept ? "scored" : cube === 4 ? "wild" : "cube",
        board: "table",
        position: {x: 220 + (index - (roll.length - 1) / 2) * 76, y: 225},
        text: face,
        aria_label: text(kept ? "scored_cube" : "cube_face", {face: spoken}),
      });
    });

    if (last) {
      const feedback = text(last.kind, {n: last.points, face: last.face, name: player(last.seat)});
      label("last", feedback, 16, 266, 21, "#ffdc91");
    } else if (!roll.length) {
      label("start", text("start"), 16, 214, 23);
    }

    if (turn != null && !view.done && state.status !== "over") {
      const score = view.scores?.[turn] ?? 0;
      const bank = view.bank ?? 0;
      let next;
      if (flash) next = text("clear", {face: flash});
      else if (view.data?.clearing) next = text("all_scored");
      else if (score === 0 && bank < 35) next = text("opening");
      else if (bank > 0 && score + bank === view.scores?.[1 - turn]) next = text("tied");
      else if (bank > 0) next = text("choice");
      if (next) label("next", next, 16, 298, 21);
    }

    let move;
    const tapped = message.event?.type === "tap" ? message.event.id : null;
    for (const action of active ? view.actions || [] : []) {
      if (action.a !== "roll" && action.a !== "bank") continue;
      const caption = action.a === "roll" ? text("roll_cubes", {n: count})
        : text("bank_points", {n: view.bank});
      scene.controls.push({id: action.a, kind: "button", label: caption});
      if (tapped === action.a) move = action;
    }
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
