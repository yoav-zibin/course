const ACTIONS = ["raise", "ease", "spend"];
const COUNTERS = ["tension", "reserve", "scenes"];
const INK = "#fff5ea";
const ACCENT = "#ffcf9d";

function clip(value, limit) {
  const letters = Array.from(value);
  return letters.length > limit ? letters.slice(0, limit - 1).join("") + "…" : value;
}

function storyLines(entry) {
  let letters = Array.from(entry.trim().replace(/\s+/g, " "));
  const lines = [];
  while (letters.length > 28) {
    const space = letters.lastIndexOf(" ", 28);
    const end = space >= 22 ? space : 28;
    lines.push(letters.slice(0, end).join(""));
    letters = Array.from(letters.slice(end).join("").trimStart());
  }
  if (letters.length) lines.push(letters.join(""));
  return lines;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === "ui_event" ? message.event : null;
    const input = event ? message.state_changed : message;
    const view = input.view || input.state;
    const scene = {labels:[], pieces:[], controls:[]};
    const result = {scene};
    if (!view?.ledger) return result;

    const t = (key, values = {}) => (input.strings?.[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const players = input.players || [];
    const player = (seat, limit = 16) => {
      const name = players.find(p => p.player_index === seat)?.name;
      return name ? clip(name, limit) : t("seat", {seat:seat + 1});
    };
    const {risk, reserve, scenes, latest} = view.ledger;
    const active = !view.over && input.status === "ongoing" && !input.replay
      && input.acting_for_player_index === view.seat && view.options.length > 0;
    const legal = new Set(active ? view.options.map(option => option.index) : []);
    let draft = active && previous?.step === view.step ? previous.draft || "" : "";
    if (active && event?.type === "change" && event.id === "entry" && typeof event.value === "string") {
      draft = Array.from(event.value).slice(0, 72).join("");
    }
    result.local_state = {step:view.step, draft};
    const line = (id, text, x, y, font_size, color = INK) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const winner = view.winners.length === 1 ? view.winners[0] : null;
    const heading = view.over ? (winner === null ? t("tie") : t("winner", {name:player(winner)})) :
      input.replay || input.status === "ongoing"
        ? t(active ? "your_turn" : "turn", {name:player(view.seat)})
        : t("waiting");
    line("status", heading, 15, 12, 22, ACCENT);
    const progress = view.over ? t(scenes >= 12 ? "scene_end" : "turn_end") :
      t("turn_count", {turn:view.step + 1});
    line("progress", progress, 15, 41, 16);
    for (const [seat, score] of view.scores.entries()) {
      const leader = view.over && view.winners.includes(seat);
      const current = !view.over && view.seat === seat;
      const marker = leader ? "★ " : current ? "› " : "";
      line("score_" + seat, marker + player(seat, 11) + " · " + score,
        15 + 192 * (seat % 2), 70 + 23 * Math.floor(seat / 2), 18, leader || current ? ACCENT : INK);
    }
    for (const [index, value] of [String(risk), String(reserve), scenes + "/12"].entries()) {
      const key = COUNTERS[index];
      const caption = t(key);
      const x = 70 + 125 * index;
      const danger = key === "tension" && risk >= 5;
      scene.pieces.push({id:key, board:"table", type:danger ? "warning" : "counter",
        position:{x, y:157}, text:value, aria_label:caption + " " + value, actions:[]});
      line(key + "_caption", caption, x - 50, 119, 17, danger ? ACCENT : INK);
    }
    if (latest) {
      const points = latest.points > 0 ? "+" + latest.points : String(latest.points);
      line("latest", t("latest", {name:player(latest.seat, 11), action:t(ACTIONS[latest.index]), points}),
        15, 191, 16, ACCENT);
      const [entry = ""] = view.history.slice(-1);
      for (const [index, text] of storyLines(entry).entries()) {
        line("entry_" + index, text, 15, 217 + index * 19, 17);
      }
      if (latest.crisis) line("crisis", t("crisis"), 15, 277, 16, ACCENT);
      for (const [index, prior] of view.history.slice(-3, -1).reverse().entries()) {
        const preview = clip(prior.replace(/\s+/g, " ").trim(), 27);
        line("prior_" + index, "↶ " + preview, 15, 303 + index * 20, 16, "#dbc4c9");
      }
    }

    if (active) {
      scene.controls.push({id:"entry", kind:"text", label:t("entry"), value:draft});
      for (const [index, key] of ACTIONS.entries()) {
        const id = "index_" + index;
        const label = index === 0 && risk >= 5 ? "raise_crisis" :
          index === 2 && !legal.has(index) ? "reserve_empty" : key + "_effect";
        const disabled = !legal.has(index) || !draft.trim();
        scene.controls.push({id, kind:"button", label:t(label, {amount:Math.min(risk, 3 - index)}), disabled});
        if (!disabled && event?.type === "tap" && event.id === id) {
          result.make_move = {index, entry:draft.trim()};
        }
      }
    }
    return result;
  },
};
