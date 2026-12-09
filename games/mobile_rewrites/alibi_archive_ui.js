const SYMBOLS = ["🌙", "🔥", "🌊"];

const gameUI = {
  reduce(message, previous) {
    const event = message.type === "ui_event" ? message.event : null;
    const input = event ? message.state_changed : message;
    const view = input.view || input.state;
    if (!view?.archive) return {scene:{labels:[], pieces:[]}};
    const {files, cleared, culprit, latest} = view.archive;
    const t = (key, fields = {}) => ((input.strings || {})[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (_, field) => fields[field]);
    const playerName = seat => {
      const name = (input.players || []).find(player => player.player_index === seat)?.name;
      if (!name) return t("player", {number:seat + 1});
      const characters = Array.from(name);
      return characters.length > 16 ? characters.slice(0, 15).join("") + "…" : name;
    };
    const active = input.status === "ongoing" && !input.replay &&
      input.acting_for_player_index === view.seat;
    const legal = new Set(active ? view.options.map(option => option.index) : []);
    let suspect = previous?.step === view.step && legal.has(previous.suspect + files.length)
      ? previous.suspect : null;
    let move;
    if (event?.type === "tap") {
      const option = view.options.find(item => event.id === "action_" + item.index && legal.has(item.index));
      if (option && option.index < files.length) move = {index:option.index};
      if (option && option.index >= files.length) suspect = option.index - files.length;
      if (event.id === "cancel") suspect = null;
      if (event.id === "confirm" && suspect !== null) move = {index:suspect + files.length};
    }

    const labels = [];
    const pieces = [];
    const label = (id, text, y, size = 16, color = "#f4e5d4") =>
      labels.push({id, text, x:12, y, font_size:size, color});
    const piece = (id, type, x, y, text, aria_label, enabled = false) =>
      pieces.push({id, board:"table", type, position:{x, y}, text, aria_label, actions:enabled ? ["tap"] : []});
    const resultKey = value => value ? "present" : "absent";
    const resultMark = value => value === null ? "?" : value ? "✓" : "−";
    const solved = culprit !== null;

    if (solved) {
      label("turn", t("winner", {name:playerName(view.winners[0])}), 23, 20, "#f8ca86");
      label("feedback", t("solution", {number:culprit + 1}), 47);
    } else {
      const turn = input.turn_of_player_indices?.[0] ?? view.seat;
      label("turn", view.over || input.status === "over" ? t("ended") :
        active ? t("your_turn") : t("turn", {name:playerName(turn)}), 23, 20, "#f8ca86");
      if (latest === null) {
        label("feedback", t("goal"), 47);
      } else if (latest < files.length) {
        const {bit, result} = files[latest];
        label("feedback", t(resultKey(result), {number:latest + 1, symbol:SYMBOLS[bit]}), 47);
      } else {
        label("feedback", t("wrong", {number:latest - files.length + 1}), 47);
      }
    }

    label("files", t("files"), 79, 17);
    for (const [index, {bit, result: value}] of files.entries()) {
      const symbol = SYMBOLS[bit];
      const text = (index + 1) + " " + symbol + " " + resultMark(value);
      const key = value === null ? "inspect" : resultKey(value);
      const type = value === null ? (legal.has(index) ? "file_action" : "file") : "evidence";
      piece("action_" + index, type, 40 + 70 * index, 107, text,
        t(key, {number:index + 1, symbol}), legal.has(index));
    }

    label("suspects", t("suspects"), 151, 17);
    for (let index = 0; index < 8; index++) {
      const option = index + files.length;
      const symbols = SYMBOLS.filter((_, bit) => index & (1 << bit)).join(" ");
      const out = cleared.includes(index);
      const type = index === culprit ? "culprit" : index === suspect ? "selected" :
        out ? "cleared" : legal.has(option) ? "suspect_action" : "suspect";
      const key = index === culprit ? "culprit" : out ? "wrong" : "suspect";
      piece("action_" + option, type, 48 + 88 * (index % 4), 181 + 49 * Math.floor(index / 4),
        (out ? "× " : index === culprit ? "✓ " : "") + (index + 1) + " " + (symbols || "—"),
        t(key, {number:index + 1, symbols: symbols || t("none")}), legal.has(option));
    }

    if (suspect !== null) {
      label("prompt", t("confirm_prompt", {number:suspect + 1}), 271, 17);
      piece("confirm", "confirm", 96, 303, t("accuse"), t("confirm_prompt", {number:suspect + 1}), true);
      piece("cancel", "cancel", 264, 303, t("cancel"), t("cancel"), true);
    } else if (active) {
      label("prompt", t("prompt"), 271, 16);
    }

    const result = {scene:{labels,pieces}, local_state:{step:view.step,suspect}};
    if (move) result.make_move = move;
    return result;
  },
};
