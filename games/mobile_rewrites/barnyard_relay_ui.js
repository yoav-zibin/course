const SYMBOLS = ["🌙", "🔥", "🌊", "🌿", "⚙", "⭐"];
const SYMBOL_KEYS = ["moon", "flame", "wave", "sprig", "gear", "star"];
const TRAIL_LENGTH = 7;
const INK = "#f4f7e9";
const ACCENT = "#d3ef9f";
const WARNING = "#ffdc83";

const gameUI = {
  reduce(message) {
    const event = message.type === "ui_event" ? message.event : null;
    const input = event ? message.state_changed : message;
    const view = input.view || input.state;
    const scene = {labels:[], pieces:[], controls:[]};
    const result = {scene};
    if (!view?.relay) return result;

    const {recalled, chances, last_guess} = view.relay;
    const studying = view.hint === "remember";
    const ready = studying && view.board.length === TRAIL_LENGTH;
    const ongoing = !view.over && (input.status === "ongoing" || Boolean(input.replay));
    const active = ongoing && !input.replay && input.acting_for_player_index === view.seat;
    const legal = new Set(active ? view.options.map(option => option.index) : []);
    const t = (key, values = {}) => (input.strings?.[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const player = input.players?.find(p => p.player_index === view.seat);
    const letters = Array.from(player?.name || "");
    const name = letters.length > 18 ? letters.slice(0, 17).join("") + "…" : letters.join("");
    const directionX = x => input.direction === "rtl" ? 360 - x : x;
    const line = (id, text, y, size, color = INK) =>
      scene.labels.push({id, text, x:14, y, font_size:size, color});
    const piece = (id, type, x, y, text, aria_label, enabled = false) =>
      scene.pieces.push({id, board:"table", type, position:{x:directionX(x), y},
        text, aria_label, actions:enabled ? ["tap"] : []});

    if (!ongoing && !view.over) {
      line("phase", t("waiting"), 16, 22, ACCENT);
      return result;
    }
    const heading = view.over ? (recalled === TRAIL_LENGTH ? "won" : "lost") :
      studying ? "study" : "recall";
    line("phase", t(heading), 14, 23, chances === 0 ? WARNING : ACCENT);
    if (ongoing) {
      line("turn", active ? t("your_turn") : name ? t("turn", {player:name}) :
        t("seat_turn", {seat:view.seat + 1}), 46, 17);
    }

    if (studying) {
      line("progress", t("revealed", {count:view.board.length}), 72, 17);
      line("hint", t(ready ? "ready" : "study_hint"), 98, 15);
      for (let index = 0; index < TRAIL_LENGTH; index++) {
        const symbol = view.board[index];
        const x = 57 + 82 * (index % 4);
        const y = 156 + 70 * Math.floor(index / 4);
        scene.labels.push({id:"number_" + index, text:String(index + 1),
          x:directionX(x) - 5, y:y + 27, font_size:14, color:INK});
        const type = symbol ? (index === view.board.length - 1 ? "latest" : "revealed") : "empty";
        const label = symbol ? t(SYMBOL_KEYS[SYMBOLS.indexOf(symbol)]) : t("hidden");
        piece("trail_" + index, type, x, y, symbol || "?", t("slot", {position:index + 1, label}));
      }
      if (legal.has(0)) {
        scene.controls.push({id:"trail_action", kind:"button", label:t(ready ? "hide" : "reveal")});
        if (event?.type === "tap" && event.id === "trail_action") result.make_move = {index:0};
      }
      return result;
    }

    line("progress", t("recalled", {count:recalled}), view.over ? 52 : 72, 17);
    line("chances", t("chances", {count:chances}), view.over ? 79 : 98, 17,
      chances <= 1 ? WARNING : INK);
    if (ongoing) {
      line("hint", t("recall_hint", {position:recalled + 1}), 126, 16);
      for (const [index, symbol] of SYMBOLS.entries()) {
        const id = "guess_" + index;
        const enabled = legal.has(index);
        piece(id, enabled ? "choice" : "waiting", 66 + 114 * (index % 3),
          179 + 58 * Math.floor(index / 3), symbol, t(SYMBOL_KEYS[index]), enabled);
        if (enabled && event?.type === "tap" && event.id === id) result.make_move = {index};
      }
    }
    if (last_guess) {
      const {correct, symbol} = last_guess;
      line("feedback", t(correct ? "correct" : "wrong", {symbol}), view.over ? 112 : 271,
        16, correct ? ACCENT : WARNING);
    }
    return result;
  },
};
