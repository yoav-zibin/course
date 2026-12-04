const SUIT_SYMBOLS = {S: "♠", H: "♥", D: "♦", C: "♣"};
const MELDS_PER_PAGE = 5;

function cardFace(card) {
  return card ? card.slice(0, -1) + SUIT_SYMBOLS[suitOf(card)] : "◇";
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === "ui_event" ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const turn = state.turn_of_player_indices?.[0];
    const actor = state.acting_for_player_index;
    const over = view.phase === "over";
    const active = !over && state.status === "ongoing" && !state.replay && actor != null && actor === turn;
    const tap = event?.type === "tap" ? event.id : "";
    const names = state.players.map(player => {
      const letters = Array.from(player.name);
      return letters.length <= 14 ? player.name : letters.slice(0, 13).join("") + "…";
    });
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? "");
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const moves = new Map();
    const label = (id, text, x, y, font_size = 17, color = "#fff2df") => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const lines = (id, text, y, limit, size, color) => {
      let line = "";
      let row = 0;
      for (const word of text.split(" ")) {
        if (line && (line + " " + word).length > limit) {
          label(id + "_" + row, line, 12, y + row * (size + 2), size, color);
          line = "";
          row++;
        }
        line += (line ? " " : "") + word;
      }
      if (line) label(id + "_" + row, line, 12, y + row * (size + 2), size, color);
    };
    const control = (id, label, move) => {
      scene.controls.push({id, label, kind: "button"});
      if (move) moves.set(id, move);
    };
    const card = (id, value, x, y, style = "plain", selectable = false) => {
      const face = cardFace(value);
      const type = value && /[♥♦]/.test(face) ? style + "_red" : style;
      scene.pieces.push({
        id, type, text: face, position: {x, y}, board: "main",
        actions: selectable ? ["tap"] : [], selected: style === "selected",
      });
    };

    const hand = view.hand;
    const picking = active && view.phase === "play";
    const required = picking ? view.must_use : null;
    const forcedMelds = required ? allMeldsIn(hand).filter(meld => meld.includes(required)) : [];
    const startingSelection = required ? [required] : [];
    const key = state.move_count + ":" + actor;
    let picked = previous?.key === key ? previous.picked : startingSelection;
    if (!picking || tap === "clear") picked = startingSelection;
    const selection = /^hand_(\d+)$/.exec(tap);
    if (picking && selection) {
      const value = hand[Number(selection[1])];
      if (value && value !== required) {
        const next = picked.includes(value) ? picked.filter(item => item !== value) : [...picked, value];
        if (!required || forcedMelds.some(meld => next.every(item => meld.includes(item)))) picked = next;
      }
    }

    const pageCount = Math.max(1, Math.ceil(view.melds.length / MELDS_PER_PAGE));
    let page = Math.min(previous?.page ?? 0, pageCount - 1);
    if (tap === "previous_melds") page = Math.max(0, page - 1);
    if (tap === "next_melds") page = Math.min(pageCount - 1, page + 1);

    const winner = view.winner;
    const status = over ? t("end_" + view.end_reason, {name: names[winner]})
      : state.replay ? t("replay", state.replay)
      : active ? t("your_move", {name: names[turn]})
      : turn != null ? t("waiting_for", {names: names[turn]}) : t("waiting_platform");
    lines("status", status, 10, 38, 21, "#ffe098");

    if (over) {
      const allBurned = view.burned.every(Boolean);
      view.final_hands.forEach((cards, seat) => {
        const y = 384 + seat * 68;
        label("score_" + seat, t("deadwood_points", {name: names[seat], points: view.deadwood[seat]}),
          12, y, 16, seat === winner ? "#ffe098" : "#fff2df");
        if (view.burned[seat] && !allBurned && seat !== winner) {
          label("burned_" + seat, t("burned_short"), 305, y, 15, "#ffc6b2");
        }
        if (cards.length) {
          cards.forEach((value, index) => card("final_" + seat + "_" + index, value, 25 + index * 29, y + 41, "small"));
        } else {
          label("empty_" + seat, t("empty_hand"), 12, y + 25, 15);
        }
      });
      if (view.end_reason === "stock" && allBurned) lines("all_burned", t("all_burned"), 57, 47, 16);
    } else {
      let instruction = "";
      if (view.phase === "challenge") {
        instruction = t(active ? "challenge_called" : "challenge_waiting", {name: names[view.challenge.caller]});
      } else if (active && view.phase === "draw") {
        instruction = t(view.can_call_draw ? "choose_draw" : "choose_card_source");
      } else if (picking) {
        instruction = required ? t("forced_meld", {card: cardFace(required)})
          : state.move_count === 0 ? t("dealer_opening") : t("choose_play");
      }
      if (instruction) lines("instruction", instruction, 55, 45, 17);
      view.hand_counts.forEach((count, seat) => {
        label("seat_" + seat, (seat === turn ? "▶ " : "") + t(view.opened[seat] ? "player_line_opened" : "player_line_closed",
          {name: names[seat], count}), 12, 108 + seat * 20, 16, seat === turn ? "#ffe098" : "#fff2df");
      });

      if (hand.length) {
        label("hand", t("your_hand"), 12, 394, 19);
        if (picked.length) label("selected", t("selected_count", {count: picked.length}), 230, 396, 17, "#ffe098");
        hand.forEach((value, index) => {
          const chosen = picked.includes(value);
          const available = picking && (!required || forcedMelds.some(meld =>
            meld.includes(value) && picked.every(item => meld.includes(item))));
          const style = chosen ? "selected" : available ? "available" : "plain";
          card("hand_" + index, value, 33 + index % 7 * 59, 449 + Math.floor(index / 7) * 58,
            style, available && value !== required);
        });
      }
    }

    const top = view.discard_top;
    const canTake = active && view.phase === "draw" && top &&
      allMeldsIn([...hand, top]).some(meld => meld.includes(top));
    label("stock", t("stock_count", {count: view.stock_count}), 12, 174, 17);
    label("discard", t(top ? "discard_top" : "discard_empty", {card: cardFace(top)}), 156, 174, 17,
      canTake ? "#ffe098" : "#fff2df");
    label("melds", t("melds_title"), 12, 208, 19);
    if (!view.melds.length) label("no_melds", t("no_melds"), 12, 239, 17);
    const offset = page * MELDS_PER_PAGE;
    view.melds.slice(offset, offset + MELDS_PER_PAGE).forEach((meld, index) => {
      const number = offset + index + 1;
      const y = 232 + index * 29;
      const canExtend = picking && !required && picked.length && !meld.secret &&
        isValidMeld([...meld.cards, ...picked]);
      const owner = String(number) + " · " + names[meld.owner];
      const cards = meld.cards ? meld.cards.map(cardFace).join(" ") : "◇ × " + meld.count;
      label("meld_owner_" + number, owner, 12, y, 15, canExtend ? "#ffe098" : "#fff2df");
      label("meld_cards_" + number, cards, 26, y + 13, 15, canExtend ? "#ffe098" : "#fff2df");
      if (canExtend) control("lay_off_" + (number - 1), t("extend_meld", {n: number, name: names[meld.owner]}),
        {type: "sapaw", cards: picked, meld: number - 1});
    });
    if (pageCount > 1) {
      label("meld_page", (page + 1) + " / " + pageCount, 369, 211, 15);
      if (page > 0) control("previous_melds", t("previous_melds"));
      if (page + 1 < pageCount) control("next_melds", t("next_melds"));
    }

    if (active && view.phase === "draw") {
      if (view.stock_count) control("draw_stock", t("draw_stock_btn"), {type: "draw", source: "stock"});
      if (canTake) control("take_discard", t("take_discard_btn", {card: cardFace(top)}), {type: "draw", source: "discard"});
      if (view.can_call_draw) control("call_draw", t("call_draw_btn"), {type: "draw_call"});
    }
    if (active && view.phase === "challenge") {
      if (view.can_challenge) control("challenge", t("challenge_btn"), {type: "challenge"});
      control("fold", t("fold_btn"), {type: "fold"});
    }
    if (picking) {
      if (!required && picked.length === 1) {
        control("discard_card", t("discard_card", {card: cardFace(picked[0])}), {type: "discard", card: picked[0]});
      }
      if (isValidMeld(picked)) {
        control("expose", t("expose_btn"), {type: "expose", cards: picked});
        if (!required && picked.length === 4 && picked.every(value => rankOf(value) === rankOf(picked[0]))) {
          control("secret", t("expose_secret_btn"), {type: "expose_secret", cards: picked});
        }
      }
      if (view.tongits_available) control("tongits", t("tongits_btn"), {type: "tongits"});
      if (picked.length > startingSelection.length) control("clear", t("clear"));
    }
    const move = active ? moves.get(tap) : null;
    return {scene, local_state: {key, picked, page}, ...(move ? {make_move: move} : {})};
  },
};
