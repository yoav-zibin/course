const WAR_STRINGS = {"title": "War", "player": "Player {n}", "cards_left": "{count} cards", "round": "Round {n}", "pile": "Battle pile: {count}", "flip": "Flip top card", "flip_hint": "Tap your highlighted deck to flip the top card.", "waiting": "Waiting for {name} to flip…", "war": "Tie for highest · one card down, one up", "battle": "High card wins the pile.", "face_down": "Face down", "revealed": "{rank} of {suit}", "wins_round": "{name} wins the pile!", "wins_game": "{name} wins the game!", "draw": "The game is a draw.", "suit_clubs": "Clubs", "suit_diamonds": "Diamonds", "suit_hearts": "Hearts", "suit_spades": "Spades", "server_game_over": "game over", "server_not_seated": "not seated", "server_not_your_turn": "not your turn", "server_bad_move": "bad move", "server_no_cards_to_flip": "no cards to flip", "server_not_enough_cards_for_war": "not enough cards for war", "turn": "{name} to play", "flip_war": "Play two war cards", "collect": "Resolve the battle", "takes_cards": "{name} takes {count} cards", "war_draw": "No tied player can continue the war", "limit": "Turn limit reached · final deck counts", "ended": "Match ended"};

const WAR_RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const WAR_SUITS = ["suit_clubs", "suit_diamonds", "suit_hearts", "suit_spades"];

function warPlaces(count, seat) {
  const x = seat % 2 === 0 ? 120 : 360;
  const y = count === 2 ? 264 : seat < 2 ? 206 : 375;
  return {name: {x, y: y - 72}, deck: {x: x - 49, y}, card: {x: x + 49, y}};
}

function warShortName(name) {
  const characters = Array.from(name);
  return characters.length > 16 ? characters.slice(0, 15).join("") + "…" : name;
}

var gameUI = {
  reduce(message) {
    const m = message.type === "ui_event" ? message.state_changed : message;
    const v = m.view || m.state || {};
    const strings = {...WAR_STRINGS, ...m.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ""));
    const counts = v.counts || [];
    const names = counts.map((_, seat) => m.players?.find(p => p.player_index === seat)?.name
      || t("player", {n: seat + 1}));
    const name = seat => warShortName(names[seat] || t("player", {n: seat + 1}));
    const ongoing = m.status === "ongoing";
    const over = m.status === "over";
    const turn = m.turn_of_player_indices?.[0] ?? v.turnIdx;
    const action = ongoing && !m.replay && Number.isInteger(turn) && m.acting_for_player_index === turn
      ? v.legalMoves?.[0] : undefined;
    const flip = v.stage === "war" ? "flip_war" : "flip";
    const pieces = [];
    const controls = action ? [{id: "play", kind: "button", label: t(action.continue ? "collect" : flip)}] : [];
    const text = (id, type, position, label, aria = label) => pieces.push({
      id, type, board: "table", position, text: label, aria_label: aria, actions: []
    });

    const last = v.last_move;
    let status = "";
    if (over) {
      status = last?.end_reason
        ? v.winner == null ? t("draw") : t("wins_game", {name: name(v.winner)})
        : t("ended");
    } else if (ongoing) {
      status = t("turn", {name: name(turn)});
    }
    text("status", "status", {x: 240, y: 24}, status);

    let feedback = v.stage === "war" ? t("war") : t("battle");
    if (last?.winner != null) {
      feedback = t("takes_cards", {name: name(last.winner), count: last.count});
    }
    if (over && last?.end_reason === "war") feedback = t("war_draw");
    if (over && last?.end_reason === "limit") feedback = t("limit");
    if (!ongoing && !over) feedback = "";
    text("feedback", "feedback", {x: 240, y: 59}, feedback);

    if (counts.length) {
      text("round", "detail", {x: 120, y: 93}, t("round", {n: v.round}));
      text("pile-count", "detail", {x: 360, y: 93}, t("pile", {count: v.pileCount}));
    }

    const resolvedCards = last?.cards;
    counts.forEach((count, seat) => {
      const pos = warPlaces(counts.length, seat);
      const canFlip = seat === turn && action?.flip;
      text("name-" + seat, ongoing && seat === turn ? "seat-current" : "seat",
        pos.name, name(seat), names[seat]);
      if (!count) text("count-" + seat, "detail", pos.deck, t("cards_left", {count}));
      pieces.push({
        id: "deck-" + seat, type: "stock", count, board: "table", position: pos.deck,
        actions: canFlip ? ["tap"] : [], aria_label: canFlip ? t(flip) : t("cards_left", {count})
      });
      const raw = resolvedCards?.find(card => card.seat === seat)?.card;
      const face = resolvedCards ? (raw == null ? null : {rank: raw % 13 + 2, suit: Math.floor(raw / 13)})
        : v.faceUp?.[seat];
      if (face) {
        const rank = WAR_RANKS[face.rank - 2];
        pieces.push({
          id: "battle-" + seat, type: "card", asset: "face-" + rank + "-" + face.suit,
          board: "table", position: pos.card, actions: [],
          aria_label: t("revealed", {rank, suit: t(WAR_SUITS[face.suit])})
        });
      }
    });

    const result = {scene: {pieces, targets: [], controls, labels: []}, local_state: {}};
    if (action && message.type === "ui_event" && message.event.type === "tap") {
      const id = message.event.id;
      if (id === "play" || (action.flip && id === "deck-" + turn)) result.make_move = action;
    }
    return result;
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    const seat = last?.kind === "flip" ? last.seat : last?.flipped;
    if (!Number.isInteger(seat)) return [];
    const pos = warPlaces(view.counts.length, seat);
    return [{
      piece_id: "battle-" + seat, duration_ms: 250,
      path: [{board: "table", position: pos.deck}, {board: "table", position: pos.card}]
    }];
  }
};
