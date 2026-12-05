const rank = card => card % 13 + 2;
const suit = card => Math.floor(card / 13);
const TRUMP_POWER = {11: 107, 6: 105, 2: 104, 3: 103, 4: 102, 5: 101};

function trickWinner(cards, chosen) {
  const lead = suit(cards[0].card);
  const bestLedRank = Math.max(...cards.filter(play => suit(play.card) === lead).map(play => rank(play.card)));
  function power(card, index) {
    const value = rank(card);
    const color = suit(card);
    if (color === chosen) {
      if (value === 7) return index === 0 ? 106 : 0;
      // An off-suit discard cannot stop a partial trump.
      const blocked = value >= 3 && value <= 5 && bestLedRank >= 16 - value;
      if (TRUMP_POWER[value] && !blocked) return TRUMP_POWER[value];
    }
    return color === lead ? value : 0;
  }
  const strongest = cards.reduce((best, play, i) =>
    power(play.card, i) > power(cards[best].card, best) ? i : best, 0);
  return cards[strongest].seat;
}

function legal(state) {
  if (state.winners.length) return [];
  const hand = state.hands[state.seat];
  if (state.played || state.trick.length) return hand;
  return hand.filter(card => suit(card) !== state.trumps[0] || rank(card) !== 7);
}

function finish(state, ctx) {
  const team = state.seat % 2;
  state.winners = [team, team + 2];
  const winner_ids = state.winners.map(seat => ctx.players[seat].id);
  const humans = ctx.players.filter(player => player.kind === 'human' && player.active !== false);
  const winningHumans = humans.filter(player => winner_ids.includes(player.id));
  const paid = winningHumans.length ? winningHumans : humans;
  const payouts = Object.fromEntries(paid.map((player, i) => [
    player.id, Math.floor(ctx.pot / paid.length) + Number(i < ctx.pot % paid.length),
  ]));
  return {state, turn: null, payouts, outcome: {kind: 'win', winner_ids}};
}

const game = {
  newMatch(ctx) {
    const deck = Array.from({length: 52}, (_, i) => i).filter(card => rank(card) !== 14);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const hands = ctx.players.map((_, i) => deck.slice(i * 5, (i + 1) * 5));
    const shown = hands.map(hand => hand[0]);
    const lowest = shown.reduce((a, b) => rank(b) < rank(a) ? b : a);
    const stock = deck.slice(hands.length * 5);
    const state = {
      hands, stock, shown, trumps: [suit(lowest)], seat: 0, phase: 1, played: 0,
      trick: [], tricks: Array(4).fill(0), scores: Array(4).fill(0), winners: [],
    };
    return {state, turn: [ctx.players[0].id]};
  },

  applyMove(state, id, move, ctx) {
    const seat = state.seat;
    if (!move || Object.keys(move).length !== 1 || ctx.players[seat].id !== id || !legal(state).includes(move.card)) {
      throw new InvalidMove('Choose a legal move on your turn.');
    }

    const hands = state.hands.map((hand, i) => i === seat ? hand.filter(card => card !== move.card) : hand);
    const trick = [...state.trick, {seat, card: move.card}];
    const next = {...state, hands, trick, seat: (seat + 1) % 4};
    if (trick.length === 4) {
      const winner = trickWinner(trick, state.trumps[0]);
      const tricks = state.tricks.map((count, i) => count + Number(i === winner));
      Object.assign(next, {
        seat: winner, played: state.played + 1, tricks, scores: [...tricks], trick: [],
        last_trick: {cards: trick, winner},
      });
      if (tricks[winner] + tricks[(winner + 2) % 4] === 3) return finish(next, ctx);
    }
    return {state: next, turn: [ctx.players[next.seat].id]};
  },

  viewFor(state, id, ctx) {
    const {hands, stock, ...visible} = state;
    const seat = ctx.players.findIndex(player => player.id === id);
    const playable = seat === state.seat ? legal(state) : [];
    return {...visible, hand: hands[seat] ?? [], legal: playable, options: playable.map(card => ({card}))};
  },

  computerMove(state) {
    return {card: legal(state)[0]};
  },

  randomMove(state, id, ctx) {
    const options = legal(state);
    return {card: options[Math.floor(ctx.random() * options.length)]};
  },
};
