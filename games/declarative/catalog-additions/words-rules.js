// Original market and crossword layout. Each slot intersects the others at
// fixed offsets, so players can plan connections before selecting a word.
const words = [
  'ADORE', 'ALERT', 'AMBER', 'ANGLE', 'APPLE', 'ARROW', 'ATLAS', 'BADGE',
  'BERRY', 'BIRCH', 'BLOOM', 'BRAVE', 'BRICK', 'BRISK', 'CABLE', 'CAMEL',
  'CANOE', 'CHARM', 'CHEST', 'CHIME', 'CIDER', 'CLOUD', 'CRANE', 'CREST',
  'DELTA', 'DREAM', 'EAGLE', 'EARTH', 'EMBER', 'FABLE', 'FEAST', 'FIELD',
  'FLAME', 'FLINT', 'FROST', 'GLADE', 'GLOBE', 'GRAPE', 'GRASS', 'GROVE',
  'HONEY', 'IVORY', 'JEWEL', 'KOALA', 'LATCH', 'LEMON', 'LIGHT', 'LINEN',
  'MAPLE', 'MELON', 'MINER', 'MINTY', 'NORTH', 'OASIS', 'OLIVE', 'OPERA',
  'ORBIT', 'PEACH', 'PEARL', 'PETAL', 'PIANO', 'PLANT', 'PLAZA', 'PRISM',
  'QUILT', 'RADAR', 'RAISE', 'RELAY', 'RIVER', 'ROAST', 'ROBIN', 'SALSA',
  'SHADE', 'SHORE', 'SLATE', 'SOLAR', 'SPARK', 'SPICE', 'STONE', 'STORM',
  'TANGO', 'THYME', 'TIGER', 'TRAIL', 'TULIP', 'ULTRA', 'VOICE', 'WATER',
  'WHEAT', 'WISER', 'WORLD', 'ZEBRA',
];
function legal(state) {
  const options = [];
  slots.forEach((cells, slot) => {
    if (state.filled[slot]) return;
    for (const word of state.market) {
      if (cells.every((cell, index) => !state.grid[cell] || state.grid[cell] === word[index])) {
        options.push({slot, word});
      }
    }
  });
  if (!options.length && state.deck.length) return [{slot: -1, word: ''}];
  return options;
}

const game = {
  newMatch(ctx) {
    const deck = shuffled(words, ctx).slice(0, 32);
    return result({
      deck, market: deck.splice(0, 12), grid: Array(63).fill(''),
      filled: slots.map(() => false), bonus: Math.floor(ctx.random() * slots.length),
      scores: ctx.players.map(() => 0), turn: 0, winner: null, last: null,
    }, ctx);
  },
  applyMove(state, id, move, ctx) {
    if (!canAct(state, id, ctx) || !move ||
        !legal(state).some(option => option.slot === move.slot && option.word === move.word)) {
      throw new InvalidMove('Illegal move');
    }
    const {slot, word} = move;
    const earned = slot >= 0 ? points(state, slot) : 0;
    const next = {
      ...state, deck: state.deck.slice(), market: state.market.slice(),
      grid: state.grid.slice(), filled: state.filled.slice(), scores: state.scores.slice(),
      last: {seat: state.turn, slot, word, points: earned},
    };
    if (slot >= 0) {
      next.scores[state.turn] += earned;
      slots[slot].forEach((cell, index) => { next.grid[cell] = word[index]; });
      next.filled[slot] = true;
      const index = next.market.indexOf(word);
      next.market.splice(index, 1, ...next.deck.splice(0, 1));
    } else {
      // A blocked market replaces up to four words without giving up a turn.
      // The finite bag guarantees that a completely blocked match can end.
      next.market.splice(0, Math.min(4, next.deck.length), ...next.deck.splice(0, 4));
    }
    if (next.filled.every(Boolean) || !legal(next).length) next.winner = bestScore(next.scores);
    if (slot >= 0 && next.winner === null) next.turn = (state.turn + 1) % next.scores.length;
    return result(next, ctx);
  },
  viewFor(state, id, ctx) {
    const {deck, ...publicState} = state;
    return {...publicState, remaining: deck.length, legal: canAct(state, id, ctx) ? legal(state) : []};
  },
  randomMove(state, id, ctx) {
    return randomOption(legal(state), ctx);
  },
  computerMove(state, id, ctx) {
    const options = legal(state);
    if (options[0].slot < 0) return options[0];
    const best = Math.max(...options.map(move => points(state, move.slot)));
    return randomOption(options.filter(move => points(state, move.slot) === best), ctx);
  },
};
