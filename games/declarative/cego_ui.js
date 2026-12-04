const WORDS = {"awaiting":"Dealing the cards","bid_turn":"{name} to bid","cards":"{n} cards","choose_blank":"Choose a card to expose","choose_discard":"Choose the required discard","choose_keep":"Choose cards to keep","club":"clubs","contract_bettel":"Bettel","contract_cego":"Cego","contract_half":"Halbe","contract_little_man":"Little Man","contract_one":"Eine","contract_one_empty":"Eine Leere","contract_piccolo":"Piccolo","contract_robber":"Räuber","contract_solo":"Solo","contract_two_different":"Zwei Verschiedene","contract_two_empty":"Zwei Leere","contract_ulti":"Ulti","counter_solo":"Counter-Solo","deal":"Deal {n} of 4","declare":"{name} plays {contract}","diamond":"diamonds","draw":"The scores are tied","finished":"Match complete","heart":"hearts","hold":"Hold","jack":"jack","king":"king","last_deal":"Previous deal: {name}, {contract}","no_trick":"Talon stays hidden","open_trick":"Current trick","pass":"Pass","pending_exchange":"{name} is exchanging cards","points":"{n} pts","previous":"Previous trick","queen":"queen","raise":"Raise","rider":"rider","score":"Match score {n}","score_goal":"40 card points wins an ordinary bid","seat":"Seat {n}","server_Cego_needs_four_players":"Cego needs four players.","server_Choose_an_available_action":"Choose an available action.","server_That_bid_is_unavailable":"That bid is unavailable.","server_The_match_has_ended":"The match has ended.","server_Wait_for_your_turn":"Wait for your turn.","shared_win":"Top score shared by {n} players","spade":"spades","suited_card":"{rank} of {suit}","talon":"Talon","their_turn":"{name} to play","title":"Cego","tricks":"Trick {n} of 11","trump_card":"Trump {n}","undo":"Undo choice","winner":"{name} wins","your_bid":"Your bid","your_turn":"Your lead or response","play_card":"Tap a highlighted card","history":"Move history","ulti_goal":"Ulti: win the last trick with trump 1","solo_goal":"Solo: play with your original hand","counter_goal":"Counter-Solo: play for the talon","special_goal":"Piccolo: one trick · Bettel: zero","auction_level":"Current bid: {contract}","forehand_goal":"Cego: take the talon · Räuber: avoid points","piccolo_goal":"Piccolo: win exactly one trick","bettel_goal":"Bettel: avoid winning any tricks","robber_goal":"Räuber: most card points loses","trick_won":"{name} took the trick","deal_won":"{name} won {contract}","deal_lost":"{name} lost {contract}","robber_result":"Räuber lost: {name}","discard_revealed":"Revealed discard: {card}","discard_any":"Discard one card","discard_talon":"Discard one card from the talon","discard_low":"Discard the lowest talon trump if available","discard_high":"Discard the highest talon trump if available","keep_count":"Cards left to select: {n}","open_card":"{card}, exposed"};
const SUIT_KEYS = ["club", "spade", "heart", "diamond"];
const HONOR_KEYS = ["jack", "rider", "queen", "king"];
const BID_LADDER = ["cego", "half", "one", "one_empty", "two_empty", "two_different", "little_man"];
const BID_PROMPTS = {
  ulti: "ulti_goal", solo: "solo_goal", counter: "counter_goal", special: "special_goal",
  auction: "auction_level", hold: "auction_level", raise: "auction_level", forehand_contract: "forehand_goal",
};

function displayCard(card, t) {
  if (card <= 22) return { label: t("trump_card", { n: card }), style: "forest-card" };
  const suit = Math.floor((card - 23) / 8);
  const index = (card - 23) % 8;
  const red = suit >= 2;
  const rank = index < 4 ? String(red ? 4 - index : 7 + index) : t(HONOR_KEYS[index - 4]);
  return {
    label: t("suited_card", { rank, suit: t(SUIT_KEYS[suit]) }),
    style: red ? "ruby-card" : "ink-card",
  };
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const words = { ...WORDS, ...(state.strings || {}) };
    const t = (key, args = {}) => (words[key] || key).replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const viewer = Number.isInteger(state.my_player_index) ? state.my_player_index : state.acting_for_player_index;
    const active = !state.replay && state.status === "ongoing" && Number.isInteger(view.seat)
      && state.acting_for_player_index === view.seat;
    const moves = active ? view.legal || [] : [];
    const phase = view.phase;
    const seatName = seat => {
      const name = state.players?.[seat]?.name || t("seat", { n: seat + 1 });
      const chars = Array.from(name);
      const limit = /[\u2e80-\u9fff\uac00-\ud7af]/.test(name) ? 6 : 9;
      return chars.length > limit ? chars.slice(0, limit).join("") + "…" : name;
    };
    const scene = { pieces: [], labels: [], controls: [] };
    const gold = "#ffdc8a";
    const muted = "#bed1c3";
    const label = (id, text, x, y, font_size, color = "#fff2d4") =>
      scene.labels.push({ id, text, x, y, font_size, color });
    const makeCard = (id, card, position, { tap = false, frame, dim = false } = {}) => {
      const display = displayCard(card, t);
      if (frame) scene.pieces.push({ id: id + "-frame", type: frame, board: "table", position, actions: [] });
      scene.pieces.push({
        id, type: display.style, board: "table", position, asset: "face-" + card,
        aria_label: (view.exposed || []).includes(card) ? t("open_card", { card: display.label }) : display.label,
        actions: tap ? ["tap"] : [],
        ...(dim ? { opacity: 0.58 } : {}),
      });
    };
    const contractLabel = contract => t(contract === "cego" && view.overSolo ? "counter_solo" : "contract_" + contract);
    const lastDeal = view.lastDeal;
    const scores = view.scores || [0, 0, 0, 0];
    const highest = Math.max(...scores);
    const winners = scores.flatMap((score, seat) => score === highest ? [seat] : []);
    const exchange = phase === "keep" || phase === "discard";
    const bidding = BID_PROMPTS[phase];
    const dealNumber = Math.min(4, (view.dealsPlayed || 0) + 1);
    const exposedLimit = { half: 1, one_empty: 1, two_empty: 2, two_different: 2, little_man: 1 }[view.contract] || 0;
    const selected = view.selected || [];
    let action = t("awaiting");
    if (phase === "over") action = t("finished");
    else if (state.replay) action = t("history");
    else if (exchange) action = active
      ? t(phase === "discard" ? "choose_discard" : selected.length < exposedLimit ? "choose_blank" : "choose_keep")
      : t("pending_exchange", { name: seatName(view.seat) });
    else if (Number.isInteger(view.seat)) action = phase === "play"
      ? active ? t("play_card") : t("their_turn", { name: seatName(view.seat) })
      : active ? t("your_bid") : t("bid_turn", { name: seatName(view.seat) });
    label("action", action, 24, 14, 27, gold);
    label("deal", t("deal", { n: dealNumber }), 24, 55, 23, muted);

    for (let seat = 0; seat < 4; seat++) {
      const column = (seat - (viewer ?? 0) + 4) % 4;
      const x = 24 + 154 * column;
      const marked = phase === "over" ? winners.includes(seat) : view.seat === seat;
      label("seat-name-" + seat, seatName(seat), x, 103, 21, marked ? gold : "#fff2d4");
      label("seat-score-" + seat, t("points", { n: scores[seat] }), x, 132, 21);
      if (lastDeal) {
        const delta = lastDeal.deltas[seat];
        label("seat-delta-" + seat, delta > 0 ? "+" + delta : String(delta), x, 159, 20, delta < 0 ? "#ffb19f" : "#baf0c5");
      }
    }

    if (phase === "over") {
      const announcement = winners.length === 4 ? t("draw") : winners.length === 1
        ? t("winner", { name: seatName(winners[0]) }) : t("shared_win", { n: winners.length });
      label("final-result", announcement, 24, 215, 33, gold);
      label("final-score", t("score", { n: highest }), 24, 263, 25);
    } else if (view.contract) {
      label("contract", t("declare", { name: seatName(view.declarer), contract: contractLabel(view.contract) }), 24, 195, 24);
    }
    if (lastDeal && (bidding || phase === "over")) {
      const result = lastDeal.declarerWon === null
        ? t("robber_result", { name: lastDeal.deltas.map((delta, i) => delta < 0 ? seatName(i) : "").filter(Boolean).join(" / ") })
        : t(lastDeal.declarerWon ? "deal_won" : "deal_lost",
            { name: seatName(lastDeal.declarer), contract: t("contract_" + lastDeal.contract) });
      label("last-deal", result, 24, phase === "over" ? 308 : 405, 22, muted);
      if (lastDeal.revealedDiscard != null) {
        label("revealed-discard", t("discard_revealed", { card: displayCard(lastDeal.revealedDiscard, t).label }),
          24, phase === "over" ? 348 : 440, 21, muted);
      }
    }

    if (phase === "play") {
      const tableCards = view.trick.length ? view.trick : view.previousTrick;
      const trickNumber = Math.min(11, view.playedTricks + 1);
      label("trick-count", t("tricks", { n: trickNumber }), 24, 229, 22, muted);
      if (tableCards.length) {
        const previous = !view.trick.length;
        const winner = previous ? view.previousWinner : null;
        label("trick-status", winner != null ? t("trick_won", { name: seatName(winner) })
          : t(previous ? "previous" : "open_trick"), 24, 405, 22, winner != null ? gold : muted);
        tableCards.forEach(({ card, seat }, index) => {
          const x = 320 + (index - (tableCards.length - 1) / 2) * 145;
          makeCard("trick-" + card, card, { x, y: 317 }, { frame: seat === winner ? "move-frame" : undefined });
          label("trick-seat-" + seat, seatName(seat), x - 48, 376, 20, seat === winner ? gold : muted);
        });
      } else {
        const goal = { ulti: "ulti_goal", piccolo: "piccolo_goal", bettel: "bettel_goal", robber: "robber_goal" }[view.contract];
        label("trick-goal", t(goal || "score_goal"), 24, 301, 25, muted);
      }
    } else if (bidding) {
      label("bid-context", t(bidding, { contract: contractLabel(BID_LADDER[view.level ?? 0]) }), 24, 205, 26);
      scene.pieces.push({ id: "blind", type: "talon", board: "table", position: { x: 320, y: 322 }, actions: [] });
      label("talon", t("talon"), 264, 274, 24, gold);
      label("talon-size", t("cards", { n: view.blindSize ?? 10 }), 264, 309, 22);
    } else if (exchange) {
      const goal = phase === "discard"
        ? { half: "discard_talon", two_empty: "discard_low", two_different: "discard_high" }[view.contract] || "discard_any"
        : "keep_count";
      const keepCount = ["cego", "half", "two_empty", "two_different"].includes(view.contract) ? 2 : 1;
      label("exchange-goal", t(goal, { n: keepCount - selected.length }),
        24, 253, 24, muted);
      const shown = phase === "keep" ? selected : view.exposed || [];
      shown.forEach((card, index) => makeCard("exchange-" + card, card, { x: 74 + index * 108, y: 345 }));
    }

    const legalCards = new Map();
    const controls = new Map();
    for (const move of moves) {
      const card = move.card ?? move.select ?? move.discard;
      if (card != null) {
        legalCards.set(card, move);
        continue;
      }
      const bid = move.bid;
      const next = BID_LADDER[(view.level ?? 0) + Number(bid === "raise")];
      const description = bid === "raise" || bid === "hold" ? t(bid) + " · " + contractLabel(next)
        : bid === "pass" || bid === "counter_solo" ? t(bid)
          : move.undo ? t("undo") : contractLabel(bid);
      const id = bid ? "bid-" + bid : "undo";
      controls.set(id, move);
      scene.controls.push({ id, kind: "button", label: description });
    }

    const hand = view.hand || [];
    for (let offset = 0; offset < hand.length; offset += 6) {
      const row = hand.slice(offset, offset + 6);
      row.forEach((card, column) => {
        const position = { x: 320 + (column - (row.length - 1) / 2) * 104, y: 513 + (offset ? 118 : 0) };
        const tap = legalCards.has(card);
        const marked = phase === "keep" && selected.includes(card);
        makeCard("hand-" + card, card, position, {
          tap, frame: marked ? "active-frame" : tap ? "move-frame" : undefined,
          dim: legalCards.size > 0 && !tap && !marked,
        });
      });
    }
    const target = message.event?.type === "tap" ? message.event.id : "";
    const move = target.startsWith("hand-") ? legalCards.get(Number(target.slice(5))) : controls.get(target);
    return { scene, ...(move ? { make_move: move } : {}) };
  },
};
