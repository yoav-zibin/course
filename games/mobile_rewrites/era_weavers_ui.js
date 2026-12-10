const short = (value, limit) => {
  const chars = Array.from(value);
  return chars.length > limit ? chars.slice(0, limit - 1).join("") + "…" : value;
};

const gameUI = {
  reduce(message, previous) {
    const event = message.type === "ui_event" ? message.event : null;
    const input = event ? message.state_changed : message;
    const view = input.view || input.state;
    if (!view?.board?.length) return {scene:{labels:[], pieces:[], controls:[]}};

    const t = (key, fields = {}) => (input.strings?.[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (_, field) => fields[field]);
    const name = (seat, limit = 14) => short(
      input.players?.find(player => player.player_index === seat)?.name ||
      t("player", {number:seat + 1}), limit);
    const now = view.board[0].slice(2);
    // The versioned rules use "N. YEAR · TITLE" for each public row.
    const timeline = view.board.slice(1).map(row => {
      const divider = row.indexOf(" · ");
      return {year:row.slice(row.indexOf(". ") + 2, divider), title:row.slice(divider + 3)};
    });
    const over = view.over || input.status === "over";
    const active = !over && !input.replay && input.status === "ongoing" &&
      input.acting_for_player_index === view.seat;
    const options = active ? view.options : [];
    let draft = options.length && previous?.step === view.step ? previous.draft || "" : "";
    if (options.length && event?.type === "change" && event.id === "entry" &&
        typeof event.value === "string") {
      draft = event.value;
    }

    const entry = draft.trim();
    const tooLong = Array.from(entry).length > 72;
    const ready = Boolean(entry) && !tooLong;

    const labels = [];
    const pieces = [];
    const controls = [];
    const label = (id, text, x, y, font_size, color = "#f6ecd9") =>
      labels.push({id, text, x, y, font_size, color});
    const status = over ? (view.winners.length === 1 ? t("winner", {name:name(view.winners[0])}) :
      view.winners.length > 1 ? t("draw") : t("ended")) :
      active ? t("your_turn") : t("turn", {name:name(view.seat)});
    label("status", status, 12, 22, 20, "#ffda90");
    view.scores.forEach((score, seat) => {
      const marked = over ? view.winners.includes(seat) : seat === view.seat;
      label("score_" + seat, (marked ? "◆ " : "") + name(seat, 9) + " · " + score,
        12 + 174 * (seat % 2), 46 + 20 * Math.floor(seat / 2), 15,
        marked ? "#ffda90" : "#f6ecd9");
    });
    if (!over) label("round", t("round", {turn:view.step + 1, year:now}), 12, 89, 18);
    const latest = view.history[view.history.length - 1];
    if (latest) {
      const correct = latest.startsWith("✓ ");
      label("feedback", t(correct ? "placed" : "missed"), 12, 113, 15,
        correct ? "#a7e4ca" : "#ffc2ae");
      label("last_event", short(latest.slice(2), 21), 12, 133, 15);
    } else {
      label("feedback", t("goal"), 12, 113, 15);
    }
    label("timeline", t("timeline", {count:timeline.length}), 12, 158, 16, "#adc6db");
    for (const [i, {year, title}] of timeline.entries()) {
      const text = year + " · " + title;
      pieces.push({id:"event_" + year, board:"table", type:"event",
        position:{x:180, y:181 + 25 * i}, text:year + " · " + short(title, 18),
        aria_label:text, actions:[]});
    }

    if (options.length) controls.push({id:"entry", kind:"text", label:t(tooLong ? "too_long" : "entry", {year:now}), value:draft});
    for (const {index} of options) {
      const earlier = timeline[index - 1];
      const later = timeline[index];
      const placement = earlier && later ? t("between", {first:earlier.year, last:later.year}) :
        later ? t("before", {year:later.year}) : t("after", {year:earlier.year});
      controls.push({id:"index_" + index, kind:"button", label:placement, disabled:!ready});
    }
    const result = {scene:{labels,pieces,controls}, local_state:{step:view.step,draft}};
    if (event?.type === "tap" && ready) {
      const option = options.find(({index}) => event.id === "index_" + index);
      if (option) result.make_move = {index:option.index, entry};
    }
    return result;
  },
};
