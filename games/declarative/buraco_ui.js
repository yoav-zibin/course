const SUIT_SYMBOLS = {c: "♣", d: "♦", h: "♥", s: "♠"};
const GOLD = "#ffe19a";
const MUTED = "#ceded5";

function cardFace(card) {
  return isJoker(card) ? "★" : (rankOf(card) === "T" ? "10" : rankOf(card)) + SUIT_SYMBOLS[suitOf(card)];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === "ui_event" ? message.event : null;
    const state = event ? message.state_changed : message;
    const tap = event?.type === "tap" ? event.id : "";
    const v = state.view;
    const spectator = v.my_seat == null;
    const team = spectator ? null : v.my_seat % 2;
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === "over" || v.phase === "over";
    const active = state.status === "ongoing" && !over && !state.replay &&
      !spectator && state.acting_for_player_index === turn && v.my_seat === turn;
    const picking = active && v.phase === "play";

    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, token) => args[token] ?? "");
    const names = state.players.map((p, i) => Array.from(p.name || String(i + 1)).slice(0, 12).join(""));
    const key = state.move_count + ":" + v.my_seat + ":" + !!state.replay;
    const local = previous?.key === key
      ? {...previous, meldPages: [...previous.meldPages]}
      : {key, page: 0, pilePage: 0, meldPages: [0, 0], selected: [], groups: []};
    const hand = split(v.hand);
    const pile = split(v.discard);
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    let move;
    const label = (id, text, x, y, font_size = 18, color = "#fff5df") =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, text, action) => {
      scene.controls.push({id, label: text, kind: "button"});
      if (action && tap === id) move = action;
    };

    function card(id, value, x, y, type, selectable = false) {
      const text = cardFace(value);
      const spoken = isJoker(value) ? t("joker") :
        t("card_label", {rank: rankOf(value) === "T" ? "10" : rankOf(value), suit: t("suit_" + suitOf(value))});
      scene.pieces.push({
        id: "art_" + id, board: "main", position: {x, y}, text,
        aria_label: spoken, type: type + (/[♦♥]/.test(text) ? "_red" : ""), actions: [],
      });
      if (selectable) scene.targets.push({
        id, board: "main", position: {x, y}, aria_label: spoken, color: "#00000000",
        hit_area: {x: -27, y: -28, width: 54, height: 56},
      });
    }

    const handPageCount = Math.max(1, Math.ceil(hand.length / 16));
    if (tap === "project_next") local.page = Math.min(handPageCount - 1, local.page + 1);
    if (tap === "project_previous") local.page = Math.max(0, local.page - 1);
    const start = local.page * 16;
    if (picking && tap === "project_cancel") {
      local.selected = [];
      local.groups = [];
    }
    const used = new Set(local.groups.flatMap(g => g.indices));
    const index = Number(/^meld_project_card_(\d+)$/.exec(tap)?.[1]);
    if (picking && index >= start && index < start + 16 && hand[index] && !used.has(index)) {
      local.selected = local.selected.includes(index)
        ? local.selected.filter(i => i !== index)
        : [...local.selected, index];
    }

    const selected = local.selected.map(i => hand[i]);
    const ownMelds = v.melds[team] ?? [];
    const newMeld = picking && analyze(selected);
    const additions = picking && selected.length ? ownMelds.flatMap((meld, i) => {
      const previousCards = local.groups.filter(g => g.add === i).flatMap(g => g.indices.map(j => hand[j]));
      return analyze([...split(meld.cards), ...previousCards, ...selected]) ? [i] : [];
    }) : [];
    const addition = Number(/^project_add_(\d+)$/.exec(tap)?.[1]);
    if ((tap === "project_group" && newMeld) || additions.includes(addition)) {
      local.groups = [...local.groups, {add: tap === "project_group" ? null : addition, indices: local.selected}];
      local.selected.forEach(i => used.add(i));
      local.selected = [];
    }

    const staged = local.groups.flatMap(g => g.indices.map(i => hand[i]));
    const opening = !spectator && !v.opened[team];
    const minimum = v.minimum[team];
    const stagedValue = sum(staged);
    const combined = ownMelds.map(meld => split(meld.cards));
    const lay = {};
    for (const group of local.groups) {
      const cards = group.indices.map(i => hand[i]);
      if (group.add === null) (lay.new ??= []).push(cards);
      else {
        (lay.add ??= []).push([group.add, cards]);
        combined[group.add].push(...cards);
      }
    }
    const canEmpty = v.may_go_out || (!spectator && v.took_pot[team] &&
      [...combined, ...(lay.new ?? [])].some(cards => cards.length >= 7 && analyze(cards).clean));
    const shortOpening = opening && stagedValue < minimum;
    const mustKeep = !canEmpty && hand.length - staged.length < 2;

    const won = v.winners?.length === 1 ? v.winners[0] : null;
    const status = over ? (won === null ? t("tie") : spectator
      ? t("team_wins", {a: names[won], b: names[won + 2]})
      : t(team === won ? "you_win" : "they_win")) : active
      ? t(picking ? "play_phase" : "draw_phase")
      : t("waiting", {name: names[turn]});
    label("status", status, 12, 5, 23, GOLD);
    label("deal", t("deal_goal", {deal: v.deal_no, max: v.max_deals, target: v.target}), 12, 35, 17, MUTED);

    for (let side = 0; side < 2; side++) {
      const x = 12 + 236 * side;
      const title = spectator ? t("team_number", {n: side + 1}) : t(side === team ? "our_team" : "their_team");
      const last = v.last_deal?.points[side];
      const delta = last == null ? "" : "  (" + (last > 0 ? "+" : "") + last + ")";
      label("team_" + side, title + " · " + v.scores[side] + delta, x, 64, 18, side === team ? GOLD : undefined);
      for (const seat of [side, side + 2]) {
        const current = !over && seat === turn;
        label("seat_" + seat, (current ? "▶ " : "") + names[seat] + " · " + v.hand_counts[seat],
          x, 89 + 21 * (seat >= 2), 16, current ? GOLD : MUTED);
      }
      label("pot_" + side, t(v.took_pot[side] ? "pot_taken" : "pot_pending"), x, 132, 15, MUTED);

      const melds = v.melds[side];
      const pageId = "meld_page_" + side;
      if (tap === pageId && melds.length > 1) local.meldPages[side] = (local.meldPages[side] + 1) % melds.length;
      const page = local.meldPages[side];
      const meld = melds[page];
      if (meld) {
        const caption = t("meld_page", {n: page + 1, total: melds.length});
        if (melds.length > 1) button(pageId, title + " · " + caption + " ›");
        label("meld_" + side, caption + (meld.canasta ? " · " + t(meld.clean ? "clean" : "dirty") : ""),
          x, 230, 17, GOLD);
        const cards = split(meld.cards);
        for (let i = 0; i < cards.length; i += 7) {
          label("meld_" + side + "_cards_" + i, cards.slice(i, i + 7).map(cardFace).join(" "),
            x, 256 + (i / 7) * 22, 17);
        }
      } else {
        label("meld_" + side, t("no_melds"), x, 230, 17, MUTED);
      }
    }

    const pilePages = Math.max(1, Math.ceil(pile.length / 8));
    if (tap === "pile_page" && pilePages > 1) local.pilePage = (local.pilePage + 1) % pilePages;
    const pileEnd = pile.length - 8 * local.pilePage;
    const pileTitle = t("discard_pile", {count: pile.length});
    const pilePage = " · " + (local.pilePage + 1) + "/" + pilePages;
    label("stock", t("stock", {count: v.stock_count}) + "  ·  " + t("pots_left", {count: v.pots_left}), 12, 158, 17);
    label("pile", pileTitle + (pilePages > 1 ? pilePage : ""), 12, 181, 17);
    label("pile_cards", pile.slice(Math.max(0, pileEnd - 8), pileEnd).map(cardFace).join("  "), 12, 203, 18);
    if (pilePages > 1) button("pile_page", pileTitle + pilePage + " ›");

    if (v.last_deal) {
      const last = v.last_deal;
      label("last_deal", t("last_deal", {deal: last.deal}) + " · " +
        (last.went_out == null ? t("deal_no_out") : t("deal_out", {name: names[last.went_out]})), 12, 305, 16, GOLD);
    }

    if (active && !picking) {
      if (v.stock_count) button("project_stock", t("draw_stock"), {draw: "stock"});
      if (pile.length) button("project_pile", t("take_pile"), {draw: "discard"});
    }
    if (picking) {
      const stagedText = t(opening ? "staged_open" : "staged_points", {points: stagedValue, min: minimum});
      const source = t(v.drew === "discard" ? "drew_pile" : "drew_stock");
      if (staged.length || opening) label("staged", stagedText + "  ·  " + source, 12, 332, 17, GOLD);
      else label("staged", source, 12, 332, 17, MUTED);

      let hint = t("pick_cards");
      if (local.selected.length > 1 && !newMeld && !additions.length) hint = t("no_fit");
      if (!local.selected.length && staged.length && mustKeep) hint = t("keep_two");
      if (!local.selected.length && staged.length && !mustKeep && shortOpening) hint = t("need_points", {points: minimum - stagedValue});
      if (!local.selected.length && !staged.length && !opening && v.may_go_out) {
        hint = t(v.took_pot[team] ? "go_out_ready" : "pot_ready");
      }
      label("hint", hint, 12, 354, 16);
      if (local.selected.length) {
        if (newMeld) button("project_group", t("new_meld"));
        for (const i of additions) {
          const sample = split(ownMelds[i].cards).slice(0, 3).map(cardFace).join(" ");
          button("project_add_" + i, t("add_to", {n: i + 1, card: sample}));
        }
        if (local.selected.length === 1 && !staged.length && (hand.length > 1 || v.may_go_out)) {
          button("project_discard", t("discard_card", {card: cardFace(selected[0])}), {discard: selected[0]});
        }
      }
      if (staged.length && !local.selected.length && !shortOpening && !mustKeep) {
        button("project_submit", t("lay_down"), {lay});
      }
      if (local.selected.length || staged.length) button("project_cancel", t("clear"));
    }

    if (hand.length) {
      const page = " · " + (local.page + 1) + "/" + handPageCount;
      const title = t("meld_hand") + (handPageCount > 1 ? page : "");
      label("hand", title, 12, 383, 18);
      if (local.page > 0) button("project_previous", "‹ " + title);
      if (local.page + 1 < handPageCount) button("project_next", title + " ›");
    }
    hand.slice(start, start + 16).forEach((value, i) => {
      const position = start + i;
      const group = local.groups.findIndex(g => g.indices.includes(position));
      const type = group >= 0 ? "staged" : local.selected.includes(position) ? "selected" : "plain";
      const x = 32 + (i % 8) * 59;
      const y = 434 + Math.floor(i / 8) * 60;
      card("meld_project_card_" + position, value, x, y, type, picking && !used.has(position));
      if (group >= 0) label("group_" + position, String(group + 1), x - 20, y + 9, 12, "#233c30");
    });

    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  },
};
