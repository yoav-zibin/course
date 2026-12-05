const FLIP_LIMIT = 500;
const payment = card => card % 13 === 12 ? 4 : Math.max(0, card % 13 - 8);

const game = {
  newMatch(ctx) {
    const cards = Array.from({length: 52}, (_, card) => card);
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return {
      state: {hands: [cards.slice(0, 26), cards.slice(26)], pile: [],
        seat: 0, debt: 0, moves: 0, winner: null, lastFlip: null},
      turn: [ctx.players[0].id],
    };
  },

  applyMove(s, id, move, ctx) {
    const actor = s.seat;
    if (s.winner !== null || s.moves >= FLIP_LIMIT || ctx.players[actor].id !== id ||
        !s.hands[actor].length || !move || Object.keys(move).length !== 1 || move.flip !== true) {
      throw new InvalidMove("Choose a legal move on your turn.");
    }

    const hands = s.hands.map(hand => [...hand]);
    let pile = [...s.pile];
    const card = hands[actor].shift();
    pile.push(card);
    const lastFlip = {card, actor, collected: 0};
    const pay = payment(card);
    let seat = 1 - actor;
    let debt = pay;
    if (!pay && s.debt > 1) {
      seat = actor;
      debt = s.debt - 1;
    } else if (!pay && s.debt === 1) {
      lastFlip.collected = pile.length;
      hands[seat].push(...pile);
      pile = [];
    }

    const moves = s.moves + 1;
    // Check only the seat that must act after the payment or collection is resolved.
    const winner = moves < FLIP_LIMIT && !hands[seat].length ? 1 - seat : null;
    const state = {hands, pile, seat, debt, moves, winner, lastFlip};
    if (winner === null && moves < FLIP_LIMIT) return {state, turn: [ctx.players[seat].id]};

    const humans = ctx.players.filter(player => player.kind === "human" && player.active !== false);
    const winningPlayer = ctx.players[winner];
    const paid = humans.includes(winningPlayer) ? [winningPlayer] : humans;
    return {
      state, turn: null,
      payouts: Object.fromEntries(paid.map((player, i) =>
        [player.id, Math.floor(ctx.pot / paid.length) + (i < ctx.pot % paid.length ? 1 : 0)])),
      outcome: winningPlayer ? {kind: "win", winner_ids: [winningPlayer.id]} : {kind: "draw"},
    };
  },

  viewFor(s) {
    return {
      counts: s.hands.map(hand => hand.length), top: s.pile[s.pile.length - 1] ?? null,
      pileCount: s.pile.length, seat: s.seat, debt: s.debt, moves: s.moves,
      winner: s.winner, lastFlip: s.lastFlip,
    };
  },
  computerMove() { return {flip: true}; },
  randomMove() { return {flip: true}; },
};
