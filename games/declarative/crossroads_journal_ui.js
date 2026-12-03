const WORDS = {
  "entry": "Your text",
  "server_choose_an_available_action": "Choose an available action.",
  "player": "Player {n}",
  "winner": "{name} wins",
  "draw": "Tie for the highest score",
  "replay": "Replay",
  "ended": "Match ended",
  "your_turn": "Your turn",
  "turn": "{name}’s turn",
  "progress": "Entries: {count} / 15",
  "where": "Group at stop {stop}. Visits: {count}",
  "stop": "Stop {stop}. Visits: {count}",
  "last": "{name} wrote at stop {stop}",
  "start": "The group starts at stop {stop}",
  "write_entry": "Write an entry, then choose a stop",
  "one_stop": "1 ahead: stop {stop}",
  "two_stops": "2 ahead: stop {stop}"
};

const STOPS = [
  {x:66, y:137}, {x:182, y:137}, {x:298, y:137}, {x:414, y:137},
  {x:414, y:200}, {x:240, y:200}, {x:66, y:200},
];
const INK = "#fff4df";
const GOLD = "#ffd587";
const MINT = "#a4e3d3";

function shorten(value, limit) {
  const chars = Array.from(String(value));
  return chars.length > limit ? chars.slice(0, limit - 1).join("") + "…" : chars.join("");
}

// A line of 24 characters fits even with wide glyphs on narrow screens.
function journalLines(entry) {
  const chars = Array.from(entry.replace(/\s+/g, " "));
  const lines = [];
  for (let start = 0; start < chars.length; start += 24) {
    lines.push(chars.slice(start, start + 24).join(""));
  }
  return lines;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === "ui_event" ? message.event : null;
    const input = event ? message.state_changed : message;
    const view = input.view || input.state || {};
    const t = (key, values = {}) => (input.strings?.[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
    const players = input.players || [];
    const scores = view.scores || [];
    const winners = view.winners || [];
    const step = view.step ?? 0;
    const name = seat => shorten(players[seat]?.name || t("player", {n:seat + 1}), 12);
    const live = input.status === "ongoing" && !view.over && !input.replay;
    const options = live && input.acting_for_player_index === view.seat ? view.options || [] : [];
    let draft = options.length && previous?.step === step && previous.seat === view.seat ? previous.draft : "";
    if (options.length && event?.type === "change" && event.id === "entry" && typeof event.value === "string") {
      draft = Array.from(event.value).slice(0, 72).join("");
    }
    const ready = Boolean(draft.trim());
    const labels = [], pieces = [], controls = [];
    const label = (id, text, x, y, font_size, color = INK) =>
      labels.push({id, text, x, y, font_size, color});
    const status = view.over
      ? winners.length === 1 ? t("winner", {name:name(winners[0])}) : t("draw")
      : input.replay ? t("replay") : input.status === "over" ? t("ended")
        : options.length ? t("your_turn") : t("turn", {name:name(view.seat ?? 0)});
    label("status", status, 16, 12, 25, GOLD);
    label("progress", t("progress", {count:step}), 16, 46, 18);
    for (const [seat, score] of scores.entries()) {
      const leader = view.over && winners.includes(seat);
      const acting = live && seat === view.seat;
      label("score_" + seat, (leader ? "★ " : acting ? "▶ " : "") + name(seat) + " · " + score,
        16 + 235 * (seat % 2), 70 + 23 * Math.floor(seat / 2), 18,
        leader ? GOLD : acting ? MINT : INK);
    }

    let current = "";
    for (const [i, stop] of (view.board || []).entries()) {
      const [marker, visits] = stop.split(" · ");
      const here = marker.endsWith(" ●");
      const title = here ? marker.slice(0, -2) : marker;
      if (here) current = title;
      const legal = options.findIndex(option => option.index === i);
      pieces.push({
        id:"stop_" + i, board:"table", type:here ? "current" : legal >= 0 ? "legal" : "tile",
        position:STOPS[i],
        aria_label:t(here ? "where" : "stop", {stop:title, count:visits}),
        actions:legal >= 0 && ready ? ["tap"] : [],
      });
      label("symbol_" + i, here ? "● " + title : title, STOPS[i].x - 29, STOPS[i].y - 20, 20, "#2b231b");
      label("visits_" + i, (legal >= 0 ? "→" + (legal + 1) + " · " : "") + visits + "×",
        STOPS[i].x - 25, STOPS[i].y + 8, 14, "#2b231b");
    }
    const history = view.history || [];
    const last = history[history.length - 1];
    if (last && current && scores.length) {
      // Rounds advance one seat per accepted move. Terminal state retains the
      // final author's seat because there is no next turn.
      const author = view.over ? view.seat : (view.seat + scores.length - 1) % scores.length;
      label("journal_heading", t("last", {name:name(author), stop:current}), 16, 236, 18, GOLD);
      const lines = journalLines(last);
      lines.forEach((line, i) => label("journal_" + i, line, 16, 259 + i * 20, 17));
      history.slice(-3, -1).reverse().forEach((entry, i) =>
        label("older_" + i, "· " + shorten(entry.replace(/\s+/g, " "), 33), 16,
          266 + lines.length * 20 + i * 19, 16, "#e1cbb6"));
    } else if (current) {
      label("start", t("start", {stop:current}), 16, 236, 18, GOLD);
    }

    if (options.length) {
      controls.push({id:"entry", kind:"text", label:t(ready ? "entry" : "write_entry"), value:draft});
      for (const [i, option] of options.entries()) {
        controls.push({id:"index_" + option.index, kind:"button", disabled:!ready,
          label:t(i === 0 ? "one_stop" : "two_stops", {stop:option.label})});
      }
    }
    const paths = pieces.length === STOPS.length
      ? [{id:"loop", points:[...STOPS, STOPS[0]], color:"#b08b5c", width:4}] : [];
    const result = {scene:{labels, pieces, paths, controls}, local_state:{step, seat:view.seat ?? 0, draft}};
    if (ready && event?.type === "tap") {
      const option = options.find(({index}) => event.id === "index_" + index || event.id === "stop_" + index);
      if (option) result.make_move = {index:option.index, entry:draft.trim()};
    }
    return result;
  },
};
