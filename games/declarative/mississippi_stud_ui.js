const WIDTH = 420;
const GOLD = "#fde68a";
const PALE = "#d1fae5";
const WHITE = "#f8fafc";

function cardName(card) {
  const rank = Number(card.slice(1));
  return ({11: "J", 12: "Q", 13: "K", 14: "A"}[rank] || rank) +
    ({S: "♠", H: "♥", D: "♦", C: "♣"}[card[0]] || "");
}

function wrap(text, size) {
  const words = text.match(/[⺀-鿿＀-￯]|[^\s⺀-鿿＀-￯]+|\s+/g) || [];
  const lines = [];
  let line = "", width = 0;
  for (const word of words) {
    const used = size * word.length * (word.charCodeAt(0) >= 0x2e80 ? 1 : 0.62);
    if (line && word.trim() && width + used > WIDTH - 32) {
      lines.push(line.trim());
      line = "";
      width = 0;
    }
    line += word;
    width += used;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

const gameUI = {
  reduce(message) {
    const m = message.type === "ui_event" ? message.state_changed : message;
    const view = m.view || m.state;
    const scene = {pieces: [], labels: [], controls: []};
    const out = {scene};
    if (!view) return out;

    const t = (key, params = {}) => String((m.strings || {})[key] || key)
      .replace(/\{(\w+)\}/g, (token, name) => params[name] ?? token);
    const name = seat => {
      const player = (m.players || []).find(player => player.player_index === seat);
      return (player?.name || t("seat", {n: seat + 1})).slice(0, 26);
    };
    const active = !m.replay && !view.over && m.status === "ongoing" &&
      Number.isInteger(m.acting_for_player_index) && m.acting_for_player_index === view.cur;
    const me = m.my_player_index;
    const round = view.round;
    const board = view.panels.find(panel => panel.id === "board");
    const hand = view.panels.find(panel => panel.id === "hand");
    const result = view.previous;
    let y = 12;

    function label(id, text, x, top, size, color) {
      scene.labels.push({id, text, x, y: top, font_size: size, color});
    }
    function line(id, text, size = 19, color = WHITE) {
      wrap(text, size).forEach((part, index) => {
        label(id + "_" + index, part, 16, y, size, color);
        y += size + 4;
      });
    }
    function cards(id, values, firstX, top, gap, type) {
      values.forEach((card, i) => scene.pieces.push({
        id: id + "_" + i, board: "table", type, asset: card,
        position: {x: firstX + gap * i, y: top},
        aria_label: card === "back" ? t("hidden_card") : cardName(card),
        actions: [],
      }));
    }

    if (m.replay) line("status", t("replay", m.replay), 22, GOLD);
    else if (view.over && view.winners.length === 1) line("status", t("over_wins", {name: name(view.winners[0])}), 22, GOLD);
    else if (view.over && view.winners.length > 1) line("status", t("tied"), 22, GOLD);
    else if (view.over || m.status === "over") line("status", t("over_none"), 22, GOLD);
    else if (active) line("status", t("your_turn"), 22, GOLD);
    else line("status", t("waiting_for", {names: name(view.cur)}), 22, GOLD);

    line("round", view.over ? t("final_hand") : t("casino_hand", {n: round.hand, total: round.total, ante: round.ante}), 18, PALE);
    if (!view.over) line("street", t(["third", "fourth", "fifth"][round.street]), 18, PALE);
    y += 3;
    label("board_title", t("community"), 16, y, 16, PALE);
    if (hand) label("hand_title", t("your_hand"), 246, y, 16, PALE);
    cards("board", board.items.map(item => item.c), 45, y + 61, 64, "card");
    if (hand) cards("hand", hand.items.map(item => item.c), 275, y + 61, 64, "card");
    y += 107;

    if (hand && !view.over) {
      line("stake", t(round.folded[me] ? "folded_stake" : "your_bet", {n: round.wager}), 18);
    }
    if (view.last && !view.over) {
      const {seat, amount} = view.last;
      line("last", t(amount ? "last_bet" : "last_fold", {name: name(seat), n: amount}), 17, PALE);
    }
    if (result) {
      if (!view.over) line("previous", t("previous_hand"), 18, PALE);
      if (result.own) {
        const delta = result.deltas[me];
        line("result", t("hand_result", {hand: t(result.own.key), delta: delta > 0 ? "+" + delta : delta}), 18, GOLD);
      }
      if (!view.over && (result.shown.length || result.own)) {
        if (result.shown.length) cards("previous_board", result.shown, 34, y + 26, 43, "small_card");
        if (result.own) cards("previous_hand", result.own.cards, 264, y + 26, 43, "small_card");
        y += 57;
      }
    }

    y += 4;
    line("scores", t(result ? "scores_delta" : "scores"), 18, PALE);
    view.scores.forEach((score, seat) => {
      const delta = result?.deltas[seat];
      const isTurn = !view.over && view.cur === seat;
      const isWinner = view.over && view.winners.includes(seat);
      const fullName = name(seat);
      const shortName = fullName.length > 17 ? fullName.slice(0, 16) + "…" : fullName;
      const player = (isTurn ? "▶ " : "") + shortName;
      const display = seat === me ? t("player_you", {name: player}) : player;
      const color = isTurn || isWinner ? GOLD : WHITE;
      label("player_" + seat, display, 16, y, 17, color);
      label("score_" + seat, String(score), result ? 281 : 337, y, 18, color);
      if (result) label("delta_" + seat, delta > 0 ? "+" + delta : String(delta), 352, y, 18, color);
      y += 24;
    });

    const legal = active ? view.legal : [];
    const controls = legal.map((entry, index) => ({
      id: "action_" + index, kind: "button", label: t(entry.k, entry.p),
    }));
    scene.controls = controls;
    if (message.type === "ui_event" && message.event.type === "tap") {
      const index = controls.findIndex(control => control.id === message.event.id);
      if (index >= 0) out.make_move = legal[index].move;
    }
    return out;
  },
};
