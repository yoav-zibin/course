const ICONS = ["🌙", "🔥", "🌊", "🌿", "⚙", "⭐"];
const CREAM = "#fff3dd";
const GOLD = "#fac78e";

function wrap(text, width) {
  let remaining = Array.from(text.replace(/\s+/gu, " ").trim());
  const lines = [];
  while (remaining.length > width) {
    const space = remaining.slice(0, width + 1).lastIndexOf(" ");
    const split = space >= width - 4 ? space : width;
    lines.push(remaining.slice(0, split).join(""));
    remaining = remaining.slice(split);
    if (remaining[0] === " ") remaining.shift();
  }
  if (remaining.length) lines.push(remaining.join(""));
  return lines;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === "ui_event" ? message.event : null;
    const input = event ? message.state_changed : message;
    const view = input.view || input.state || {};
    const labels = [];
    const pieces = [];
    const controls = [];
    const scene = {labels, pieces, controls};
    if (!view.relay) return {scene};

    const t = (key, values = {}) => ((input.strings || {})[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
    const {icon, used, threads, repeated, lastSeat} = view.relay;
    const options = input.status === "ongoing" && !input.replay && input.acting_for_player_index === view.seat
      ? view.options : [];
    const draftKey = `${input.move_count ?? view.step}:${input.acting_for_player_index}`;
    let draft = options.length && previous?.draftKey === draftKey ? previous.draft : "";
    if (options.length && event?.type === "change" && event.id === "entry" && typeof event.value === "string") {
      draft = event.value;
    }
    const entry = draft.trim();
    const length = Array.from(entry).length;
    const player = seat => {
      const name = input.players?.find(p => p.player_index === seat)?.name || t("seat", {seat: seat + 1});
      const chars = Array.from(name);
      return chars.length > 16 ? chars.slice(0, 15).join("") + "…" : name;
    };
    const label = (id, text, y, font_size, color = CREAM, x = 18) =>
      labels.push({id, text, x, y, font_size, color});

    const title = view.over
      ? t(view.winners.length ? "won" : "lost")
      : input.status === "ongoing" || input.replay ? t("turn", {player: player(view.seat)}) : t("ended");
    wrap(title, 18).forEach((line, i) => label("turn_" + i, line, 11 + i * 24, 23, GOLD));
    label("icons", t("icons", {used: used.length}), 65, 17);
    label("threads", t("threads", {threads}), 65, 17, CREAM, 200);
    if (!view.over) label("prompt", t("prompt", {icon: ICONS[icon]}), 91, 21);
    for (const [i, symbol] of ICONS.entries()) {
      pieces.push({id: "icon_" + i, board: "table", type: used.includes(i) ? "used" : "fresh",
        position: {x: 42 + i * 59, y: 139}, text: symbol});
    }

    const latest = view.history[view.history.length - 1];
    if (latest) {
      const feedback = t(repeated ? "spent" : "added", {icon: ICONS[icon]});
      label("handoff", feedback, 167, 18, GOLD);
      label("last_author", t("line_by", {player: player(lastSeat)}), 190, 16);
      wrap(latest, 21).forEach((line, i) => label("story_" + i, line, 210 + i * 16, 16));
    } else {
      wrap(t("opening"), 24).forEach((line, i) => label("help_" + i, line, 167 + i * 23, 19));
    }
    if (options.length) {
      const entryLabel = length > 72 ? "too_long" : "entry";
      controls.push({id: "entry", kind: "text", label: t(entryLabel), value: draft});
      for (const option of options) {
        const cost = used.includes(option.index);
        controls.push({id: "index_" + option.index, kind: "button",
          label: cost ? t("repeat", {icon: ICONS[option.index]}) : ICONS[option.index],
          disabled: length === 0 || length > 72});
      }
    }
    const result = {scene, local_state: {draftKey, draft}};
    if (event?.type === "tap" && length > 0 && length <= 72) {
      const selected = options.find(option => event.id === "index_" + option.index);
      if (selected) result.make_move = {index: selected.index, entry};
    }
    return result;
  },
};
