const tileCount = 48;
function legal(state) {
  const hand = state.hands[state.turn];
  const options = [{tiles: []}];
  for (let i = 0; i < hand.length; i++) {
    for (let j = i + 1; j < hand.length; j++) {
      for (let k = j + 1; k < hand.length; k++) {
        const tiles = [hand[i], hand[j], hand[k]].sort((a,b) => a - b);
        if (meldPoints(tiles, state.bonus)) options.push({tiles});
      }
    }
  }
  return options;
}

const game = {
  newMatch(ctx) {
    const stock = shuffled(Array.from({length: tileCount}, (_, tile) => tile), ctx);
    const hands = ctx.players.map(() => stock.splice(0, 7));
    return result({
      stock, hands, scores: ctx.players.map(() => 0), last: null,
      bonus: 1 + Math.floor(ctx.random() * 12), turn: 0, winner: null,
    }, ctx);
  },
  applyMove(state, id, move, ctx) {
    if (!canAct(state, id, ctx) || !legal(state).some(option =>
      option.tiles.length === move.tiles.length && option.tiles.every((tile, i) => tile === move.tiles[i]))) {
      throw new InvalidMove('Illegal move');
    }
    const {turn, bonus} = state;
    const next = {...state, stock: state.stock.slice(), hands: state.hands.map(hand => hand.slice()), scores: state.scores.slice()};
    const hand = next.hands[turn];
    if (move.tiles.length) {
      next.hands[turn] = hand.filter(tile => !move.tiles.includes(tile));
      const points = meldPoints(move.tiles, bonus);
      next.scores[turn] += points;
      next.last = {seat: turn, tiles: move.tiles, points};
      next.bonus = bonus % 12 + 1;
    } else {
      if (hand.length === 9) hand.shift();
      hand.push(next.stock.shift());
    }
    if (!next.stock.length || next.scores[turn] >= 15) next.winner = bestScore(next.scores);
    if (next.winner === null) next.turn = (turn + 1) % next.hands.length;
    return result(next, ctx);
  },
  viewFor(state, id, ctx) {
    const seat = ctx.players.findIndex(player => player.id === id);
    const {hands, stock, ...publicState} = state;
    return {
      ...publicState, hand: hands[seat] || [], counts: hands.map(hand => hand.length),
      remaining: stock.length, legal: canAct(state, id, ctx) ? legal(state) : [],
    };
  },
  randomMove(state, id, ctx) {
    const options = legal(state);
    return randomOption(options.length > 1 ? options.slice(1) : options, ctx);
  },
  computerMove(state) {
    const options = legal(state);
    const score = move => move.tiles.length ? meldPoints(move.tiles, state.bonus) : 0;
    return options.sort((first, second) => score(second) - score(first))[0];
  },
};
