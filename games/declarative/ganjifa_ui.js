const SUIT_KEYS = ["taj", "safed", "shamsher", "ghulam", "chang", "surkh", "barat", "qimash"];
const SUITS = 8;
const NAV_PAGE = 12;
const PHASE = {
  opening: "opening", lead: "lead", reply: "reply", name: "name", named: "named",
  pick: "pick", double: "double", doubleDiscard: "double_discard",
};
const MODE = { opening: "opening", cash: "cash", deni: "deni", double: "double", forced: "forced", final: "final_pair" };
const ACTION = {
  open: "choose_open", run: "choose_run", deni: "choose_deni", utari: "choose_utari",
  finalPair: "choose_final", named: "choose_named", extra: "choose_extra", offer: "choose_offer",
};
const suitOf = (card) => Math.floor(card / 12);
const pipOf = (card) => card % 12 + 1;
const strength = (card) => pipOf(card) > 10 || suitOf(card) < 4 ? pipOf(card) : 11 - pipOf(card);
const short = (value) => {
  const letters = Array.from(value);
  return letters.slice(0, 12).join("") + (letters.length > 12 ? "…" : "");
};

const gameUI = {
  reduce(message, before) {
    const host = message.state_changed ?? message;
    const view = host.view ?? {};
    const words = { ...WORDS, ...host.strings };
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (literal, name) => args[name] ?? literal);
    const viewer = host.acting_for_player_index ?? host.my_player_index ?? null;
    const options = Number.isInteger(host.acting_for_player_index) &&
      host.acting_for_player_index === view.seat && !host.replay ? view.options ?? [] : [];
    const hand = view.hand ?? [];
    const top = view.tops ?? [];
    const legalCards = new Set(options.flatMap((move) => move.card == null ? [] : [move.card]));
    const fallback = options.find((move) => move.card != null)?.card ?? hand[0] ?? 0;
    const sameView = before?.move === host.move_count && before?.viewer === viewer;
    const local = sameView ? { ...before } : { move: host.move_count ?? 0, viewer, suit: suitOf(fallback), page: 0, peek: null };
    const event = message.event?.type === "tap" ? message.event.id : null;
    const blind = view.stage === "pick" && options.length > 0;
    const naming = view.stage === "name" && options.length > 0;
    const paging = Math.max(1, Math.ceil((view.blindCount ?? 0) / NAV_PAGE));
    if (event?.startsWith("suit-")) {
      const suit = Number(event.slice(5));
      if (Number.isInteger(suit) && suit >= 0 && suit < SUITS) local.suit = suit;
    }
    if (event?.startsWith("peek-")) {
      const requested = event === "peek-back" ? null : Number(event.slice(5));
      if (requested === null || Number.isInteger(requested) && view.openCards?.[requested]?.length) local.peek = requested;
      if (local.peek != null && view.openCards?.[local.peek]?.length) local.suit = suitOf(view.openCards[local.peek][0]);
      if (local.peek == null) local.suit = suitOf(fallback);
    }
    if (event === "blind-prev") local.page = Math.max(0, local.page - 1);
    if (event === "blind-next") local.page = Math.min(paging - 1, local.page + 1);

    const idFor = (move) => move.card != null ? "play-" + move.card : move.kind === "pick"
      ? "blind-" + move.index : move.kind === "name" ? "name-" + move.suit : move.kind;
    const move = options.find((option) => idFor(option) === event);
    const seatName = (seat) => short(host.players?.[seat]?.name ?? host.players?.[seat]?.display_name ?? t("seat", { n: seat + 1 }));
    const suitName = (suit) => t(SUIT_KEYS[suit]);
    const rankName = (card) => pipOf(card) === 12 ? t("king") : pipOf(card) === 11 ? t("minister") : String(pipOf(card));
    const cardName = (card) => t("card", { rank: rankName(card), suit: suitName(suitOf(card)) });
    const scene = { pieces: [], labels: [], controls: [] };
    const label = (id, text, x, y, font_size, color = "#f7dec0") =>
      scene.labels.push({ id, text, x, y, font_size, color });
    const piece = (id, type, x, y, { title, asset, enabled = false, opacity = 1 } = {}) =>
      scene.pieces.push({
        id, type, board: "cloth", position: { x, y }, actions: enabled ? ["tap"] : [],
        opacity, ...(asset ? { asset } : {}), ...(title ? { aria_label: title } : {}),
      });
    const control = (id, text, disabled = false) => scene.controls.push({ id, kind: "button", label: text, disabled });
    const scores = view.scores ?? [0, 0, 0];
    scores.forEach((score, seat) => {
      const x = 31 + seat * 234;
      label("seat-" + seat, seatName(seat), x, 43, 27, seat === view.seat ? "#fff6cd" : "#e9c9a4");
      label("score-" + seat, t("score", { score, count: view.counts?.[seat] ?? 0 }), x, 77, 20, "#f3d6b1");
    });
    const phase = PHASE[view.stage];
    if (view.stage === "over") {
      const best = Math.max(...scores);
      const names = scores.flatMap((score, seat) => score === best ? [seatName(seat)] : []);
      const result = names.length === 3 ? "draw" : names.length === 2 ? "shared_win" : "winner";
      label("result", t(result, { names: names.join(" · ") }), 33, 158, 29, "#ffd581");
    } else {
      label("whose-turn", options.length ? t("your_turn") : view.seat == null ? t("waiting") : t("turn", { name: seatName(view.seat) }), 33, 139, 31,
        options.length ? "#ffd581" : "#f4dbb6");
      const kind = options[0]?.kind;
      const required = kind === "answer" && legalCards.has(view.trick?.hukm);
      const action = kind === "answer" ? (required ? "must_play" : "free_discard") : ACTION[kind];
      if (action) {
        label("action", t(action, {
          suit: view.namedSuit == null ? "" : suitName(view.namedSuit),
          card: required ? cardName(view.trick.hukm) : "",
        }), 33, 177, 24, "#f2d8b5");
      } else if (phase) {
        label("phase", t(phase), 33, 177, 24, "#f2d8b5");
      }
    }

    const figure = view.trick ?? view.lastTrick;
    if (figure) {
      const status = view.trick ? t(MODE[figure.mode]) : t("won_trick", { name: seatName(figure.winner) });
      label("trick-status", status, 33, 380, 25);
      figure.plays.forEach(({ seat, card }, index) => {
        const x = 147 + index * 209;
        piece("middle-" + seat, "trick", x, 272, { asset: "card-" + card, title: cardName(card) });
        label("played-seat-" + seat, seatName(seat), x - 60, 352, 22, "#ebc9a0");
      });
      if (view.trick && view.lastTrick) {
        label("previous-result", t("won_trick", { name: seatName(view.lastTrick.winner) }), 33, 407, 21);
      }
    } else {
      label("table-placeholder", t("set_opening"), 205, 261, 24, "#f4dbb6");
    }

    if (blind) {
      label("blind-instruction", t("blind_cards", { n: view.blindCount }), 31, 466, 26);
      const from = local.page * NAV_PAGE;
      for (let index = from; index < Math.min(from + NAV_PAGE, view.blindCount); index++) {
        const slot = index - from;
        piece("blind-" + index, "blind", 90 + slot % 6 * 108, 564 + Math.floor(slot / 6) * 98, {
          asset: "back", enabled: true, title: t("pick_number", { n: index + 1 }),
        });
      }
      control("blind-prev", t("previous"), local.page === 0);
      control("blind-next", t("next"), local.page === paging - 1);
      label("blind-page", t("page", { n: local.page + 1, total: paging }), 31, 718, 21);
    } else if (naming) {
      label("name-instruction", t("name_suit"), 31, 466, 25);
      for (const { suit } of options) {
        const x = 112 + suit % 4 * 165;
        const y = 551 + Math.floor(suit / 4) * 108;
        piece("name-" + suit, "suit", x, y, { asset: "suit-" + suit, enabled: true, title: suitName(suit) });
        label("name-label-" + suit, suitName(suit), x - 38, y + 37, 20);
      }
    } else if (viewer != null || local.peek != null) {
      const rack = local.peek == null ? hand : view.openCards?.[local.peek] ?? [];
      const bins = Array.from({ length: SUITS }, (_, suit) => rack.filter((card) => suitOf(card) === suit));
      label("hand-instruction", t(local.peek == null ? "your_cards" : "exposed_cards", { n: rack.length, suit: suitName(local.suit), name: local.peek == null ? "" : seatName(local.peek) }), 31, 473, 22);
      const high = top[local.suit];
      if (high != null) label("top-card", t("hukm", { rank: rankName(high) }), 510, 473, 22, "#f4d19a");
      for (let suit = 0; suit < SUITS; suit++) {
        const x = 61 + suit * 85.5;
        const count = bins[suit].length;
        const legal = local.peek == null ? bins[suit].filter((card) => legalCards.has(card)).length : 0;
        if (suit === local.suit || legal) piece("tab-on-" + suit, "tab-on", x, 532, { opacity: suit === local.suit ? 1 : 0.65 });
        piece("suit-" + suit, "tab", x, 532, {
          asset: "suit-" + suit, enabled: count > 0, opacity: count ? 1 : 0.4,
          title: legal ? t("legal_suit", { suit: suitName(suit), legal, n: count })
            : t("suit_count", { suit: suitName(suit), n: count }),
        });
        label("tab-name-" + suit, suitName(suit), x - 31, 583, 16, count ? "#fff1cf" : "#b8b0a7");
        label("tab-count-" + suit, legal ? "✓ " + legal : String(count), x - (legal ? 17 : 6), 562, 20, "#fff1cf");
      }
      const cards = bins[local.suit].slice().sort((a, b) => strength(b) - strength(a));
      for (const [slot, card] of cards.entries()) {
        const x = 85 + slot % 6 * 110;
        const y = 650 + Math.floor(slot / 6) * 100;
        const playable = local.peek == null && legalCards.has(card);
        if (playable) piece("legal-" + card, "legal", x, y);
        piece("play-" + card, "hand-card", x, y, {
          asset: "card-" + card, enabled: playable, title: cardName(card),
          opacity: local.peek == null && legalCards.size && !playable ? 0.55 : 1,
        });
      }
    }
    if (!blind && !naming && view.openCards) {
      if (local.peek != null) control("peek-back", t(viewer == null ? "close_open" : "return_hand"));
      else view.openCards.forEach((cards, seat) => {
        if (seat !== viewer && cards.length) control("peek-" + seat, t("show_open", { name: seatName(seat) }));
      });
    }
    if (options.some((item) => item.kind === "offer")) control("offer", t("yield"));
    if (options.some((item) => item.kind === "single")) control("single", t("single"));
    if (options.some((item) => item.kind === "double")) control("double", t("double_button"));

    return { scene, local_state: local, ...(move ? { make_move: move } : {}) };
  },
};
