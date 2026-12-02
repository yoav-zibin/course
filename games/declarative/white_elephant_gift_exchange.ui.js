const SEAT_TYPES = ["gold", "teal", "violet", "red"];

const gameUI = {
  reduce(message) {
    const input = message.type === "ui_event" ? message.state_changed : message;
    const view = input.view || input.state || {};
    const players = input.players || [];
    const t = key => (input.strings || {})[key] || WORDS[key];
    const active = input.status === "ongoing" && input.acting_for_player_index != null;
    const legal = active ? view.legal || [] : [];
    const pieces = [];
    for (const [i, gift] of (view.gifts || []).entries()) {
      const x = 68 + 101 * (i % 4);
      const y = 100 + 127 * Math.floor(i / 4);
      const wrapped = gift.owner === -1;
      const id = "gift_" + i;
      pieces.push({
        id, board: "table", position: {x, y},
        type: (wrapped ? "wrapped" : SEAT_TYPES[gift.owner]) + (legal.includes(i) ? "_active" : ""),
        text: wrapped ? "?" : String(gift.value),
        ...(legal.includes(i) ? {actions: ["tap"]} : {}),
      });
      if (!wrapped) {
        pieces.push({
          id: id + "_owner", board: "table", position: {x, y: y + 53},
          type: "owner", text: Array.from(players[gift.owner]?.name || String(gift.owner + 1)).slice(0, 9).join(""),
        });
      }
    }
    const labels = [];
    const status = active ? "your_turn" : input.status === "over" ? "over_none" : null;
    if (status) labels.push({id: "status", x: 20, y: 365,
      text: t(status), font_size: 15, color: "#f3ead9"});
    const result = {scene: {pieces, labels}};
    if (message.type === "ui_event" && message.event.type === "tap") {
      const gift = legal.find(i => message.event.id === "gift_" + i);
      if (gift !== undefined) result.make_move = {gift};
    }
    return result;
  },
};
