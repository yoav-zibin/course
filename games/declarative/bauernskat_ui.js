const MARKS = ["♣", "♦", "♥", "♠"];
const RANKS = ["7", "8", "9", "10", "J", "Q", "K", "A"];
const CARD_POINTS = [0, 0, 0, 10, 2, 3, 4, 11];

function suit(card) { return Math.floor(card / 8); }
function isTrump(card, contract) { return card % 8 === 4 || suit(card) === contract; }
function cardName(card) { return RANKS[card % 8] + MARKS[suit(card)]; }

function clipped(name) {
  const letters = Array.from(name);
  return letters.slice(0, 12).join("") + (letters.length > 12 ? "…" : "");
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed ?? message;
    const view = state.view ?? {};
    const words = { ...WORDS, ...state.strings };
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (whole, name) => args[name] ?? whole);
    const acting = state.acting_for_player_index;
    const seat = Number.isInteger(acting) ? acting : state.my_player_index ?? 0;
    const allowed = acting === view.seat && Number.isInteger(acting) && !state.replay && state.status !== "over"
      ? view.options ?? [] : [];
    const playerName = (who) => clipped(state.players?.[who]?.name ?? state.players?.[who]?.display_name ?? t("seat", { n: who + 1 }));
    const scene = { pieces: [], labels: [] };
    const label = (id, text, x, y, font_size = 27, color = "#f8e4ca") =>
      scene.labels.push({ id, text, x, y, font_size, color });
    const piece = (id, type, x, y, { text, title, enabled, asset } = {}) => {
      scene.pieces.push({
        id, type, board: "table", position: { x, y }, actions: enabled ? ["tap"] : [],
        ...(asset ? { asset } : {}), ...(text ? { text } : {}), ...(title ? { aria_label: title } : {}),
      });
    };
    const playingCard = (id, card, x, y, { enabled, small } = {}) => {
      const name = cardName(card);
      const trump = view.contract != null && isTrump(card, view.contract);
      piece(id, small ? "trick-ink" : "face-ink", x, y, {
        asset: "face-" + card, enabled, title: trump ? t("trump_card", { card: name }) : name,
      });
    };

    const scores = view.scores ?? [0, 0];
    const points = view.points ?? [0, 0];
    const tricks = view.tricksWon ?? [0, 0];
    const declaring = view.contract == null && Number.isInteger(view.seat);
    const finished = view.seat === null;
    const contractName = (contract) => contract === 4 ? t("grand") : MARKS[contract];

    label("deal", t("round", { n: view.round ?? 1 }), 20, 12, 28);
    label("progress", t("tricks", { n: view.tricks ?? 0 }), 254, 12, 28);
    if (view.contract != null) {
      label("contract", view.contract === 4 ? t("grand_rule") : t("trump", { suit: contractName(view.contract) }), 475, 12);
    }

    for (const player of [1 - seat, seat]) {
      const own = player === seat;
      const titleY = own ? 478 : 50;
      const active = !finished && view.seat === player;
      label("rack-" + player, playerName(player), 20, titleY, 29, active ? "#ffe2a9" : "#f8e4ca");
      label("score-" + player, t("score", { score: scores[player], points: points[player], tricks: tricks[player] }),
        250, titleY + 2, 25);
      (view.stacks?.[player] ?? []).forEach((stack, slot) => {
        const x = 87 + slot % 4 * 182;
        const y = (own ? 565 : 131) + Math.floor(slot / 4) * 116;
        const legal = own && allowed.some((move) => move.slot === slot);
        const id = player + "-" + slot;
        if (!stack) {
          piece("empty-" + id, "empty", x, y);
          return;
        }
        if (stack.under) piece("hidden-" + id, "covered", x + 8, y + 6);
        if (legal) piece("mark-" + id, "legal", x, y);
        playingCard((own ? "pick-" : "opponent-") + slot, stack.card, x, y, { enabled: legal });
      });
    }

    const name = Number.isInteger(view.seat) ? playerName(view.seat) : "";
    let prompt = t("loading");
    if (finished) {
      prompt = scores[0] === scores[1] ? t("draw") : t("winner", { name: playerName(Number(scores[1] > scores[0])) });
    } else if (declaring) {
      prompt = allowed.length ? t("choose_trump") : t("waiting_for_trump", { name });
    } else if (Number.isInteger(view.seat)) {
      prompt = allowed.length ? t("your_turn") : t("turn", { name });
    }
    label("turn", prompt, 20, 307, 32, "#ffe2a9");

    const lastRound = view.lastRound;
    const lastTrick = view.lastTrick;
    const trickResult = lastTrick && t("trick_result", {
      name: playerName(lastTrick.winner),
      points: lastTrick.plays.reduce((total, play) => total + CARD_POINTS[play.card % 8], 0),
    });
    if (lastRound && (declaring || finished || view.tricks === 0 && !view.leadPlay)) {
      label("deal-result", t("deal_result", {
        n: lastRound.round, name: playerName(lastRound.winner), award: lastRound.award,
      }), 20, 347, 25);
    }

    if (declaring) {
      const note = lastTrick ? t("last_cards", {
        first: cardName(lastTrick.plays[0].card), second: cardName(lastTrick.plays[1].card),
      }) : allowed.length ? t("declare_tip") : t("four_cards");
      label("declaration-note", note, 20, lastRound ? 378 : 349, 26);
      for (const { contract } of allowed) {
        const text = contractName(contract);
        piece("declare-" + contract, "declare", 75 + contract * 142, 433, {
          text, title: t("declare", { suit: text }), enabled: true,
        });
      }
    } else if (Number.isInteger(view.seat) || finished) {
      const table = view.leadPlay ? [view.leadPlay] : lastTrick?.plays ?? [];
      table.forEach((play, index) => {
        const x = 512 + index * 130;
        playingCard("table-" + index, play.card, x, 397, { small: true });
        label("table-name-" + index, playerName(play.seat), x - 56, 444, 18);
      });
      if (view.leadPlay) {
        const lead = view.leadPlay.card;
        const follow = isTrump(lead, view.contract) ? t("follow_trump") : t("follow_suit", { suit: MARKS[suit(lead)] });
        const options = view.stacks?.[view.seat] ?? [];
        const hasMatch = options.some((stack) => stack && (
          isTrump(lead, view.contract) ? isTrump(stack.card, view.contract)
            : !isTrump(stack.card, view.contract) && suit(stack.card) === suit(lead)
        ));
        label("action", hasMatch ? follow : t("any_card"), 20, 351);
      } else if (!finished) {
        label("action", t("lead_tip"), 20, lastRound && view.tricks === 0 ? 380 : 351);
      }
      if (trickResult) label("trick-result", trickResult, 20, 414, 25);
    }

    const id = message.event?.type === "tap" ? message.event.id : null;
    const move = allowed.find((option) => id === (option.contract != null ? "declare-" + option.contract : "pick-" + option.slot));
    return { scene, ...(move ? { make_move: move } : {}) };
  },
};
