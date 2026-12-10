const gameUI = {
  reduce(message) {
    const event = message.type === "ui_event" ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...STRINGS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg]));
    const name = seat => {
      const chars = Array.from(state.players[seat].name);
      return chars.length > 16 ? chars.slice(0, 15).join("") + "…" : chars.join("");
    };
    const scene = {labels: [], controls: [], pieces: [], targets: [], paths: []};
    const label = (id, text, x, y, size, color, width = 328) => {
      const units = Array.from(text).reduce((total, char) =>
        total + (/[\u0300-\u036f\u093a-\u094d]/u.test(char) ? 0 : /[\u2e80-\uffef]/u.test(char) ? 1 : /[MW@%]/.test(char) ? 0.94 : 0.68), 0);
      scene.labels.push({id, text, x, y, font_size: Math.min(size, width / Math.max(1, units)), color});
    };
    const line = (id, x1, x2, y, width, color) =>
      scene.paths.push({id, points: [{x: x1, y}, {x: x2, y}], width, color});
    const meter = (id, text, value, max, y, color) => {
      const end = 20 + 320 * Math.min(value, max) / max;
      label(id + "_label", text, 16, y, 19, "#f8f2e5");
      line(id + "_track", 20, 340, y + 31, 8, "#4d5263");
      if (value > 0) line(id + "_fill", 20, end, y + 31, 8, color);
      scene.pieces.push({id, type: id + "_marker", board: "table",
        position: {x: end, y: y + 31}, aria_label: text, actions: []});
    };

    const [progress, health, shield, round] = view.panels.find(panel => panel.id === "team").items;
    const done = view.over || state.status === "over";
    const turn = state.turn_of_player_indices || [];
    const active = !done && state.status === "ongoing" && !state.replay &&
      state.acting_for_player_index === view.cur && turn.includes(view.cur);
    let heading;
    if (done && view.over) heading = t(view.winners.length ? "team_victory" :
      health.p.hp === 0 ? "team_defeat_health" : "team_defeat_rounds");
    else if (done) heading = t("over_none");
    else if (view.cur !== null) heading = t(active ? "acting" : "waiting_for", {names: name(view.cur)});
    else heading = t("waiting_platform");
    label("heading", heading, 16, 15, 24, "#ffe0a3");
    label("round", state.replay ? t("replay", state.replay) : t(round.k, round.p),
      16, 48, 18, "#d6e0ec");
    meter("progress", t(progress.k, {...progress.p, now: Math.min(progress.p.now, progress.p.goal)}),
      progress.p.now, progress.p.goal, 86, "#f4bd65");
    meter("health", t("health_of", {hp: health.p.hp, max: 8}), health.p.hp, 8, 139, "#f08283");
    label("shield", t(shield.k, shield.p), 16, 192, 19, "#a9dcff");
    line("divider", 16, 344, 223, 1, "#6d7487");

    const last = view.last;
    const recap = last?.action ? t("used_" + last.action, {name: name(last.seat), amount: last.amount}) : t("objective");
    label("recap", recap, 16, 237, 18, "#f8f2e5");
    if (last?.strike) {
      label("strike", t("strike", last.strike), 16, 264, 18, "#f2b6a3");
    }

    for (const action of active ? view.legal : []) {
      const id = Object.keys(action.move)[0];
      const key = id === "repair" && health.p.hp === 8 ? "repair_full" : action.k;
      scene.controls.push({id, label: t(key), kind: "button"});
    }
    const move = active && event?.type === "tap" ? view.legal.find(action => Object.keys(action.move)[0] === event.id) : null;
    return {scene, ...(move ? {make_move: move.move} : {})};
  }
};
