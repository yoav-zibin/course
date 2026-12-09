// Aluette basic play, with one deal per BuildPlay match.
const CARD_GROUPS = [
  ['3D'], ['3C'], ['2D'], ['2C'], ['9C'], ['9D'], ['2B'], ['2E'],
  ['1D', '1C', '1B', '1E'], ['12D', '12C', '12B', '12E'],
  ['11D', '11C', '11B', '11E'], ['10D', '10C', '10B', '10E'],
  ['9B', '9E'],
  ...[8, 7, 6, 5, 4].map(rank => ['D', 'C', 'B', 'E'].map(suit => rank + suit)),
  ['3B', '3E'],
];
const STRENGTH = Object.fromEntries(CARD_GROUPS.flatMap((cards, index) =>
  cards.map(card => [card, CARD_GROUPS.length - index])));

function strongest(plays) {
  const high = Math.max(...plays.map(({card}) => STRENGTH[card]));
  const best = plays.filter(({card}) => STRENGTH[card] === high);
  return best.length === 1 ? best[0].seat : null;
}

function standings(results) {
  const scores = [0, 0, 0, 0];
  let leader = null;
  for (const seat of results) {
    if (seat === null) continue;
    scores[seat]++;
    if (leader === null || scores[seat] > scores[leader]) leader = seat;
  }
  return {scores, leader};
}

function settle(state, ctx) {
  const {leader} = standings(state.results);
  const winners = leader === null ? [] : ctx.players.filter((_, seat) => seat % 2 === leader % 2);
  const humans = ctx.players.filter(player => player.kind === 'human' && player.active !== false);
  const winningHumans = humans.filter(player => winners.includes(player));
  const recipients = winningHumans.length ? winningHumans : humans;
  const payouts = Object.fromEntries(humans.map(player => [player.id, 0]));
  recipients.forEach((player, index) => {
    payouts[player.id] = Math.floor(ctx.pot / recipients.length) + (index < ctx.pot % recipients.length ? 1 : 0);
  });
  const outcome = winners.length ? {kind: 'win', winner_ids: winners.map(player => player.id)} : {kind: 'draw'};
  return {state, turn: null, payouts, outcome};
}

const game = {
  newMatch(ctx) {
    const deck = CARD_GROUPS.flat();
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const hands = [[], [], [], []];
    deck.slice(0, 36).forEach((card, index) => hands[index % 4].push(card));
    for (const hand of hands) hand.sort((a, b) => STRENGTH[b] - STRENGTH[a]);
    // The dealer is a virtual seat immediately before the opening leader.
    return {state: {hands, current: [], previous: [], results: [], turn: 0}, turn: [ctx.players[0].id]};
  },

  applyMove(state, playerId, move, ctx) {
    if (state.turn === null) throw new InvalidMove('the game is over');
    const seat = ctx.players.findIndex(player => player.id === playerId);
    if (seat !== state.turn) throw new InvalidMove('it is not your turn');
    if (!move || Object.keys(move).length !== 1 || !state.hands[seat].includes(move.card)) {
      throw new InvalidMove('that move is not allowed');
    }

    const next = JSON.parse(JSON.stringify(state));
    next.hands[seat].splice(next.hands[seat].indexOf(move.card), 1);
    next.current.push({seat, card: move.card});
    next.turn = (seat + 1) % 4;
    if (next.current.length === 4) {
      const winner = strongest(next.current);
      next.results.push(winner);
      next.previous = next.current;
      next.current = [];
      next.turn = winner ?? next.previous[0].seat;
      if (next.results.length === 9) {
        next.turn = null;
        return settle(next, ctx);
      }
    }
    return {state: next, turn: [ctx.players[next.turn].id]};
  },

  viewFor(state, playerId, ctx) {
    const seat = ctx.players.findIndex(player => player.id === playerId);
    const hand = seat < 0 ? [] : state.hands[seat].slice();
    return {
      hand, legal: seat === state.turn ? hand : [],
      counts: state.hands.map(cards => cards.length),
      current: state.current, previous: state.previous, results: state.results, turn: state.turn,
      ...standings(state.results),
    };
  },

  computerMove(state, playerId, ctx) {
    const seat = ctx.players.findIndex(player => player.id === playerId);
    const hand = state.hands[seat];
    const winning = strongest(state.current);
    if (winning !== null && winning % 2 !== seat % 2) {
      const high = Math.max(...state.current.map(({card}) => STRENGTH[card]));
      const beat = hand.filter(card => STRENGTH[card] > high).pop();
      if (beat) return {card: beat};
    }
    return {card: hand[hand.length - 1]};
  },

  randomMove(state, playerId, ctx) {
    const hand = state.hands[ctx.players.findIndex(player => player.id === playerId)];
    return {card: hand[Math.floor(ctx.random() * hand.length)]};
  },
};
