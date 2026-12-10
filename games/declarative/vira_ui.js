const MARKS = ["♣", "♦", "♥", "♠"];
const COLOUR_PARTNER = [3, 2, 1, 0];
// Minimum tricks for each contract in the Stockholm Society bid table.
const GOALS = [
  6, 6, 7, 6, 7, 0, 7, 0, 8, 8, 7, 8, 0, 9, 6, 8, 0, 10, 9, 0,
  11, 9, 0, 12, 7, 0, 12, 8, 13, 0, 9, 0, 10, 0, 0, 11, 0, 0, 12, 13,
];
const OPTIONAL_MISERE = [5, 9, 14, 18, 21];
const REVEAL_TRUMP = [2, 4, 7, 11, 12, 16, 22];
const VALUES = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const CONTRACT_NAMES = [
  "Begär", "Turné 6", "7-spel", "Vingel 6", "Gask 0", "Gök", "Turné 7", "Köpmisär 1",
  "Gask 1", "8-spel", "Vingel 7", "Turné 8", "Köpmisär 2", "Gask 2", "Solo 6", "Vingel 8",
  "Köpmisär 3", "Gask 3", "9-spel", "Köpmisär 4", "Gask 4", "Tringel 9", "Köpmisär 5",
  "Gask 6", "Solo 7", "Köpmisär 6", "Gask 5", "Solo 8", "Vira", "Solo petite misär",
  "Solo 9", "Solo grande misär", "Solo 10", "Solo petite ouverte", "Solo petite royale",
  "Solo 11", "Solo grande ouverte", "Solo grande royale", "Solo 12", "Solo Vira",
];
const PHASE_STRING = {
  bid: "auction", trump: "choose_trump", keep: "retain_cards", exchange: "exchange_cards",
  shorten: "discard_cards", decide: "confirm_contract", trim: "discard_cards", gaskChoice: "choose_goal",
  defend: "exchange_cards", finishShort: "discard_cards", play: "play_card", over: "game_over",
};

function shortName(name, limit) {
  const symbols = Array.from(name);
  return symbols.slice(0, limit).join("") + (symbols.length > limit ? "…" : "");
}

function cardSuit(card) {
  return Math.floor(card / 13);
}

function labelCard(card) {
  return VALUES[card % 13] + MARKS[cardSuit(card)];
}

function winningPlay(trick, trump, lowAces) {
  const lead = cardSuit(trick[0].card);
  function power({ card }) {
    const rank = card % 13;
    const suit = cardSuit(card);
    const value = lowAces && rank === 12 ? 0 : rank + 1;
    return suit === trump ? value + 26 : suit === lead ? value + 13 : -1;
  }
  return trick.reduce((best, play) => power(play) > power(best) ? play : best);
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed ?? message;
    const v = state.view || {};
    const words = { ...WORDS, ...state.strings };
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const turn = Number.isInteger(v.seat) ? v.seat : null;
    const hostActing = turn !== null && state.acting_for_player_index === turn && state.status === "ongoing" && !state.replay;
    const menu = hostActing ? v.options ?? [] : [];
    const selection = hostActing ? v.selection : null;
    const actor = menu.length || selection ? state.acting_for_player_index : state.my_player_index;
    const current = state.move_count;
    const previousMatches = previous?.move === current && previous?.viewer === actor;
    let local = previousMatches ? { ...previous } : { move: current, viewer: actor ?? null, bidPage: 0, handPage: 0, bid: null, cards: [], open: false };
    const event = message.event?.type === "tap" ? message.event.id : null;
    const hand = (v.hand ?? []).slice().sort((a, b) => a - b);
    const contractRows = [...new Set(menu.filter((move) => move.kind === "bid").map((move) => move.contract))];
    const name = (seat, limit = 12) => shortName(state.players?.[seat]?.name ?? state.players?.[seat]?.display_name ?? t("seat_name", { n: seat + 1 }), limit);
    const suit = (id) => id == null ? t("no_trump") : MARKS[id];
    const bidName = (bid) => bid ? CONTRACT_NAMES[bid.contract - 1] : t("no_bid");
    const tier = (id, level) => {
      if (level === 2) return suit(v.preferred);
      if (level === 1) return suit(v.preferred) + " / " + suit(COLOUR_PARTNER[v.preferred]);
      if (REVEAL_TRUMP.includes(id)) return t("from_talon");
      return t(GOALS[id - 1] ? "plain" : "no_trump_bid");
    };
    const goal = (id, misere, level) => {
      const n = GOALS[id - 1];
      return t(misere || !n ? "goal_zero" : !level && OPTIONAL_MISERE.includes(id) ? "goal_choice" : "goal_tricks", { n });
    };
    const pages = Math.max(1, Math.ceil(hand.length / 13));
    const bidPages = Math.max(1, Math.ceil(contractRows.length / 5));
    let move;
    if (event === "bid-prev") local.bidPage = Math.max(0, local.bidPage - 1);
    if (event === "bid-next") local.bidPage = Math.min(bidPages - 1, local.bidPage + 1);
    if (event === "hand-prev") local.handPage = Math.max(0, local.handPage - 1);
    if (event === "hand-next") local.handPage = Math.min(pages - 1, local.handPage + 1);
    if (event === "open-hand" && v.shownHand?.length && actor !== v.bid?.seat) local.open = !local.open;
    if (local.open && !v.shownHand?.length) local.open = false;
    if (event?.startsWith("bid-row-")) {
      const contract = Number(event.slice(8));
      if (contractRows.includes(contract)) local.bid = contract;
    }
    if (event?.startsWith("bid-tier-")) {
      const level = Number(event.slice(9));
      move = menu.find((option) => option.kind === "bid" && option.contract === local.bid && option.tier === level);
    }
    if (event?.startsWith("menu-")) {
      const option = menu[Number(event.slice(5))];
      if (option && !["bid", "card"].includes(option.kind)) move = option;
    }
    if (event?.startsWith("hand-") && event !== "hand-next" && event !== "hand-prev") {
      const card = Number(event.slice(5));
      if (!local.open && selection && hand.slice(local.handPage * 13, local.handPage * 13 + 13).includes(card)) {
        if (local.cards.includes(card)) local.cards = local.cards.filter((id) => id !== card);
        else if (local.cards.length < selection.max) local.cards = [...local.cards, card];
      } else if (!local.open) {
        move = menu.find((option) => option.kind === "card" && option.card === card);
      }
    }
    if (event === "submit-cards" && !local.open && selection && local.cards.length >= selection.min && local.cards.length <= selection.max) {
      move = { kind: selection.kind, cards: local.cards.slice().sort((a, b) => a - b) };
    }
    if (event === "clear-cards") local.cards = [];
    if (move) local = { ...local, cards: [] };

    const scene = { pieces: [], labels: [], paths: [], controls: [] };
    const label = (id, text, x, y, size, color = "#f4e5ce") => scene.labels.push({ id, text, x, y, font_size: size, color });
    const piece = (id, type, x, y, text, active = false, asset) =>
      scene.pieces.push({ id, type, board: "table", position: { x, y }, text, aria_label: text || undefined, ...(asset ? { asset } : {}), actions: active ? ["tap"] : [] });
    const control = (id, text, disabled = false) => scene.controls.push({ id, kind: "button", label: text, disabled });
    const card = (id, value, x, y, active = false, small = false) => {
      const red = Math.floor(value / 13) === 1 || Math.floor(value / 13) === 2;
      piece(id, (small ? "mini-" : "card-") + (red ? "red" : "ink"), x, y, labelCard(value), active, "face-" + value);
    };

    const light = "#f4e5ce";
    const gold = "#ffcf94";
    const ledger = v.ledger ?? [];
    const isOver = v.phase === "over";
    const sittingOut = (v.active ?? []).findIndex((seat) => seat === actor) === -1 && ledger.length === 4 && Number.isInteger(actor);
    label("deal", t("deal_of", { n: v.deal ?? 1, total: ledger.length || 3 }), 28, 22, 27, gold);
    label("phase", t(PHASE_STRING[v.phase] ?? "awaiting_table"), 223, 22, 27);
    scene.paths.push({ id: "head-rule", points: [{ x: 28, y: 62 }, { x: 692, y: 62 }], color: "#9988a3", width: 1.5 });
    const seatWidth = 666 / Math.max(ledger.length, 3);
    ledger.forEach((score, seat) => {
      const x = 29 + seat * seatWidth;
      const active = seat === turn;
      label("ledger-" + seat, name(seat, 11), x, 77, 23, active ? gold : light);
      label("score-" + seat, (active ? "▶ " : "") + (score > 0 ? "+" : "") + score, x, 105, 24, active ? gold : light);
      if (!isOver && !v.active.includes(seat)) label("idle-" + seat, t("sitting_out"), x, 134, 19, "#ccd1dc");
    });
    if (!isOver && turn !== null) {
      label("actor", t(hostActing ? "your_turn" : "turn_name", { name: name(turn, 16) }), 28, 166, 31, gold);
    }
    const last = v.lastResult;
    if (last) {
      const outcome = last.surrendered ? "surrendered" : ["made", "missed_one", "codille"][last.outcome];
      label("last", t("deal_result", { name: name(last.declarer, 10), contract: CONTRACT_NAMES[last.contract - 1], result: t(outcome) }),
        28, isOver ? 346 : 504, 23, "#f0c7ad");
    }

    if (v.phase === "bid") {
      label("pref", t("prefer_value", { suit: suit(v.preferred) + " / " + suit(COLOUR_PARTNER[v.preferred]) }), 440, 168, 23, gold);
      const bid = v.bid;
      if (bid) {
        const context = name(bid.seat, 10) + " · " + bidName(bid) + " · " + tier(bid.contract, bid.tier);
        label("standing", t("standing", { contract: context }), 28, 211, 24);
      } else {
        label("standing", t("opening_bid"), 28, 211, 24);
      }
      if (contractRows.length) {
        const block = contractRows.slice(local.bidPage * 5, local.bidPage * 5 + 5);
        block.forEach((id, index) => {
          piece("bid-row-" + id, id === local.bid ? "bid-current" : "bid-row", 209, 269 + index * 47, CONTRACT_NAMES[id - 1], true);
        });
        label("bid-page", t("page", { a: local.bidPage + 1, b: bidPages }), 525, 477, 22);
        if (bidPages > 1) {
          control("bid-prev", t("previous_bids"), local.bidPage === 0);
          control("bid-next", t("next_bids"), local.bidPage >= bidPages - 1);
        }
        if (local.bid !== null) {
          label("tier-heading", CONTRACT_NAMES[local.bid - 1], 407, 241, 23, gold);
          label("bid-goal", goal(local.bid, false, 0), 407, 273, 22);
          menu.filter((option) => option.kind === "bid" && option.contract === local.bid).forEach((option, index) => {
            const suitChoice = tier(option.contract, option.tier);
            piece("bid-tier-" + option.tier, "bid-tier", 551, 323 + index * 54, t("bid_with", { choice: suitChoice }), true);
          });
        } else {
          label("pick-contract", t("choose_contract"), 407, 241, 23, gold);
        }
      }
    } else if (isOver) {
      const winners = ledger.map((score, seat) => ({ score, seat })).filter(({ score }) => score === Math.max(...ledger));
      label("result", winners.length === ledger.length ? t("draw") : t(winners.length === 1 ? "winners" : "tied_winners", {
        names: winners.map(({ seat }) => name(seat, 13)).join(" · "),
      }), 28, 201, 34, gold);
      label("final-scores", t("final_scores"), 28, 254, 26);
    } else if (v.bid) {
      const contract = v.bid.contract;
      label("contract", bidName(v.bid), 28, 210, 27, gold);
      label("declarer", t("declarer", { name: name(v.bid.seat, 14) }), 28, 247, 23);
      const progress = v.phase === "play"
        ? t("trick_progress", { n: v.tricks?.[v.bid.seat] ?? 0, goal: v.misere ? 0 : GOALS[contract - 1] })
        : goal(contract, v.misere, v.phase === "gaskChoice" ? v.bid.tier : 1);
      label("tricks", progress, 28, 281, 24);
      if (v.trump != null || v.misere) label("trump", v.misere ? t("no_trump_bid") : t("trump", { suit: suit(v.trump) }), 500, 214, 24);
      if (v.phase !== "play") label("stock", t("stock", { n: v.stockSize ?? 0 }), 500, 250, 23);
      if (v.lowAces) label("low-aces", t("low_aces"), 500, 250, 23);
      if (v.phase === "play") {
        const inProgress = v.trick ?? [];
        const previousTrick = v.lastTrick ?? [];
        const trick = inProgress.length ? inProgress : previousTrick;
        const winner = previousTrick.length ? winningPlay(previousTrick, v.trump, v.lowAces) : null;
        const legalCards = menu.filter((option) => option.kind === "card");
        const lead = inProgress.length ? suit(cardSuit(inProgress[0].card)) : null;
        const followsSuit = lead && legalCards.some(({ card }) => suit(cardSuit(card)) === lead);
        if (winner) label("trick-result", t("trick_winner", { name: name(winner.seat, 11), card: labelCard(winner.card) }), 28, 320, 23, gold);
        if (lead || legalCards.length) {
          const hint = !lead ? "lead_card" : !legalCards.length ? "suit_led" : followsSuit ? "follow_suit" : "any_card";
          label("play-hint", t(hint, { suit: lead }), 28, 467, 25);
        }
        trick.forEach(({ seat, card: value }, index) => {
          const x = 215 + index * 145;
          card("trick-" + seat, value, x, 396, false, true);
          label("trick-seat-" + seat, name(seat, 10), x - 45, 442, 19);
        });
      } else if (v.phase === "trump" && v.revealed?.length) {
        label("turned", t("turned_talon"), 28, 328, 24);
        v.revealed.forEach((value, index) => card("reveal-" + index, value, 215 + index * 145, 415, false, true));
      }
    }

    if (sittingOut && !isOver) label("hand-title", t("sitting_out"), 28, 543, 25);
    const inspectable = !isOver && v.shownHand?.length && actor !== v.bid?.seat;
    if (inspectable) control("open-hand", t(local.open ? "show_my_hand" : "show_open_hand"));
    if (local.open) {
      label("hand-title", t("open_hand_of", { name: name(v.bid.seat, 14) }), 28, 543, 25, gold);
    } else if (!isOver && hand.length) {
      label("hand-title", t("your_hand"), 28, 543, 25);
    }
    if (selection && !local.open) {
      const count = local.cards.length;
      const { min, max, kind } = selection;
      const action = kind === "keep" ? "keep_count" : kind === "discard" ? "discard_count" : "exchange_count";
      label("selection", t(action, { n: count, range: min === max ? String(min) : min + "–" + max }), 28, 462, 26, gold);
      control("clear-cards", t("clear"), !count);
      const confirm = kind === "keep" && max === 0 ? "take_talon" :
        kind === "exchange" && count === 0 && min === 0 ? "skip_exchange" : "confirm_cards";
      control("submit-cards", t(confirm), count < min || count > max);
    }
    const visible = isOver ? [] : local.open ? v.shownHand.slice().sort((a, b) => a - b) :
      hand.slice(local.handPage * 13, local.handPage * 13 + 13);
    visible.forEach((id, index) => {
      const selected = !local.open && local.cards.includes(id);
      const selectable = !local.open && (selection ? selected || local.cards.length < selection.max :
        menu.some((option) => option.kind === "card" && option.card === id));
      const row = Math.floor(index / 7);
      const count = Math.min(7, visible.length - row * 7);
      const x = 360 + (index % 7 - (count - 1) / 2) * 94;
      const y = 619 + row * 106;
      if (selected || selectable) piece("glow-" + id, selected ? "selected" : "legal", x, y, "");
      card("hand-" + id, id, x, y, selectable);
    });
    if (pages > 1 && !local.open) {
      control("hand-prev", t("previous_cards"), local.handPage === 0);
      control("hand-next", t("next_cards"), local.handPage >= pages - 1);
      label("hand-page", t("page", { a: local.handPage + 1, b: pages }), 558, 543, 22);
    }

    menu.forEach((option, index) => {
      const names = {
        pass: "pass", trump: "select_suit", mode: option.misere ? "misere" : "trump_mode",
        start: option.lowAces ? "start_low_aces" : "start", surrender: "surrender", rebuy: "rebuy",
      };
      if (names[option.kind]) control("menu-" + index, t(names[option.kind], { suit: suit(option.suit) }));
    });
    return { scene, local_state: local, ...(move ? { make_move: move } : {}) };
  },
};
