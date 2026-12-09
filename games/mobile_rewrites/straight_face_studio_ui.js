const COLORS = ["#ffd696", "#a1e2d6", "#f9b5c8", "#d8c8ff"];
const shorten = (value, limit) => {
  const chars = Array.from(String(value));
  return chars.length > limit ? chars.slice(0, limit - 1).join("") + "…" : chars.join("");
};

// A conservative width budget for SVG, which does not wrap text automatically.
function wrapEntry(entry) {
  const lines = [];
  let line = "", width = 0;
  for (const char of Array.from(entry.replace(/\s+/gu, " "))) {
    const units = char.codePointAt(0) > 255 || "@MW".includes(char) ? 2 : 1.4;
    if (width + units > 52) {
      lines.push(line.trimEnd());
      line = "";
      width = 0;
    }
    if (line || char !== " ") {
      line += char;
      width += units;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === "ui_event" ? message.event : null;
    const input = event ? message.state_changed : message;
    const view = input.view || input.state;
    if (!view?.studio) return {scene:{}};
    const {cue, judge, submitted, lastWinner} = view.studio;
    const players = input.players || [];
    const n = view.scores.length;
    const judging = view.hint === "choose";
    const active = input.status === "ongoing" && !input.replay &&
      input.acting_for_player_index === view.seat;
    const options = active ? view.options : [];
    const writing = options.some(option => option.text);
    const turn = view.step;
    let draft = writing && previous?.turn === turn ? previous.draft : "";
    if (writing && event?.type === "change" && event.id === "entry" && typeof event.value === "string") {
      draft = Array.from(event.value).slice(0, 72).join("");
    }
    const validDraft = /[^\s\p{Default_Ignorable_Code_Point}\p{Cc}]/u.test(draft);
    const t = (key, values = {}) => (input.strings?.[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
    const playerName = (seat, length = 15) => shorten(players[seat]?.name || String(seat + 1), length);
    const labels = [];
    const pieces = [];
    const controls = [];
    const label = (id, text, x, y, font_size, color = "#fff4ea") =>
      labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text) =>
      pieces.push({id, type, board:"table", position:{x, y}, ...(text ? {text} : {})});
    const body = (id, text, y) =>
      wrapEntry(text).forEach((line, index) => label(id + "_" + index, line, 18, y + 15 * index, 14));

    if (view.over) {
      label("round", t("final"), 18, 16, 16, "#f3d598");
      const tied = view.winners.length !== 1;
      label("status", tied ? t("draw") : t("wins", {name:playerName(view.winners[0])}),
        18, 45, 25);
    } else {
      label("round", t("round", {round:Math.floor(turn / n) + 1, total:24 / n}), 18, 16, 16, "#f3d598");
      label("status", t(judging ? "judging" : "writing", {name:playerName(view.seat, 12)}), 18, 45, 22);
      label("progress", judging ? t("anonymous") :
        t("progress", {judge:playerName(judge, 10), count:submitted, total:n - 1}), 18, 75, 16);
      piece("prompt", "cue", 370, 48, cue);
    }

    for (const [seat, score] of view.scores.entries()) {
      label("score_" + seat, t("score", {name:playerName(seat, 9), score}),
        18 + 198 * (seat % 2), 110 + 24 * Math.floor(seat / 2), 17, COLORS[seat]);
    }
    piece("score_divider", "divider", 210, 158);

    const showEntries = !view.over && judging && !options.length;
    if (showEntries) {
      view.board.forEach((entry, index) => body("line_" + index, (index + 1) + ". " + entry, 173 + index * 48));
    } else {
      if (writing) {
        label("instruction", t("write_hint"), 18, 173, 18);
        label("entry_help", t(validDraft ? "ready" : "entry_help"), 18, 201, 15, "#e2cbdc");
        controls.push({id:"entry", kind:"text", label:t("entry"), value:draft});
      } else if (!view.over && judging) {
        label("instruction", t("judge_hint"), 18, 173, 18);
      } else if (!view.over) {
        label("instruction", t("wait_hint"), 18, 173, 18);
      }
      if (lastWinner !== null) {
        const y = view.over ? 175 : 236;
        label("award", t("award", {name:playerName(lastWinner)}), 18, y, 18, COLORS[lastWinner]);
        body("chosen_line", view.history[view.history.length - 1], y + 24);
      }
    }

    for (const option of options) {
      controls.push({id:"index_" + option.index, kind:"button",
        label:option.text ? t("submit") : t("pick", {number:option.index + 1, line:option.label}),
        disabled:option.text && !validDraft});
    }
    const result = {scene:{labels, pieces, controls}, local_state:{turn, draft}};
    if (event?.type === "tap") {
      const selected = options.find(option => event.id === "index_" + option.index);
      if (selected && (!selected.text || validDraft)) {
        result.make_move = selected.text ?
          {index:selected.index, entry:draft.trim()} : {index:selected.index};
      }
    }
    return result;
  },
};
