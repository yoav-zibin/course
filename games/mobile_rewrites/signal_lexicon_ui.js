const SCORE_COLORS = ["#ffe0a1", "#92ded3", "#ffc7d1", "#d4caff"];
const ICON_NAMES = ["moon", "fire", "wave", "sprig", "gear", "star"];

function shorten(value, limit) {
  const chars = Array.from(value);
  return chars.length > limit ? chars.slice(0, limit - 1).join("") + "…" : value;
}

function clueLines(value) {
  const chars = Array.from(value);
  const lines = [];
  while (chars.length) {
    const space = chars.slice(0, 22).lastIndexOf(" ");
    const needed = chars.length - (3 - lines.length) * 22;
    const length = chars.length > 22 && space + 1 >= Math.max(15, needed) ? space + 1 : 22;
    lines.push(chars.splice(0, length).join("").trim());
  }
  return lines;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === "ui_event" ? message.event : null;
    const input = event ? message.state_changed : message;
    const view = input.view || input.state || {};
    const t = (key, values = {}) => ((input.strings || {})[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ""));
    const ongoing = input.status === "ongoing" && !view.over;
    const active = ongoing && !input.replay && input.acting_for_player_index === view.seat;
    const options = active ? view.options || [] : [];
    const writing = options[0]?.text === true;
    const guessing = view.hint === "guess";
    const scores = view.scores || [];
    const winners = view.winners || [];
    const player = seat => shorten(input.players?.[seat]?.name || t("seat", {number:seat+1}), 12);
    let draft = writing && previous?.step === view.step ? previous.draft || "" : "";
    if (writing && event?.type === "change" && event.id === "entry" && typeof event.value === "string") {
      draft = Array.from(event.value).slice(0, 72).join("");
    }

    const labels = [];
    const pieces = [];
    const controls = [];
    const label = (id, text, x, y, font_size = 18, color = "#fdf2d5") =>
      labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, aria_label, actions = []) =>
      pieces.push({id, type, board:"table", position:{x,y}, text, aria_label, actions});

    const round = Math.min(18, 1 + Math.floor((view.step || 0) / 2));
    label("round", t(view.over ? "final_scores" : "round", {round}), 18, 23, 17, "#aee0dd");
    const status = view.over
      ? winners.length === 1 ? t("winner", {player:player(winners[0])}) : t("tie")
      : ongoing ? t(guessing ? "player_guesses" : "player_writes", {player:player(view.seat)})
      : t("ended");
    label("status", status, 18, 49, 20);
    for (const [seat, score] of scores.entries()) {
      const marked = view.over ? winners.includes(seat) : ongoing && seat === view.seat;
      label("score_" + seat, (marked ? "◆ " : "") + player(seat) + " · " + score,
        18 + 184 * (seat % 2), 76 + 23 * Math.floor(seat / 2), 16, SCORE_COLORS[seat]);
    }

    const board = view.board || [];
    if (writing) {
      label("prompt", t("secret"), 18, 130, 20);
      const symbol = options[0].label;
      piece("secret_symbol", "secret", 195, 191, symbol, t("secret") + " " + symbol);
      label("instruction", t("invent"), 18, 261);
      controls.push({id:"entry", kind:"text", label:t("entry"), value:draft});
      controls.push({id:"index_0", kind:"button", label:t("send"), disabled:!draft.trim()});
    } else if (guessing && !view.over) {
      label("prompt", t("clue"), 18, 128, 20);
      for (const [index, line] of clueLines(board[0] || "").entries()) {
        label("clue_" + index, line, 18, 153 + index * 19, 17);
      }
      for (const option of options) {
        const {index} = option;
        piece("index_" + index, "guess", 72 + 123 * (index % 3), 244 + 51 * Math.floor(index / 3),
          option.label, t(ICON_NAMES[index]), ["tap"]);
      }
    }

    if (view.last_guess) {
      const {chosen, answer} = view.last_guess;
      const correct = chosen === answer;
      label("result", t(correct ? "correct" : "incorrect"), 18, 331, 18, correct ? "#a7edd6" : "#ffcfb8");
      label("answer", t("answer", {chosen, answer}), 18, 353, 17);
    }
    const dictionary = guessing ? board.slice(1) : board;
    label("dictionary", t("dictionary"), 18, 381, 18, "#aee0dd");
    for (const [index, line] of dictionary.entries()) {
      const split = line.lastIndexOf(" = ");
      const word = line.slice(0, split);
      const symbol = line.slice(split + 3);
      piece("word_" + index, "word", 103 + 184 * (index % 2), 405 + 29 * Math.floor(index / 2),
        symbol + "  " + shorten(word, 9), line);
    }
    if (!dictionary.length) label("empty", t("empty"), 18, 410, 16, "#aee0dd");

    const result = {scene:{labels,pieces,controls}, local_state:{step:view.step ?? 0,draft}};
    if (event?.type === "tap") {
      const option = options.find(o => event.id === "index_" + o.index);
      if (option && (!option.text || draft.trim())) {
        result.make_move = option.text ? {index:option.index, entry:draft.trim()} : {index:option.index};
      }
    }
    return result;
  },
};
