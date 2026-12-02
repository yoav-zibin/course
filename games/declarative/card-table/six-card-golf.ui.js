function golfText(message, key, args = {}) {
  return (message.strings?.[key] || key).replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ""));
}
function golfRank(rank) {
  return ({1: "A", 11: "J", 12: "Q", 13: "K"})[rank] || String(rank);
}
function golfValue(rank) {
  if (rank === 2) return -2;
  if (rank === 13) return 0;
  return Math.min(rank, 10);
}
function golfCardId(uid) {
  return `card-${uid}`;
}
function golfPile(pile, stockCount = 0) {
  const positions = {
    stock: {x: 152, y: 167 - Math.max(0, stockCount - 1) * 0.6},
    discard: {x: 320, y: 167},
    drawn: {x: 488, y: 167}
  };
  return {board: "table", position: positions[pile]};
}
function golfName(players, seat, limit = 16) {
  const name = players[seat]?.name || "";
  const characters = Array.from(name);
  return characters.length > limit ? characters.slice(0, limit - 1).join("") + "…" : name;
}
function golfColumns(hand) {
  return [0, 1, 2].map(column => {
    const top = hand[column], bottom = hand[column + 3];
    const a = top?.up ? golfValue(top.r) : null;
    const b = bottom?.up ? golfValue(bottom.r) : null;
    const paired = a !== null && b !== null && top.r === bottom.r;
    return {paired, complete: a !== null && b !== null, points: paired ? 0 : (a ?? 0) + (b ?? 0)};
  });
}

var gameUI = {
  reduce(input, local) {
    const message = input.type === "ui_event" ? input.state_changed : input;
    const event = input.type === "ui_event" ? input.event : null;
    const view = message.view || message.state || {};
    const players = message.players || [];
    const hands = view.hands || [];
    const turn = message.turn_of_player_indices?.[0];
    const activeSeat = message.acting_for_player_index;
    const active = message.status === "ongoing" && !message.replay && activeSeat === turn &&
      Number.isInteger(activeSeat);
    const focus = Number.isInteger(message.my_player_index) ? message.my_player_index : (turn ?? 0);
    const hand = hands[activeSeat] || [];
    const over = view.phase === "over";
    const flip = view.phase === "flip";
    const played = view.last_move;
    const drew = view.drew;
    const drawAvailable = active && view.phase === "play" && !drew;
    const canReplace = active && view.phase === "play" && drew && !drew.hidden;
    const canDiscard = canReplace && drew.from === "stock" && hand.some(card => !card.up);
    const discard = view.discard?.[view.discard.length - 1];
    const old = local?.moveCount === message.move_count && local?.seat === activeSeat ? local : {};
    let selected = active && flip ? (old.selected ?? null) : null;
    let reveal = Boolean(canDiscard && old.reveal);
    let move;

    if (active && event?.type === "tap") {
      const index = hand.findIndex(card => golfCardId(card.uid) === event.id);
      if (canDiscard && event.id === "discard-draw") {
        reveal = !reveal;
      } else if (drawAvailable && event.id === (view.stockCount ? golfCardId(view.stockTopUid) : "stock-reshuffle")) {
        move = {kind: "draw", from: "stock"};
      } else if (drawAvailable && discard && event.id === golfCardId(discard.uid)) {
        move = {kind: "draw", from: "discard"};
      } else if (index >= 0) {
        if (flip && !hand[index].up) {
          if (selected === null) selected = index;
          else if (selected === index) selected = null;
          else {
            move = {kind: "flip", idxs: [selected, index]};
            selected = null;
          }
        } else if (canReplace && !reveal) {
          move = {kind: "replace", idx: index};
        } else if (reveal && !hand[index].up) {
          move = {kind: "discardFlip", idx: index};
        }
      }
    }

    const text = (key, args) => golfText(message, key, args);
    const pieces = [];
    const label = (id, role, value, x, y, scale = 1) => pieces.push({
      id: `label-${id}`, type: `text-${role}`, board: "table", position: {x, y},
      text: value, scale, actions: [], z: 10
    });
    const addCard = (id, place, card, faceUp, enabled, scale = 1, picked = false, count) => {
      const suit = ["suit_clubs", "suit_diamonds", "suit_hearts", "suit_spades"][card?.s];
      pieces.push({
        id, type: count === undefined ? "card" : "stock", ...place, scale,
        ...(count === undefined ? {} : {count}),
        face: faceUp ? "front" : "back",
        asset: faceUp ? `face-${golfRank(card.r)}-${card.s}` : "card_back",
        selected: picked, actions: enabled ? ["tap"] : [],
        aria_label: count !== undefined ? text("stock", {count}) :
          faceUp ? text("card_named", {rank: golfRank(card.r), suit: text(suit), points: golfValue(card.r)}) :
          text("card_hidden")
      });
    };

    const scores = view.scores || [];
    const lowest = Math.min(...scores);
    const turnName = golfName(players, turn);
    const status = over && scores.length
      ? scores.filter(score => score === lowest).length > 1
        ? text("tie", {score: lowest})
        : text("win", {name: golfName(players, scores.indexOf(lowest)), score: lowest})
      : view.lastChance && Number.isInteger(turn)
        ? text("final_turn", {name: turnName})
        : Number.isInteger(turn) ? text("turn_name", {name: turnName}) : "";
    label("round-status", "status", status, 320, 23);
    let instruction = "";
    if (over) instruction = text("round_complete");
    else if (active && flip) instruction = selected === null ? text("phase_flip") : text("selected", {count: 1});
    else if (canReplace) instruction = text(reveal ? "phase_discard" : "phase_replace");
    else if (drawAvailable) instruction = text("phase_draw");
    else if (Number.isInteger(turn)) instruction = text(flip ? "setting_up" : "waiting", {name: turnName});
    label("hint", "instruction", instruction, 320, 52);
    if (played && !over) {
      const action = played.kind === "draw" ? (played.from === "stock" ? "last_stock" : "last_discard") :
        ({flip: "last_flip", replace: "last_replace", discardFlip: "last_reveal"})[played.kind];
      if (action) label("last-move", "instruction", text(action, {name: golfName(players, played.player)}), 320, 80);
    }

    const stockCount = view.stockCount || 0;
    if (!over) {
      addCard(stockCount ? golfCardId(view.stockTopUid) : "stock-reshuffle",
        golfPile("stock", stockCount), null, false, drawAvailable, 1, false, stockCount);
      label("stock", "pile", text(stockCount ? "stock" : "recycle_stock", {count: stockCount}), 152, 231);
      if (discard) addCard(golfCardId(discard.uid), golfPile("discard"), discard, true, drawAvailable);
      label("discard", "pile", text(discard ? "discard" : "empty_discard"), 320, 231);
      if (drew) {
        addCard(golfCardId(drew.uid), golfPile("drawn"), drew, !drew.hidden, false);
        label("drawn", "pile", text("drawn"), 488, 231);
      }
    } else {
      const scoreRows = scores.map((score, seat) => ({score, seat})).sort((a, b) => a.score - b.score);
      scoreRows.forEach(({score, seat}, index) => {
        const x = 114 + (index % 3) * 206;
        const y = 135 + Math.floor(index / 3) * 55;
        label(`result-${seat}`, score === lowest ? "active" : "name", golfName(players, seat, 10), x, y);
        label(`result-score-${seat}`, "score", String(score), x, y + 23);
      });
    }

    const showHand = (seat, x, top, scale, columnGap, nameLimit) => {
      const cards = hands[seat] || [];
      const columns = golfColumns(cards);
      const bottom = top + 114 * scale;
      const points = columns.reduce((sum, column) => sum + column.points, 0);
      const scoreText = text(over ? "final_score" : "score", {score: over ? (scores[seat] ?? points) : points});
      const name = golfName(players, seat, nameLimit);
      label(`player-${seat}`, seat === turn && !over ? "active" : "name", name, x, top - 53.5 * scale - 38);
      label(`score-${seat}`, "score", scoreText, x, top - 53.5 * scale - 15);
      cards.forEach((card, index) => {
        const position = {x: x + (index % 3 - 1) * columnGap, y: index < 3 ? top : bottom};
        const enabled = active && seat === activeSeat &&
          ((flip && !card.up) || (canReplace && (!reveal || !card.up)));
        addCard(golfCardId(card.uid), {board: "table", position}, card, card.up,
          Boolean(enabled), scale, active && seat === activeSeat && selected === index);
      });
      columns.forEach(({paired, complete, points}, index) => label(`column-${seat}-${index}`,
        paired ? "pair" : "column", complete ? String(points) : "?",
        x + (index - 1) * columnGap, bottom + 53.5 * scale + 17));
    };
    if (hands.length) {
      showHand(focus, 320, 355, 1.1, 111);
      const opponents = hands.map((_, seat) => seat).filter(seat => seat !== focus);
      const groups = opponents.length === 5 ? [opponents.slice(0, 3), opponents.slice(3)] :
        [opponents.slice(0, 2), opponents.slice(2)];
      groups.forEach((group, row) => group.forEach((seat, column) => {
        const x = 640 * (column + 0.5) / group.length;
        showHand(seat, x, opponents.length === 1 ? 682 : 650 + row * 218, opponents.length === 1 ? 0.88 : 0.64, opponents.length === 1 ? 83 : 55, group.length === 3 ? 10 : 16);
      }));
      label("score-guide", "guide", text("scoring_guide"), 320, 1022);
    }

    const controls = [{
      id: "discard-draw", kind: "button", label: text(reveal ? "cancel" : "discard_flip"), disabled: !canDiscard
    }];
    return {
      scene: {pieces, controls},
      local_state: {moveCount: message.move_count, seat: activeSeat ?? null, selected, reveal: move ? false : reveal},
      ...(move ? {make_move: move} : {})
    };
  },
  getLastMoveAnimations(view, scene) {
    const move = view.last_move;
    if (!move || view.phase === "over") return [];
    const find = uid => scene.pieces.find(piece => piece.id === golfCardId(uid));
    const at = piece => ({board: piece.board, position: piece.position});
    const plan = [];
    const travel = (uid, from, duration) => {
      const piece = find(uid);
      if (piece) plan.push({piece_id: piece.id, path: [from, at(piece)], duration_ms: duration});
    };
    const reveal = uid => {
      const piece = find(uid);
      if (piece) travel(uid, {board: piece.board, position: {...piece.position, y: piece.position.y + 16}}, 400);
    };
    if (move.kind === "draw") {
      const from = golfPile(move.from, view.stockCount + 1);
      travel(move.uid, from, 480);
    } else if (move.kind === "replace") {
      const incoming = find(move.uid);
      if (incoming) travel(move.outgoing_uid, at(incoming), 460);
      travel(move.uid, golfPile("drawn"), 460);
    } else if (move.kind === "discardFlip") {
      travel(move.uid, golfPile("drawn"), 460);
      reveal(move.reveal_uid);
    } else if (move.kind === "flip") {
      for (const uid of move.uids || []) reveal(uid);
    }
    return plan;
  }
};
