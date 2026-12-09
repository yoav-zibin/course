const SEAT_TYPES = ["gold", "teal", "violet", "red"];

function shortened(name, limit) {
  const chars = Array.from(name);
  return chars.length > limit ? chars.slice(0, limit - 1).join("") + "…" : name;
}

const gameUI = {
  reduce(message) {
    const input = message.type === "ui_event" ? message.state_changed : message;
    const view = input.view || input.state || {};
    const gifts = view.gifts || [];
    const players = input.players || [];
    const t = (key, values = {}) => ((input.strings || {})[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const player = seat => players[seat]?.name || t("player", {n: seat + 1});
    const ongoing = input.status === "ongoing";
    const seat = input.turn_of_player_indices?.[0] ?? input.acting_for_player_index;
    const active = ongoing && seat != null && input.acting_for_player_index === seat;
    const legal = active ? view.legal || [] : [];
    const winners = view.winners || [];
    const last = view.last;
    const pieces = [];
    const labels = [];
    const label = (id, text, y, font_size, color = "#f8f0e8") =>
      labels.push({id, text, x: 15, y, font_size, color});
    const piece = (id, type, x, y, props) =>
      pieces.push({id, type, board: "table", position: {x, y}, ...props});
    const score = players.map(() => 0);

    for (const [i, gift] of gifts.entries()) {
      const x = 58 + 108 * (i % 4);
      const y = 179 + 101 * Math.floor(i / 4);
      const id = "gift_" + i;
      const wrapped = gift.owner === -1;
      const locked = gift.steals >= 2;
      const canPlay = legal.includes(i);
      const takeBack = active && last?.from === seat && last.gift === i;
      const action = wrapped ? "open" : "steal";
      const status = canPlay ? action : wrapped ? "wrapped" : locked ? "locked" :
        takeBack ? "take_back" : "steal_count";
      const value = gift.value > 0 ? "+" + gift.value : String(gift.value);
      const n = i + 1;
      if (!wrapped) score[gift.owner] += gift.value;
      const name = wrapped ? t("gift", {n}) : t("owned_gift", {n, name: player(gift.owner), value});
      const info = t(status, {n: gift.steals});
      const color = wrapped ? "wrapped" : SEAT_TYPES[gift.owner];

      piece(id, color + (canPlay ? "_active" : ""), x, y, {
        text: wrapped ? "?" : value,
        aria_label: name + " · " + info,
        ...(canPlay ? {actions: ["tap"]} : {}),
        ...(last?.gift === i ? {animation: {kind: "pulse", key: "gift-" + input.move_count}} : {}),
      });
      piece(id + "_owner", "tile_caption", x, y - 38, {
        text: wrapped ? "#" + n : "#" + n + " · " + shortened(player(gift.owner), 7),
      });
      piece(id + "_status", canPlay ? "tile_action" : "tile_caption", x, y + 37, {text: info});
    }

    const heading = winners.length === 1 ? t("winner", {name: shortened(player(winners[0]), 18)}) :
      winners.length > 1 ? t("draw") :
      ongoing && seat != null ? t("turn", {name: shortened(player(seat), 18)}) : t("over_none");
    label("status", heading, 30, 25);
    const hasSteal = legal.some(i => gifts[i]?.owner >= 0);
    const hint = winners.length ? t("final_scores") : active ? t(hasSteal ? "choose" : "choose_open") :
      ongoing ? t("watch") : t("final_scores");
    label("hint", hint, 56, 18, "#eadcf0");

    for (const [i] of players.entries()) {
      const x = 220 + (i - (players.length - 1) / 2) * 108;
      const highlighted = winners.length ? winners.includes(i) : ongoing && i === seat;
      piece("score_" + i, SEAT_TYPES[i] + "_score", x, 93, {
        text: String(score[i]),
        aria_label: t("score", {name: player(i), n: score[i]}),
        ...(highlighted ? {selected: true} : {}),
      });
      piece("score_name_" + i, "score_name", x, 122, {text: shortened(player(i), 10)});
    }

    if (last && gifts[last.gift]) {
      const values = {name: shortened(player(last.to), 11), n: last.gift + 1};
      if (last.from >= 0) values.from = shortened(player(last.from), 11);
      label("last", t(last.from < 0 ? "opened" : "stolen", values), 349, 17);
    }
    if (gifts.length) {
      label("progress", t("progress", {n: gifts.filter(gift => gift.owner >= 0).length, total: gifts.length}),
        376, 17, "#eadcf0");
    }

    const result = {scene: {pieces, labels}};
    if (message.type === "ui_event" && message.event.type === "tap") {
      const gift = legal.find(i => message.event.id === "gift_" + i);
      if (gift !== undefined) result.make_move = {gift};
    }
    return result;
  },
};
